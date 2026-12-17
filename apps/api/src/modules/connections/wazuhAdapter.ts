import { WAZUH5_INDEXES, wazuh5LevelNumber, wazuh5LevelsAtLeast, wazuhMajorOf, type WazuhMajor } from "@contix/shared";
import type { Db } from "../../db/client";
import type { FetchLike } from "../discovery/connectors/wazuh";
import { indexerCall, type IndexerParams } from "../vulnerabilities/sources";
import { alertsIndexer, alertsIndexPath, setWazuhState, wazuhApiReady, type WazuhConn } from "./wazuh";

/* ============================================================
 * Adaptér Wazuh 4.x / 5.x (v1.199, ADR-282). Moduly CONTIXu pracují s jedním vnitřním modelem – tvarem dat
 * Wazuhu 4.x (alert z wazuh-alerts-*, inventář ze syscollectoru, SCA z API, pravidla z /rules). U Wazuhu 5
 * adaptér čte indexer a převádí:
 *  - dotazy nad alerty (pole 4.x → Wazuh Common Schema, práh úrovně → slova závažnosti, neznámá pole → legacy.alert.*),
 *  - nalezené dokumenty zpět do tvaru alertu 4.x (migrované alerty 4.x mají původní data v legacy.alert),
 *  - inventář, SCA a katalog pravidel ze stavových indexů.
 * Nikde jinde v modulech se verze nerozlišuje (kromě funkcí, které 5.x nemá – `wazuhCapabilities`).
 * ============================================================ */

const VERSION_TTL_MS = 6 * 3600_000;

/** Zjistí verzi Wazuh API (GET /) a uloží ji ke připojení; vrací platnou hlavní verzi. Chyba spojení verzi nemění. */
export async function detectWazuhVersion(db: Db, w: WazuhConn, fetchImpl: FetchLike = fetch as FetchLike, opts: { force?: boolean; now?: Date } = {}): Promise<WazuhMajor> {
  if (w.version !== "auto" || !wazuhApiReady(w)) return w.major;
  const now = opts.now ?? new Date();
  const at = w.state.apiVersionAt ? new Date(w.state.apiVersionAt).getTime() : 0;
  if (!opts.force && w.state.apiVersion && now.getTime() - at < VERSION_TTL_MS) return w.major;
  try {
    const v = await wazuhApiVersion({ url: w.url, user: w.user, password: w.password!, verifyTls: w.verifyTls }, fetchImpl);
    if (v) {
      await setWazuhState(db, w.id, { apiVersion: v, apiVersionAt: now.toISOString() });
      w.state = { ...w.state, apiVersion: v, apiVersionAt: now.toISOString() };
      w.major = wazuhMajorOf(v) ?? w.major;
    }
  } catch {
    // nedostupné API: ponechat poslední známou verzi (chybu nahlásí vlastní čtení)
  }
  return w.major;
}

/** Verze Wazuh API (`api_version` z GET /). */
export async function wazuhApiVersion(p: { url: string; user: string; password: string; verifyTls?: boolean }, fetchImpl: FetchLike = fetch as FetchLike): Promise<string | null> {
  const base = p.url.replace(/\/+$/, "");
  const tls = p.verifyTls === false ? { rejectUnauthorized: false } : undefined;
  const auth = await fetchImpl(`${base}/security/user/authenticate`, { method: "POST", headers: { Authorization: `Basic ${btoa(`${p.user}:${p.password}`)}` }, tls, signal: AbortSignal.timeout(10_000) });
  if (!auth.ok) return null;
  const token = ((await auth.json()) as any)?.data?.token as string | undefined;
  if (!token) return null;
  const r = await fetchImpl(`${base}/`, { headers: { Authorization: `Bearer ${token}` }, tls, signal: AbortSignal.timeout(10_000) });
  if (!r.ok) return null;
  const v = ((await r.json()) as any)?.data?.api_version;
  return typeof v === "string" && v ? v.slice(0, 40) : null;
}

/* ---------- alerty ---------- */

