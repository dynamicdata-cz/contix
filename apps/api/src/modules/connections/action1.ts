import { companyForAgent, ROOT_COMPANY_ID, type Action1ConnectionDto, type Action1ConnectionInput, type AssetType } from "@contix/shared";
import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { decrypt, encrypt } from "../../auth/crypto";
import { audit } from "../../auth/service";
import { appSecret, type Config } from "../../config";
import type { Db } from "../../db/client";
import { assetSources, connections, discoveryRuns } from "../../db/schema";
import type { FetchLike } from "../discovery/connectors/wazuh";
import { startRun } from "../discovery/runner";
import type { Connector, DiscoveredAsset } from "../discovery/types";
import { applySuppressionRules } from "../vulnerabilities/suppression";
import { applyExceptionRules } from "../vulnerabilities/exceptionRules";
import { recomputeHealth, syncVulnerabilities } from "../vulnerabilities/service";
import { normSeverity, type VulnRecord } from "../vulnerabilities/sources";

/* ============================================================
 * Action1 (v1.155, ADR-245): spravovaná zařízení → aktiva, zranitelnosti (CVE) zařízení → zranitelnosti aktiv.
 * Jen čtení – credentials s rolí Viewer. OAuth 2.0 client credentials (`/oauth2/token`, token platí 1 h).
 * Cesty a pole podle modulu PSAction1 od Action1 (github.com/Action1Corp/PSAction1):
 *   GET /organizations · GET /endpoints/managed/{orgId} (id, name, OS, MAC, status, last_seen, reboot_required)
 *   GET /vulnerabilities/{orgId} (cve_id, cvss_score, base_severity, remediation_status)
 *   GET /vulnerabilities/{orgId}/{cve}/endpoints (endpoint_id, endpoint_name, software[product_name, versions[version]])
 *   Stránkování: `items` + `next_page` (adresa další stránky), jinak `from`/`limit` s `total_items`.
 * Organizace Action1 → společnost (`groupMap` podle názvu nebo ID), aktivum `sourceRef` = `<orgId>:<endpointId>`.
 * ============================================================ */

export interface Action1Conn {
  id: string;
  name: string;
  enabled: boolean;
  url: string;
  clientId: string;
  clientSecret: string | null;
  companyId: string | null;
  groupMap: { group: string; companyId: string }[];
  vulnEnabled: boolean;
  autoSyncHours: number;
}

const KIND = "action1";
/** Strop na počet CVE na organizaci (každé CVE = jedno volání API pro dotčená zařízení). */
const MAX_CVES = 5000;

type Row = typeof connections.$inferSelect;
function toConn(r: Row, config: Config): Action1Conn {
  const c = r.config as Partial<Action1Conn>;
  let clientSecret: string | null = null;
  try {
    clientSecret = r.secrets.clientSecret ? decrypt(r.secrets.clientSecret, appSecret(config)) : null;
  } catch {
    clientSecret = null;
  }
  return {
    id: r.id,
    name: r.name,
    enabled: r.enabled,
    url: c.url ?? "",
    clientId: c.clientId ?? "",
    clientSecret,
    companyId: r.companyId,
    groupMap: r.groupMap ?? [],
    vulnEnabled: c.vulnEnabled ?? true,
    autoSyncHours: c.autoSyncHours ?? 24,
  };
}

export async function listAction1(db: Db, config: Config): Promise<Action1Conn[]> {
  return (await db.select().from(connections).where(eq(connections.kind, KIND)).orderBy(asc(connections.createdAt))).map((r) => toConn(r, config));
}

export async function saveAction1(db: Db, config: Config, id: string | null, i: Action1ConnectionInput): Promise<string> {
  const prev = id ? (await db.select().from(connections).where(and(eq(connections.id, id), eq(connections.kind, KIND))))[0] : undefined;
  const clientSecret = i.clientSecret ? encrypt(i.clientSecret, appSecret(config)) : prev?.secrets.clientSecret;
  const values = {
    kind: KIND,
    name: i.name,
    enabled: i.enabled ?? true,
    companyId: i.companyId ?? null,
    groupMap: i.companyId ? [] : (i.groupMap ?? []),
    config: { url: i.url.replace(/\/+$/, ""), clientId: i.clientId.trim(), vulnEnabled: i.vulnEnabled ?? true, autoSyncHours: i.autoSyncHours ?? 24 },
    secrets: (clientSecret ? { clientSecret } : {}) as Record<string, string>,
    updatedAt: new Date(),
  };
  if (prev) {
    await db.update(connections).set(values).where(eq(connections.id, prev.id));
    return prev.id;
  }
  const [r] = await db.insert(connections).values(values).returning({ id: connections.id });
  return r!.id;
}

