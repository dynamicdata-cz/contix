import {
  emptyLogSummary,
  evaluateHardening,
  evaluateLogCoverage,
  localLoggingFromHardening,
  loggingProfile,
  LoggingOverride,
  type HostInventory,
  type LogCoverageDto,
  type LogCoverageItemDto,
  type LogEvidence,
} from "@contix/shared";
import { and, desc, eq, gte, inArray, isNull, like, lt, notInArray, sql } from "drizzle-orm";
import type { Db } from "../../db/client";
import { assets, assetSources, hostInventories, logSources, monitoringFindings } from "../../db/schema";
import { applyMonitoringFindings, type MonitoringDesired } from "../integrations/monitoringFindings";
import { alertsSearch } from "../connections/wazuhAdapter";
import type { FetchLike } from "../discovery/connectors/wazuh";
import { assetForSyslogIp, setWazuhState, syslogSourceIp, SYSLOG_AGENT_ID, wazuhIndexerReady, type WazuhConn } from "../connections/wazuh";

/* ============================================================
 * Pokrytí logováním (v1.217, ADR-293). Z Wazuh Indexeru jen souhrn (agregace) za 7 dní – žádné kopírování logů.
 * Počítají se uložené alerty (všech úrovní): klidný server s aktivním agentem může mít 0 alertů a přesto logovat.
 * ============================================================ */

/** Souhrny zdrojů se načítají nejvýš jednou za hodinu (synchronizace alertů běží častěji). */
export const LOG_SOURCES_INTERVAL_MS = 3_600_000;
const DAY = 86_400_000;

type Bucket = { key: string | number; doc_count: number; last?: { value: number | null; value_as_string?: string }; d1?: { doc_count: number } };
const bucketTime = (b: Bucket) => (b.last?.value_as_string ? new Date(b.last.value_as_string) : b.last?.value != null ? new Date(b.last.value) : null);

/** Tělo agregace ve tvaru 4.x (adaptér ho převede pro Wazuh 5). */
export function logSourcesQuery(now: Date) {
  const sub = { last: { max: { field: "timestamp" } }, d1: { filter: { range: { timestamp: { gte: new Date(now.getTime() - DAY).toISOString() } } } } };
  return {
    size: 0,
    track_total_hits: false,
    query: { bool: { filter: [{ range: { timestamp: { gte: new Date(now.getTime() - 7 * DAY).toISOString() } } }] } },
    aggs: {
      log_agents: { terms: { field: "agent.id", size: 5000 }, aggs: sub },
      log_syslog: { filter: { term: { "agent.id": SYSLOG_AGENT_ID } }, aggs: { src: { terms: { field: "location", size: 2000 }, aggs: sub } } },
    },
  };
}

/** Načte souhrn zdrojů jednoho Wazuhu a uloží ho (zdroje, které 7 dní mlčí, zmizí). */
export async function syncLogSources(db: Db, w: WazuhConn, fetchImpl: FetchLike, now = new Date()) {
  if (!wazuhIndexerReady(w)) return { agents: 0, syslog: 0, skipped: "indexer" as const };
  const res = await alertsSearch(w, logSourcesQuery(now), fetchImpl);
  const agentBuckets: Bucket[] = res.aggregations?.log_agents?.buckets ?? [];
  const sysBuckets: Bucket[] = res.aggregations?.log_syslog?.src?.buckets ?? [];
  // agent Wazuhu → aktivum přes vazbu z inventáře (asset_sources)
  const refs = await db
    .select({ ref: assetSources.sourceRef, assetId: assetSources.assetId, companyId: assets.companyId })
    .from(assetSources)
    .innerJoin(assets, eq(assets.id, assetSources.assetId))
    .where(and(eq(assetSources.sourceType, "wazuh"), eq(assetSources.connectionId, w.id)));
  const byRef = new Map(refs.map((r) => [r.ref, r]));
  type Row = typeof logSources.$inferInsert;
  const rows: Row[] = [];
  for (const b of agentBuckets) {
    const key = String(b.key);
    // manažer (000) nese i syslog – ten se počítá zvlášť podle IP odesílatele
    if (key === SYSLOG_AGENT_ID) continue;
    const r = byRef.get(key);
    rows.push({ connectionId: w.id, kind: "agent", sourceKey: key.slice(0, 64), assetId: r?.assetId ?? null, companyId: r?.companyId ?? w.companyId ?? undefined, lastEventAt: bucketTime(b), events24h: b.d1?.doc_count ?? 0, events7d: b.doc_count, syncedAt: now });
  }
  for (const b of sysBuckets) {
    const ip = syslogSourceIp(SYSLOG_AGENT_ID, String(b.key));
    if (!ip) continue; // location u manažera je i cesta k souboru (/var/log/…) – to není zdroj syslogu
    const a = await assetForSyslogIp(db, w.companyId, ip);
    rows.push({ connectionId: w.id, kind: "syslog", sourceKey: ip, assetId: a?.id ?? null, companyId: a?.companyId ?? w.companyId ?? undefined, lastEventAt: bucketTime(b), events24h: b.d1?.doc_count ?? 0, events7d: b.doc_count, syncedAt: now });
  }
  for (let i = 0; i < rows.length; i += 200)
    await db
      .insert(logSources)
      .values(rows.slice(i, i + 200))
      .onConflictDoUpdate({
        target: [logSources.connectionId, logSources.kind, logSources.sourceKey],
        set: {
          assetId: sql`excluded.asset_id`,
          companyId: sql`excluded.company_id`,
          lastEventAt: sql`excluded.last_event_at`,
          events24h: sql`excluded.events_24h`,
          events7d: sql`excluded.events_7d`,
          syncedAt: sql`excluded.synced_at`,
        },
      });
  await db.delete(logSources).where(and(eq(logSources.connectionId, w.id), lt(logSources.syncedAt, now)));
  await setWazuhState(db, w.id, { logSourcesSyncedAt: now.toISOString(), logSourcesLastResult: `${rows.filter((r) => r.kind === "agent").length} agentů, ${rows.filter((r) => r.kind === "syslog").length} zdrojů syslogu` });
  await syncLogFindings(db, now).catch(() => undefined);
  return { agents: rows.filter((r) => r.kind === "agent").length, syslog: rows.filter((r) => r.kind === "syslog").length };
}