/** Pole alertu 4.x → pole findings Wazuhu 5 (Wazuh Common Schema). Ověřeno na Wazuhu 5.0.0 (12/2026). */
export const WAZUH5_ALERT_FIELDS: Record<string, string> = {
  timestamp: "@timestamp",
  "rule.id": "wazuh.rule.id",
  "rule.level": "wazuh.rule.level",
  "rule.description": "wazuh.rule.title",
  "rule.groups": "wazuh.rule.tags",
  "rule.mitre.id": "wazuh.rule.mitre.technique.id",
  "rule.mitre.technique": "wazuh.rule.mitre.technique.name",
  "rule.mitre.tactic": "wazuh.rule.mitre.tactic.name",
  "agent.id": "wazuh.agent.id",
  "agent.name": "wazuh.agent.name",
  "agent.ip": "wazuh.agent.host.ip",
  "data.srcip": "source.ip",
  "data.src_ip": "source.ip",
  "data.srcport": "source.port",
  "data.dstip": "destination.ip",
  "data.dest_ip": "destination.ip",
  "data.dstport": "destination.port",
  "data.srcuser": "user.name",
  "data.dstuser": "user.target.name",
  "data.win.eventdata.targetUserName": "user.target.name",
  "data.url": "url.original",
  "data.http.url": "url.original",
  "data.dns.question.name": "dns.question.name",
  "data.vulnerability.cve": "vulnerability.id",
  location: "wazuh.protocol.location",
  full_log: "event.original",
  "syscheck.path": "file.path",
  "syscheck.sha256_after": "file.hash.sha256",
  "syscheck.sha1_after": "file.hash.sha1",
  "syscheck.md5_after": "file.hash.md5",
};

/** Pole 4.x ve Wazuhu 5: známé → WCS, ostatní → původní data migrovaných alertů (`legacy.alert.*`). */
export function wazuh5Field(field: string): string {
  if (field.startsWith("@") || field.startsWith("wazuh.") || field.startsWith("legacy.")) return field;
  return WAZUH5_ALERT_FIELDS[field] ?? `legacy.alert.${field}`;
}

/** Pole, na kterých hledání v textu (IOC, query_string) běží v obou podobách (WCS i migrované alerty). */
function bothFields(field: string): string[] {
  const m = wazuh5Field(field);
  return m.startsWith("legacy.") ? [m] : [m, `legacy.alert.${field}`];
}