export async function action1Dtos(db: Db, config: Config): Promise<Action1ConnectionDto[]> {
  const list = await listAction1(db, config);
  if (!list.length) return [];
  const ids = list.map((n) => n.id);
  const [n, runs] = await Promise.all([
    db.select({ id: assetSources.connectionId, n: count() }).from(assetSources).where(inArray(assetSources.connectionId, ids)).groupBy(assetSources.connectionId),
    db
      .selectDistinctOn([discoveryRuns.connectionId], { id: discoveryRuns.connectionId, at: discoveryRuns.createdAt, status: discoveryRuns.status })
      .from(discoveryRuns)
      .where(inArray(discoveryRuns.connectionId, ids))
      .orderBy(discoveryRuns.connectionId, desc(discoveryRuns.createdAt)),
  ]);
  return list.map((c) => {
    const run = runs.find((r) => r.id === c.id);
    return {
      id: c.id,
      kind: "action1",
      name: c.name,
      enabled: c.enabled,
      url: c.url,
      clientId: c.clientId,
      hasSecret: !!c.clientSecret,
      companyId: c.companyId,
      groupMap: c.groupMap,
      vulnEnabled: c.vulnEnabled,
      autoSyncHours: c.autoSyncHours,
      assets: n.find((x) => x.id === c.id)?.n ?? 0,
      lastSyncAt: run?.at.toISOString() ?? null,
      lastSyncStatus: run?.status ?? null,
    };
  });
}

/* ---------- klient REST API ---------- */

type Creds = Pick<Action1Conn, "url" | "clientId" | "clientSecret">;