/** Při synchronizaci alertů: souhrn jednou za hodinu; chyba se jen zapíše do stavu připojení (alerty běží dál). */
export async function maybeSyncLogSources(db: Db, w: WazuhConn, fetchImpl: FetchLike, now = new Date()) {
  const last = w.state.logSourcesSyncedAt ? Date.parse(w.state.logSourcesSyncedAt) : 0;
  if (now.getTime() - last < LOG_SOURCES_INTERVAL_MS) return null;
  try {
    return await syncLogSources(db, w, fetchImpl, now);
  } catch (e) {
    await setWazuhState(db, w.id, { logSourcesLastResult: `Chyba: ${(e as Error).message}`.slice(0, 500) });
    return null;
  }
}

type WazuhAttr = { agentId?: string; status?: string; lastKeepAlive?: string } | undefined;
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
const SKIP_TYPES = ["facility", "information_asset", "business_service", "business_process", "personnel", "supplier", "rack", "network_socket"] as const;

/** Pokrytí logováním aktiv společnosti (jen technická aktiva v provozu). `assetId` = jedno aktivum. */
export async function logCoverage(db: Db, companyId: string, opts: { assetId?: string; now?: Date } = {}): Promise<LogCoverageDto> {
  const now = opts.now ?? new Date();
  const list = await db
    .select({ id: assets.id, name: assets.name, assetType: assets.assetType, criticality: assets.criticality, ipAddresses: assets.ipAddresses, attributes: assets.attributes })
    .from(assets)
    .where(
      and(
        eq(assets.companyId, companyId),
        notInArray(assets.assetType, [...SKIP_TYPES]),
        notInArray(assets.lifecycleStatus, ["retired", "disposed"]),
        opts.assetId ? eq(assets.id, opts.assetId) : undefined,
      ),
    )
    .orderBy(assets.name);
  const ids = list.map((a) => a.id);
  const [srcs, wz, invs, unmatched, synced] = await Promise.all([
    ids.length ? db.select().from(logSources).where(inArray(logSources.assetId, ids)) : [],
    ids.length ? db.select({ assetId: assetSources.assetId, ref: assetSources.sourceRef }).from(assetSources).where(and(eq(assetSources.sourceType, "wazuh"), inArray(assetSources.assetId, ids))) : [],
    ids.length
      ? db
          .selectDistinctOn([hostInventories.assetId], { assetId: hostInventories.assetId, data: hostInventories.data })
          .from(hostInventories)
          .where(inArray(hostInventories.assetId, ids))
          .orderBy(hostInventories.assetId, desc(hostInventories.collectedAt))
      : [],
    opts.assetId ? [] : db.select().from(logSources).where(and(eq(logSources.companyId, companyId), eq(logSources.kind, "syslog"), isNull(logSources.assetId))).orderBy(desc(logSources.lastEventAt)).limit(200),
    db.select({ at: sql<string | null>`max(${logSources.syncedAt})` }).from(logSources).where(eq(logSources.companyId, companyId)),
  ]);
  const summary = emptyLogSummary();
  const items: LogCoverageItemDto[] = list.map((a) => {
    const attrs = (a.attributes ?? {}) as { wazuh?: WazuhAttr; logging?: unknown };
    const ov = LoggingOverride.safeParse(attrs.logging ?? null);
    const override = attrs.logging && ov.success ? ov.data : null;
    const profile = loggingProfile(a.assetType, a.criticality, override);
    const mine = srcs.filter((s) => s.assetId === a.id);
    const agentRef = attrs.wazuh?.agentId ?? wz.find((x) => x.assetId === a.id && x.ref !== SYSLOG_AGENT_ID)?.ref ?? null;
    // agent 000 je manažer sám – jeho logy (vč. syslogu ostatních) nejsou logy tohoto aktiva
    const agentSrc = agentRef && agentRef !== SYSLOG_AGENT_ID ? mine.find((s) => s.kind === "agent" && s.sourceKey === agentRef) : undefined;
    const inv = invs.find((x) => x.assetId === a.id);
    const local = localLoggingFromHardening(inv ? evaluateHardening(inv.data as unknown as HostInventory).results : null);
    const evidence: LogEvidence = {
      wazuhAgent:
        agentRef && agentRef !== SYSLOG_AGENT_ID
          ? { agentId: agentRef, state: attrs.wazuh?.status ?? null, lastKeepAlive: attrs.wazuh?.lastKeepAlive ?? null, lastEventAt: iso(agentSrc?.lastEventAt), events24h: agentSrc ? agentSrc.events24h : null }
          : null,
      syslog: mine.filter((s) => s.kind === "syslog").map((s) => ({ ip: s.sourceKey, lastEventAt: iso(s.lastEventAt), events24h: s.events24h })),
      journald: local.journald,
      auditd: local.auditd,
    };
    const result = evaluateLogCoverage(profile, evidence, now.getTime());
    summary[result.status]++;
    return { asset: { id: a.id, name: a.name, assetType: a.assetType, criticality: a.criticality, ipAddresses: a.ipAddresses }, profile, override, evidence, result };
  });
  const at = synced[0]?.at;
  return {
    items,
    summary,
    sourcesSyncedAt: at ? new Date(at).toISOString() : null,
    unmatchedSyslog: unmatched.map((s) => ({ ip: s.sourceKey, lastEventAt: iso(s.lastEventAt), events24h: s.events24h })),
  };
}