const FIELD_TOKEN = /(^|[\s(!+-])([A-Za-z_][\w.]*[\w])(?=:)/g;

/** Přepis dotazu query_string: názvy polí před dvojtečkou (rule.level:… se nepřepisuje – číselné porovnání 5.x neumí). */
export function wazuh5QueryString(q: string): string {
  return q.replace(FIELD_TOKEN, (all, pre: string, f: string) => (f === "rule.level" ? all : `${pre}${wazuh5Field(f)}`));
}

/** Převod těla dotazu nad alerty 4.x na dotaz nad findings Wazuhu 5 (rekurzivně, nemění vstup). */
export function wazuh5AlertBody(body: unknown): unknown {
  const walk = (x: unknown, ctx: string | null): unknown => {
    if (Array.isArray(x)) {
      // _source / fields seznam polí, sort seznam
      if (ctx === "_source" || ctx === "fields") return [...new Set(x.flatMap((f) => (typeof f === "string" ? bothFields(f) : [f])))];
      return x.map((y) => walk(y, ctx === "sort" ? "sort" : null));
    }
    if (typeof x === "string") return ctx === "sort" ? wazuh5Field(x) : x;
    if (!x || typeof x !== "object") return x;
    const o = x as Record<string, unknown>;
    // práh úrovně: range rule.level → terms se slovy závažnosti
    if (o.range && typeof o.range === "object" && "rule.level" in (o.range as object)) {
      const r = (o.range as Record<string, { gte?: number; gt?: number }>)["rule.level"]!;
      const min = r.gte ?? (r.gt != null ? r.gt + 1 : 0);
      return { terms: { "wazuh.rule.level": wazuh5LevelsAtLeast(Number(min)) } };
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(o)) {
      if (["range", "term", "terms", "match", "match_phrase", "exists_field", "prefix", "wildcard"].includes(k) && v && typeof v === "object" && !Array.isArray(v)) {
        const e = v as Record<string, unknown>;
        // agregace (terms: { field, size, … }) – jen hodnota field; dotaz (term: { pole: hodnota }) – názvy polí
        out[k] = "field" in e ? { ...e, field: typeof e.field === "string" ? wazuh5Field(e.field) : e.field } : Object.fromEntries(Object.entries(e).map(([f, val]) => [wazuh5Field(f), val]));
      } else if (k === "field" && typeof v === "string") out[k] = wazuh5Field(v);
      else if (k === "fields" && Array.isArray(v)) out[k] = [...new Set(v.flatMap((f) => (typeof f === "string" ? bothFields(f) : [f])))];
      else if (k === "query" && typeof v === "string" && ctx === "query_string") out[k] = wazuh5QueryString(v);
      else if (k === "sort" && Array.isArray(v)) out[k] = v.map((s) => (typeof s === "string" ? wazuh5Field(s) : s && typeof s === "object" ? Object.fromEntries(Object.entries(s).map(([f, val]) => [f === "_doc" ? f : wazuh5Field(f), val])) : s));
      else out[k] = walk(v, k);
    }
    return out;
  };
  return walk(body, null);
}

const arr = (v: unknown): string[] => (Array.isArray(v) ? v : v == null || v === "" ? [] : [v]).map(String);

/**
 * Dokument findings Wazuhu 5 → alert ve tvaru 4.x. Migrovaný alert 4.x (`legacy.alert`) se vrátí v původní podobě,
 * aby navazoval na alerty z doby před upgradem (stejné ID pravidla i úroveň).
 */
export function wazuh5ToAlert(src: any): Record<string, any> {
  if (!src || typeof src !== "object") return {};
  if (src.legacy?.alert && typeof src.legacy.alert === "object") {
    const a = src.legacy.alert;
    return { ...a, timestamp: a.timestamp ?? src["@timestamp"] ?? null };
  }
  const wz = src.wazuh ?? {};
  const rule = wz.rule ?? {};
  const agent = wz.agent ?? {};
  const data: Record<string, unknown> = {};
  if (src.source?.ip) data.srcip = String(src.source.ip);
  if (src.source?.port != null) data.srcport = String(src.source.port);
  if (src.destination?.ip) data.dstip = String(src.destination.ip);
  if (src.user?.name) data.srcuser = String(src.user.name);
  if (src.user?.target?.name) data.dstuser = String(src.user.target.name);
  if (src.url?.original) data.url = String(src.url.original);
  if (src.vulnerability?.id) data.vulnerability = { cve: String(src.vulnerability.id) };
  return {
    timestamp: src["@timestamp"] ?? null,
    rule: {
      id: rule.id != null ? String(rule.id) : undefined,
      level: wazuh5LevelNumber(rule.level),
      description: rule.title ?? rule.description ?? rule.name,
      groups: arr(rule.tags),
      mitre: { id: arr(rule.mitre?.technique?.id), tactic: arr(rule.mitre?.tactic?.name), technique: arr(rule.mitre?.technique?.name) },
    },
    agent: { id: agent.id != null ? String(agent.id) : undefined, name: agent.name, ip: arr(agent.host?.ip)[0] },
    data,
    location: wz.protocol?.location ?? null,
    full_log: src.event?.original ?? src.message ?? null,
    manager: { name: wz.cluster?.node ?? null },
  };
}

/** Převede všechny `_source` v odpovědi (hits i top_hits) na tvar 4.x. */
function backToAlerts(res: any): any {
  const walk = (x: any): any => {
    if (Array.isArray(x)) return x.map(walk);
    if (!x || typeof x !== "object") return x;
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(x)) out[k] = k === "_source" ? wazuh5ToAlert(v) : walk(v);
    return out;
  };
  return walk(res);
}

/** Hledání v alertech připojení: tělo i výsledek vždy ve tvaru 4.x, převod podle verze. */
export async function alertsSearch(w: WazuhConn, body: unknown, fetchImpl: FetchLike = fetch as FetchLike): Promise<any> {
  if (w.major !== 5) return indexerCall(alertsIndexer(w), alertsIndexPath(w), body, fetchImpl);
  const res = await indexerCall(alertsIndexer(w), alertsIndexPath(w), wazuh5AlertBody(body), fetchImpl);
  return backToAlerts(res);
}

/* ---------- indexer obecně ---------- */