/** Klient Action1 API: token (OAuth 2.0 client credentials), GET s obnovou tokenu po 401, stránkování. */
export function action1Client(c: Creds, fetchImpl: FetchLike = fetch as FetchLike) {
  const base = c.url.replace(/\/+$/, "");
  const origin = new URL(base).origin;
  let token: { value: string; until: number } | null = null;

  const call = async (url: string, init: RequestInit) => {
    try {
      return await fetchImpl(url, { ...init, signal: AbortSignal.timeout(30_000) });
    } catch (e) {
      const err = e as { code?: string; name?: string; message?: string };
      const code = String(err.code ?? err.name ?? "");
      if (code === "TimeoutError" || /timed out/i.test(err.message ?? "")) throw new Error(`Action1 API (${new URL(url).host}) neodpovědělo včas – zkontrolujte síť a proxy. [timeout]`);
      throw new Error(`Action1 API (${new URL(url).host}) není dostupné: ${err.message ?? String(e)}${code ? ` [${code}]` : ""}`);
    }
  };
  const auth = async () => {
    if (token && token.until > Date.now()) return token.value;
    const res = await call(`${base}/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret ?? "" }).toString(),
    });
    if (res.status === 400 || res.status === 401 || res.status === 403) throw new Error("Action1 odmítl API credentials – zkontrolujte Client ID a Client Secret a region (adresu API).");
    if (!res.ok) throw new Error(`Action1 /oauth2/token: HTTP ${res.status}`);
    const j = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!j.access_token) throw new Error("Action1 nevrátil access_token");
    token = { value: j.access_token, until: Date.now() + Math.max(60, (Number(j.expires_in) || 3600) - 60) * 1000 };
    return token.value;
  };
  const get = async (pathOrUrl: string): Promise<any> => {
    const url = /^https?:\/\//i.test(pathOrUrl) ? pathOrUrl : pathOrUrl.startsWith("/api/") ? `${origin}${pathOrUrl}` : `${base}${pathOrUrl}`;
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await call(url, { headers: { authorization: `Bearer ${await auth()}`, accept: "application/json" } });
      if (res.status === 401 && attempt === 0) {
        token = null;
        continue;
      }
      if (res.status === 401 || res.status === 403) throw new Error(`Action1 ${new URL(url).pathname}: přístup odepřen (HTTP ${res.status}) – credentials potřebují aspoň roli Viewer pro danou organizaci.`);
      if (res.status === 429) throw new Error("Action1: překročen limit počtu dotazů (HTTP 429) – zkuste synchronizaci později.");
      if (!res.ok) throw new Error(`Action1 ${new URL(url).pathname}: HTTP ${res.status}`);
      return res.json();
    }
  };
  /** Všechny položky kolekce: `next_page`, jinak `from`/`limit` podle `total_items`. Pole bez obálky = jedna stránka. */
  async function* all(path: string, limit = 100): AsyncGenerator<any> {
    const sep = path.includes("?") ? "&" : "?";
    let page = await get(`${path}${sep}limit=${limit}`);
    let read = 0;
    let viaNext = false;
    const seen = new Set<string>();
    for (let i = 0; i < 2000 && page; i++) {
      const items: any[] = Array.isArray(page) ? page : Array.isArray(page.items) ? page.items : [];
      for (const it of items) yield it;
      read += items.length;
      if (Array.isArray(page)) return;
      const next = typeof page.next_page === "string" && page.next_page.trim() ? page.next_page.trim() : null;
      if (next) {
        if (seen.has(next)) return;
        seen.add(next);
        viaNext = true;
        page = await get(next);
        continue;
      }
      // bez next_page: posun přes from/limit podle total_items (jen když API stránkuje takto od začátku)
      const total = Number(page.total_items);
      if (!viaNext && items.length && Number.isFinite(total) && read < total) {
        page = await get(`${path}${sep}limit=${limit}&from=${read}`);
        continue;
      }
      return;
    }
  }
  return { get, all };
}

export async function testAction1(c: Creds, fetchImpl: FetchLike = fetch as FetchLike) {
  const cl = action1Client(c, fetchImpl);
  const orgs: { id: string; name: string }[] = [];
  for await (const o of cl.all("/organizations")) if (o?.id) orgs.push({ id: String(o.id), name: String(o.name ?? o.id) });
  let endpoints = 0;
  for (const o of orgs.slice(0, 20)) {
    const p = await cl.get(`/endpoints/managed/${encodeURIComponent(o.id)}?limit=1`);
    endpoints += Number(p?.total_items) || (Array.isArray(p?.items) ? p.items.length : 0);
  }
  return { organizations: orgs, endpoints };
}

/* ---------- aktiva ---------- */

/** `last_seen` z Action1: UTC `yyyy-MM-dd_HH-mm-ss` (podle PSAction1), případně ISO. */
export function action1Date(v: unknown): Date | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const m = v.trim().match(/^(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})$/);
  const d = m ? new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!, +m[6]!)) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function action1AssetType(os: string): AssetType {
  const o = os.toLowerCase();
  if (/server/.test(o)) return "server";
  if (/mac ?os|os x|darwin/.test(o)) return "laptop";
  if (/linux|ubuntu|debian|red hat|rhel|centos|suse|rocky|alma/.test(o)) return "server";
  return "workstation";
}

const macs = (v: unknown) =>
  (Array.isArray(v) ? v : typeof v === "string" ? v.split(/[,;\s]+/) : [])
    .map((x) => String(x).trim().toLowerCase().replace(/-/g, ":"))
    .filter((x) => /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(x));

/** Organizace, které připojení čte (s ohledem na mapování na společnosti). */
async function organizations(cl: ReturnType<typeof action1Client>) {
  const out: { id: string; name: string }[] = [];
  for await (const o of cl.all("/organizations")) if (o?.id) out.push({ id: String(o.id), name: String(o.name ?? o.id) });
  return out;
}

/** Konektor jednoho účtu Action1: zařízení všech organizací, organizace → společnost. */
export function createAction1Connector(c: Action1Conn, fallbackCompany: string, fetchImpl: FetchLike = fetch as FetchLike): Connector<null> {
  const cl = action1Client(c, fetchImpl);
  const scoped = !!c.companyId || c.groupMap.length > 0;
  return {
    id: KIND,
    async *collect(_p, ctx) {
      const orgs = await organizations(cl);
      ctx.log(`Action1 ${c.url}: ${orgs.length} ${orgs.length === 1 ? "organizace" : "organizací"}`);
      for (const o of orgs) {
        const companyId = companyForAgent(c, [o.name, o.id], fallbackCompany);
        let n = 0;
        for await (const e of cl.all(`/endpoints/managed/${encodeURIComponent(o.id)}`)) {
          if (!e?.id || !e.name) continue;
          n++;
          const os = String(e.OS ?? e.os ?? "");
          yield {
            sourceType: "action1",
            sourceRef: `${o.id}:${e.id}`,
            connectionId: c.id,
            companyId,
            matchInCompany: scoped,
            name: String(e.name),
            assetType: action1AssetType(os),
            hostname: String(e.name),
            macAddresses: macs(e.MAC ?? e.mac),
            osName: os || null,
            attributes: { action1: { org: o.name, orgId: o.id, id: String(e.id), status: e.status ?? null, rebootRequired: e.reboot_required ?? null, lastSeen: e.last_seen ?? null } },
            raw: { id: String(e.id), status: e.status ?? null },
            seenAt: action1Date(e.last_seen) ?? undefined,
          } satisfies DiscoveredAsset;
        }
        ctx.log(`Action1 ${o.name}: ${n} zařízení`);
      }
    },
  };
}

/* ---------- zranitelnosti ---------- */

/** CVE zařízení všech organizací: pro každé CVE organizace dotčená zařízení a software (verze). */
export async function* action1Vulns(c: Creds, log: (m: string) => void, fetchImpl: FetchLike = fetch as FetchLike): AsyncGenerator<VulnRecord> {
  const cl = action1Client(c, fetchImpl);
  for (const o of await organizations(cl)) {
    let cves = 0;
    for await (const v of cl.all(`/vulnerabilities/${encodeURIComponent(o.id)}`)) {
      const cveId = String(v?.cve_id ?? "").trim().toUpperCase();
      if (!/^CVE-\d{4}-\d{4,}$/.test(cveId)) continue;
      if (++cves > MAX_CVES) {
        log(`Action1 ${o.name}: víc než ${MAX_CVES} CVE – zbytek při další synchronizaci se nenačte, zužte rozsah credentials`);
        break;
      }
      const score = Number(v.cvss_score);
      const cvss = Number.isFinite(score) && score > 0 ? score : null;
      const severity = normSeverity(v.base_severity, cvss);
      for await (const e of cl.all(`/vulnerabilities/${encodeURIComponent(o.id)}/${encodeURIComponent(cveId)}/endpoints`)) {
        if (!e?.endpoint_id) continue;
        const sw: any[] = Array.isArray(e.software) && e.software.length ? e.software : [null];
        for (const s of sw) {
          const versions = Array.isArray(s?.versions) ? s.versions.map((x: any) => String(x?.version ?? "").trim()).filter(Boolean) : [];
          yield {
            agentId: `${o.id}:${e.endpoint_id}`,
            cveId,
            severity,
            cvssScore: cvss,
            packageName: String(s?.product_name ?? s?.name ?? "").slice(0, 300),
            packageVersion: versions.join(", ").slice(0, 200),
            description: null,
            reference: `https://nvd.nist.gov/vuln/detail/${cveId}`,
            publishedAt: null,
            detectedAt: null,
          };
        }
      }
    }
    log(`Action1 ${o.name}: ${Math.min(cves, MAX_CVES)} CVE`);
  }
}