/** Úprava očekávaného logování u aktiva (null = zpět na výchozí profil). */
export async function setAssetLogging(db: Db, companyId: string, assetId: string, override: LoggingOverride | null) {
  const [a] = await db.select({ attributes: assets.attributes }).from(assets).where(and(eq(assets.id, assetId), eq(assets.companyId, companyId)));
  if (!a) return false;
  const attrs = { ...((a.attributes ?? {}) as Record<string, unknown>) };
  if (override && (override.na || override.required || override.maxGapHours)) attrs.logging = override;
  else delete attrs.logging;
  await db.update(assets).set({ attributes: attrs, updatedAt: new Date() }).where(eq(assets.id, assetId));
  return true;
}

/** Souhrny starší než tohle se nepovažují za aktuální – nálezy, semafor ani monitor z nich nevychází (v1.218). */
export const LOG_SOURCES_FRESH_MS = 48 * 3_600_000;

/** Společnosti s aktuálními souhrny z Wazuhu (aspoň jeden zdroj načtený za posledních 48 h). */
export async function logFreshCompanies(db: Db, now = new Date()): Promise<string[]> {
  const rows = await db
    .selectDistinct({ companyId: logSources.companyId })
    .from(logSources)
    .where(gte(logSources.syncedAt, new Date(now.getTime() - LOG_SOURCES_FRESH_MS)));
  return rows.map((r) => r.companyId);
}

/**
 * Nálezy monitoringu z pokrytí logováním (v1.218, ADR-293): aktivum s očekávaným centrálním sběrem bez událostí
 * ve Wazuhu (`log_not_covered`) a mlčící zdroj syslogu (`log_source_silent`). Jen u společností s aktuálními
 * souhrny – bez dat se nic neotevírá ani neuzavírá. Odpojený agent Wazuhu řeší `wazuh_agent_stale`.
 */
export async function syncLogFindings(db: Db, now = new Date()) {
  const companies = await logFreshCompanies(db, now);
  if (!companies.length) return { opened: 0, fixed: 0, reopened: 0 };
  const desired: MonitoringDesired[] = [];
  for (const companyId of companies) {
    const cov = await logCoverage(db, companyId, { now });
    for (const i of cov.items) {
      const high = i.asset.criticality === "high" || i.asset.criticality === "critical";
      const base = { companyId, connectionId: null, assetId: i.asset.id, key: `log:${i.asset.id}`, subject: i.asset.name.slice(0, 500) };
      if (i.result.items.central === "missing")
        desired.push({ ...base, code: "log_not_covered", severity: high ? "high" : "medium", detail: `${i.asset.name}: ve Wazuhu za posledních 7 dní žádné události (agent Wazuhu ani syslog), očekává se centrální sběr.` });
      const silent = i.result.reasons.find((r) => r.code === "syslog_stale");
      if (silent && i.result.items.central !== "ok")
        desired.push({
          ...base,
          code: "log_source_silent",
          severity: high ? "high" : "medium",
          detail: `${i.asset.name}: syslog z ${silent.params?.ip ?? "?"} ${Number(silent.params?.hours) >= 0 ? `mlčí ${silent.params?.hours} h` : "bez události"} (povolený odstup ${i.profile?.maxGapHours ?? 24} h).`,
        });
    }
  }
  const r = await applyMonitoringFindings(db, desired, and(like(monitoringFindings.code, "log\\_%"), inArray(monitoringFindings.companyId, companies))!, now);
  // změna nálezů = změna semaforu aktiv
  if (r.opened || r.fixed || r.reopened) await import("../vulnerabilities/service").then((m) => m.recomputeHealth(db, now));
  return r;
}