const indexerOf = (w: WazuhConn, indexPattern: string): IndexerParams => ({ url: w.indexerUrl, user: w.indexerUser, password: w.indexerPassword!, verifyTls: w.indexerVerifyTls, indexPattern });
const pathOf = (pattern: string) => `/${encodeURIComponent(pattern).replace(/%2A/g, "*")}`;

/** Přečte všechny dokumenty dotazu (scroll po 1000). */
export async function scrollAll(w: WazuhConn, pattern: string, body: Record<string, unknown>, onDoc: (src: any) => void, fetchImpl: FetchLike = fetch as FetchLike, max = 200_000): Promise<number> {
  const p = indexerOf(w, pattern);
  let page = await indexerCall(p, `${pathOf(pattern)}/_search?scroll=2m&ignore_unavailable=true&allow_no_indices=true`, { size: 1000, ...body }, fetchImpl);
  let scrollId: string | undefined = page._scroll_id;
  let n = 0;
  try {
    while (page.hits?.hits?.length && n < max) {
      for (const h of page.hits.hits) {
        n++;
        onDoc(h._source ?? {});
      }
      if (!scrollId) break;
      page = await indexerCall(p, "/_search/scroll", { scroll: "2m", scroll_id: scrollId }, fetchImpl);
      scrollId = page._scroll_id ?? scrollId;
    }
  } finally {
    if (scrollId) await indexerCall(p, "/_search/scroll", { scroll_id: [scrollId] }, fetchImpl, "DELETE").catch(() => {});
  }
  return n;
}

const agentFilter = (agentIds?: string[]) => (agentIds?.length ? { terms: { "wazuh.agent.id": agentIds } } : { match_all: {} });

/* ---------- inventář (Wazuh 5) ---------- */

/** Inventář agenta ve tvaru syscollectoru 4.x (os, hardware, netiface, netaddr, packages). */
export interface AgentInventory {
  os?: { os: { name?: string; version?: string; platform?: string }; architecture?: string; hostname?: string };
  hardware?: { board_serial?: string; cpu?: { name?: string; cores?: number }; ram?: { total?: number } };
  netiface: { mac?: string; name?: string }[];
  netaddr: { address?: string; iface?: string }[];
  packages: { name: string; version?: string; vendor?: string }[];
}

/** Načte inventář agentů ze stavových indexů Wazuhu 5 (jedno čtení za index, ne za agenta). */
export async function wazuh5Inventory(w: WazuhConn, opts: { packages: boolean; agentIds?: string[] }, fetchImpl: FetchLike = fetch as FetchLike): Promise<Map<string, AgentInventory>> {
  const out = new Map<string, AgentInventory>();
  const of = (src: any) => {
    const id = src?.wazuh?.agent?.id;
    if (id == null) return null;
    const k = String(id);
    let e = out.get(k);
    if (!e) out.set(k, (e = { netiface: [], netaddr: [], packages: [] }));
    return e;
  };
  const q = { query: agentFilter(opts.agentIds) };
  await scrollAll(w, WAZUH5_INDEXES.system, q, (s) => {
    const e = of(s);
    if (e) e.os = { os: { name: s.host?.os?.name ?? s.host?.os?.full, version: s.host?.os?.version, platform: s.host?.os?.platform }, architecture: s.host?.architecture, hostname: s.host?.hostname };
  }, fetchImpl);
  await scrollAll(w, WAZUH5_INDEXES.hardware, q, (s) => {
    const e = of(s);
    // paměť: 4.x hlásí RAM v kB; 5.x v bajtech (ECS host.memory.total) → převod na kB
    const total = Number(s.host?.memory?.total);
    if (e) e.hardware = { board_serial: s.host?.serial_number ?? undefined, cpu: { name: s.host?.cpu?.name, cores: s.host?.cpu?.cores }, ram: { total: Number.isFinite(total) && total > 0 ? Math.round(total / 1024) : undefined } };
  }, fetchImpl);
  await scrollAll(w, WAZUH5_INDEXES.interfaces, q, (s) => {
    const e = of(s);
    if (e) for (const mac of arr(s.host?.mac)) e.netiface.push({ mac, name: s.interface?.name });
  }, fetchImpl);
  await scrollAll(w, WAZUH5_INDEXES.networks, q, (s) => {
    const e = of(s);
    if (e) for (const address of arr(s.network?.ip)) e.netaddr.push({ address, iface: s.interface?.name });
  }, fetchImpl);
  if (opts.packages)
    await scrollAll(w, WAZUH5_INDEXES.packages, { ...q, _source: ["wazuh.agent.id", "package.name", "package.version", "package.vendor"] }, (s) => {
      const e = of(s);
      if (e && s.package?.name) e.packages.push({ name: String(s.package.name), version: s.package.version ?? undefined, vendor: s.package.vendor ?? undefined });
    }, fetchImpl);
  return out;
}