/* ---------- běh a plánovač ---------- */

export async function action1Running(db: Db, id: string) {
  return (await db.select({ id: discoveryRuns.id }).from(discoveryRuns).where(and(eq(discoveryRuns.connectionId, id), eq(discoveryRuns.status, "running")))).length > 0;
}

export async function startAction1Sync(db: Db, c: Action1Conn, companyId: string, trigger: "manual" | "schedule", fetchImpl?: FetchLike) {
  return startRun(
    db,
    KIND,
    createAction1Connector(c, companyId, fetchImpl),
    null,
    { url: c.url, connection: c.name, vulnerabilities: c.vulnEnabled, trigger },
    async (ctx) => {
      let stats: Record<string, number> = {};
      if (c.vulnEnabled) {
        ctx.log("načítám zranitelnosti (CVE) z Action1");
        try {
          stats = await syncVulnerabilities(db, action1Vulns(c, ctx.log, fetchImpl), ctx.log, c.id, undefined, KIND);
        } catch (e) {
          // aktiva jsou načtená – chyba zranitelností nemá shodit celý běh
          ctx.log(`CHYBA zranitelností: ${(e as Error).message}`);
          stats = { vulnError: 1 };
        }
        // pravidla výjimek (v1.189): výjimka pro CVE / produkt / verzi i na nové nálezy
        const ex = await applyExceptionRules(db);
        if (ex.applied || ex.released) ctx.log(`pravidla výjimek: ${ex.applied} nově s výjimkou, ${ex.released} znovu otevřených`);
        const sp = await applySuppressionRules(db);
        if (sp.suppressed || sp.released || sp.expired) ctx.log(`utlumení: ${sp.suppressed} nově utlumených, ${sp.released + sp.expired} znovu otevřených`);
      }
      const h = await recomputeHealth(db);
      ctx.log(`semafor: ${h.red} červených, ${h.orange} oranžových, ${h.green} zelených, ${h.unknown} bez dat`);
      return stats;
    },
    c.companyId ?? companyId,
    c.id,
  );
}

/** Plánovač: každé zapnuté připojení po uplynutí jeho intervalu. */
export async function autoAction1Sync(db: Db, config: Config, now = new Date(), fetchImpl?: FetchLike) {
  for (const c of await listAction1(db, config)) {
    if (!c.enabled || !c.clientSecret || !c.autoSyncHours || (await action1Running(db, c.id))) continue;
    const [last] = await db.select({ at: discoveryRuns.createdAt }).from(discoveryRuns).where(eq(discoveryRuns.connectionId, c.id)).orderBy(desc(discoveryRuns.createdAt)).limit(1);
    if (last && now.getTime() - last.at.getTime() < c.autoSyncHours * 3600_000) continue;
    const { runId } = await startAction1Sync(db, c, c.companyId ?? ROOT_COMPANY_ID, "schedule", fetchImpl);
    await audit(db, { action: "discovery.started", entityType: "discovery_run", entityId: runId, details: { connector: KIND, connection: c.name, trigger: "schedule" } });
  }
}
