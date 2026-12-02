import { SOC_CASE_OPEN, SOC_GROUP_LABELS, SOC_OPEN_STATUSES, effectiveLevel, socSeverity, type SocGroupKind, type SocGroupingDto } from "@contix/shared";
import { and, desc, gte, inArray, isNull, or } from "drizzle-orm";
import type { Db } from "../../db/client";
import { alertSuggestions, assets, socCases, socIocs } from "../../db/schema";
import { caseCode, getSocSettings } from "./service";

/* ============================================================
 * Návrhy seskupení alertů do případu (v1.135, ADR-224).
 * Otevřené alerty bez případu v okně korelace (min. 24 h) se seskupí podle společného hostitele, uživatele,
 * aktivního IOC nebo zdrojové IP. Na rozdíl od automatické korelace (ADR-047) nic nezakládá – analytik návrh
 * potvrdí (nový případ / přidat do otevřeného případu se stejným klíčem). Funguje bez AI.
 * ============================================================ */

type Row = typeof alertSuggestions.$inferSelect;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const IGNORED_USERS = new Set(["system", "root", "-", "n/a", "unknown", "nt authority\\system", "local service", "network service"]);

function keysOf(a: Row, iocs: { type: string; value: string }[], assetNames: Map<string, string> = new Map()): { kind: SocGroupKind; value: string; label: string }[] {
  const sm = (a.sample ?? {}) as Record<string, unknown>;
  const out: { kind: SocGroupKind; value: string; label: string }[] = [];
  const host = a.agentId ?? a.assetId ?? str(sm.host);
  if (host) out.push({ kind: "host", value: host, label: a.agentName ?? str(sm.host) ?? (a.assetId ? assetNames.get(a.assetId) : null) ?? host });
  const user = str(sm.srcuser) ?? str(sm.dstuser);
  if (user && !IGNORED_USERS.has(user.toLowerCase())) out.push({ kind: "user", value: user.toLowerCase(), label: user });
  if (iocs.length) {
    const hay = `${a.title ?? ""}\n${a.description}\n${JSON.stringify(sm)}`.toLowerCase();
    for (const i of iocs) if (hay.includes(i.value.toLowerCase())) out.push({ kind: "ioc", value: `${i.type}:${i.value.toLowerCase()}`, label: i.value });
  }
  const ip = str(sm.srcip);
  if (ip) out.push({ kind: "ip", value: ip, label: ip });
  return out;
}

export async function groupingSuggestions(db: Db, companyIds: string[], now = new Date()): Promise<SocGroupingDto[]> {
  if (!companyIds.length) return [];
  const s = await getSocSettings(db);
  const since = new Date(now.getTime() - Math.max(24, s.correlationHours) * 3600_000);
  const loose = await db
    .select()
    .from(alertSuggestions)
    .where(and(inArray(alertSuggestions.companyId, companyIds), inArray(alertSuggestions.status, [...SOC_OPEN_STATUSES]), isNull(alertSuggestions.caseId), gte(alertSuggestions.lastSeen, since)))
    .orderBy(desc(alertSuggestions.lastSeen))
    .limit(2000);
  if (loose.length < 2) return [];
  const today = now.toISOString().slice(0, 10);
  const iocRows = await db
    .select({ companyId: socIocs.companyId, type: socIocs.type, value: socIocs.value })
    .from(socIocs)
    .where(and(inArray(socIocs.companyId, companyIds), isNull(socIocs.revokedAt), or(isNull(socIocs.validUntil), gte(socIocs.validUntil, today))));
  const iocsBy = new Map<string, { type: string; value: string }[]>();
  for (const i of iocRows) if (i.value.length >= 4) iocsBy.set(i.companyId, [...(iocsBy.get(i.companyId) ?? []), i]);

  const assetIds = [...new Set(loose.map((a) => a.assetId).filter((x): x is string => !!x))];
  const assetNames = new Map(assetIds.length ? (await db.select({ id: assets.id, name: assets.name }).from(assets).where(inArray(assets.id, assetIds))).map((x) => [x.id, x.name]) : []);
  // skupiny podle (společnost, druh, hodnota)
  const groups = new Map<string, { kind: SocGroupKind; value: string; label: string; companyId: string; alerts: Row[] }>();
  for (const a of loose) {
    for (const k of keysOf(a, iocsBy.get(a.companyId) ?? [], assetNames)) {
      const gk = `${a.companyId}|${k.kind}:${k.value}`;
      const g = groups.get(gk) ?? { ...k, companyId: a.companyId, alerts: [] };
      if (!g.alerts.includes(a)) g.alerts.push(a);
      groups.set(gk, g);
    }
  }
  // otevřené případy se stejným klíčem (klíče jejich alertů)
  const openCases = await db.select().from(socCases).where(and(inArray(socCases.companyId, companyIds), inArray(socCases.status, [...SOC_CASE_OPEN])));
  const caseByKey = new Map<string, (typeof openCases)[number]>();
  if (openCases.length) {
    const members = await db.select().from(alertSuggestions).where(inArray(alertSuggestions.caseId, openCases.map((c) => c.id)));
    for (const m of members) {
      const c = openCases.find((x) => x.id === m.caseId)!;
      for (const k of keysOf(m, iocsBy.get(m.companyId) ?? [])) {
        const gk = `${m.companyId}|${k.kind}:${k.value}`;
        if (!caseByKey.has(gk)) caseByKey.set(gk, c);
      }
    }
  }
  const order: Record<SocGroupKind, number> = { host: 0, user: 1, ioc: 2, ip: 3 };
  const seen = new Set<string>();
  const out: SocGroupingDto[] = [];
  for (const [gk, g] of [...groups].sort((a, b) => order[a[1].kind] - order[b[1].kind])) {
    const c = caseByKey.get(gk) ?? null;
    if (g.alerts.length < (c ? 1 : 2)) continue;
    // stejná sada alertů pod jiným klíčem se nenabízí dvakrát (přednost má hostitel)
    const sig = g.alerts.map((a) => a.id).sort().join(",");
    if (seen.has(sig)) continue;
    seen.add(sig);
    const lv = (a: Row) => effectiveLevel(a.ruleLevel, a.exposure as never);
    const sorted = [...g.alerts].sort((a, b) => lv(b) - lv(a) || b.lastSeen.getTime() - a.lastSeen.getTime());
    out.push({
      key: gk,
      kind: g.kind,
      value: g.label,
      companyId: g.companyId,
      severity: socSeverity(Math.max(...g.alerts.map(lv))),
      firstSeen: new Date(Math.min(...g.alerts.map((a) => a.firstSeen.getTime()))).toISOString(),
      lastSeen: new Date(Math.max(...g.alerts.map((a) => a.lastSeen.getTime()))).toISOString(),
      alerts: sorted.slice(0, 50).map((a) => ({ id: a.id, title: a.title ?? a.description, severity: socSeverity(lv(a)), lastSeen: a.lastSeen.toISOString(), agentName: a.agentName })),
      case: c ? { id: c.id, code: caseCode(c.seq), title: c.title } : null,
      title: `${SOC_GROUP_LABELS[g.kind]}: ${g.label}`.slice(0, 300),
    });
  }
  const rank = { critical: 0, high: 1, medium: 2, low: 3 } as const;
  return out.sort((a, b) => rank[a.severity] - rank[b.severity] || b.lastSeen.localeCompare(a.lastSeen) || b.alerts.length - a.alerts.length).slice(0, 30);
}