/* ---------- SCA (Wazuh 5) ---------- */

export interface ScaPolicy {
  policy_id: string;
  name: string;
  pass: number;
  fail: number;
  not_applicable: number;
  end_scan: string | null;
}
export interface ScaCheck {
  id: number;
  title: string;
  description?: string;
  rationale?: string;
  remediation?: string;
  compliance?: unknown;
  result: string;
}

/** ID kontroly SCA: číselné ID zůstává, jiné (textové) se převede na stálé číslo (FNV-1a, 31 bitů). */
export function scaCheckNumber(id: unknown): number | null {
  const s = String(id ?? "").trim();
  if (!s) return null;
  if (/^\d{1,9}$/.test(s)) return Number(s);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h & 0x7fffffff) || 1;
}

/** SCA agentů ze stavového indexu Wazuhu 5: politiky se souhrnem a kontrolami (výsledek Passed / Failed / Not applicable). */
export async function wazuh5Sca(w: WazuhConn, agentIds: string[], fetchImpl: FetchLike = fetch as FetchLike): Promise<Map<string, { policy: ScaPolicy; checks: ScaCheck[] }[]>> {
  const per = new Map<string, Map<string, { policy: ScaPolicy; checks: ScaCheck[] }>>();
  if (!agentIds.length) return new Map();
  await scrollAll(w, WAZUH5_INDEXES.sca, { query: agentFilter(agentIds) }, (s) => {
    const agentId = s?.wazuh?.agent?.id;
    const pid = s?.policy?.id;
    const num = scaCheckNumber(s?.check?.id);
    if (agentId == null || !pid || num == null) return;
    const a = per.get(String(agentId)) ?? new Map();
    per.set(String(agentId), a);
    let p = a.get(String(pid));
    if (!p) a.set(String(pid), (p = { policy: { policy_id: String(pid), name: String(s.policy?.name ?? pid), pass: 0, fail: 0, not_applicable: 0, end_scan: null }, checks: [] }));
    const result = String(s.check?.result ?? "").toLowerCase();
    if (result === "passed") p.policy.pass++;
    else if (result === "failed") p.policy.fail++;
    else p.policy.not_applicable++;
    const at = s.state?.modified_at ? String(s.state.modified_at) : null;
    if (at && (!p.policy.end_scan || at > p.policy.end_scan)) p.policy.end_scan = at;
    p.checks.push({ id: num, title: String(s.check?.name ?? s.check?.id), description: s.check?.description, rationale: s.check?.rationale, remediation: s.check?.remediation, compliance: s.check?.compliance, result });
  }, fetchImpl);
  return new Map([...per].map(([k, v]) => [k, [...v.values()]]));
}

/* ---------- katalog pravidel (Wazuh 5) ---------- */

/** Pravidla Wazuhu 5 ve tvaru /rules 4.x pro `wazuhRuleTechniques` (úroveň číslem, MITRE techniky, stav). */
export async function wazuh5Rules(w: WazuhConn, fetchImpl: FetchLike = fetch as FetchLike): Promise<{ level: number; mitre: { id: string[] }; status: string }[]> {
  const out: { level: number; mitre: { id: string[] }; status: string }[] = [];
  await scrollAll(w, WAZUH5_INDEXES.rules, { query: { match_all: {} }, _source: ["document.level", "document.enabled", "document.status", "document.mitre", "document.threat"] }, (s) => {
    const d = s?.document ?? {};
    const ids = [...arr(d.mitre?.technique?.id), ...arr(d.mitre?.subtechnique?.id), ...arr(d.threat?.technique?.id), ...arr(d.threat?.subtechnique?.id)];
    out.push({ level: wazuh5LevelNumber(d.level), mitre: { id: [...new Set(ids)] }, status: d.enabled === false ? "disabled" : "enabled" });
  }, fetchImpl);
  return out;
}
