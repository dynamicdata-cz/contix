import {
  AGENT_ONLINE_MS,
  FEED_FRESH_MS,
  type AssetStatusFeedDto,
  assetRecordGaps,
  evaluateHardening,
  HARDENING_CHECKS,
  nextReview,
  statusTone,
  VULN_PRIORITIES,
  worstLevel,
  type AssetStatusAlertDto,
  type AssetStatusDto,
  type AssetStatusKevDto,
  type HostInventory,
  type VulnPriority,
} from "@contix/shared";
import { and, desc, eq, exists, gte, inArray, isNull, ne, or, sql } from "drizzle-orm";
import type { Context } from "hono";
import { hasPerm } from "../../auth/middleware";
import { getSettings, type AppEnv } from "../../auth/service";
import { inScope, riskPolicies } from "../../auth/scope";
import { policyInScope } from "../policies/sharing";
import type { Db } from "../../db/client";
import {
  agents,
  alertSuggestions,
  assets,
  assetSources,
  assetVulnerabilities,
  connections,
  hostFindings,
  secTestFindings,
  hostInventories,
  incidentAssets,
  incidents,
  policies,
  policyAssets,
  policyVersions,
  riskAssets,
  risks,
  tasks,
  vulnIntel,
  type AssetRow,
} from "../../db/schema";
import { localeOf } from "../i18n/service";
import { riskListItem, riskListRows } from "../risks/routes";
import { getVulnSla, vulnDueSql, vulnPrioritySql } from "../vulnerabilities/intel";

const DAY = 86400_000;
const SEV_RANK = { high: 0, medium: 1, low: 2 } as const;
const iso = (d: Date | string | null | undefined) => (d == null ? null : typeof d === "string" ? d : d.toISOString());

/**
 * Souhrn stavu aktiva pro panel na kartě aktiva (v1.188, ADR-275). Každý oddíl respektuje oprávnění uživatele;
 * co uživatel nesmí vidět, je `null` a panel dlaždici nezobrazí.
 */
export async function buildAssetStatus(db: Db, c: Context<AppEnv>, a: AssetRow, now = new Date()): Promise<AssetStatusDto> {
  const today = now.toISOString().slice(0, 10);
  const canRisks = hasPerm(c, "risks:read");
  const canIncidents = hasPerm(c, "incidents:read");
  const canSoc = hasPerm(c, "soc:read");
  const canDocs = hasPerm(c, "policies:read");
  const canTasks = hasPerm(c, "actions:read");
  const locale = (await localeOf(db, c)).startsWith("cs") ? "cs" : "en";

  const sla = await getVulnSla(db);
  // agent CONTIX: přes inventář, který se promítá do aktiva, nebo podle jména hostitele (agent hlásí přes koncentrátor)
  const shortName = (x: string | null | undefined) => (x ?? "").trim().toLowerCase().split(".")[0] ?? "";
  const names = [...new Set([shortName(a.hostname), shortName(a.name)].filter(Boolean))];
  const [invs, contixAgents, sources] = await Promise.all([
    db
      .select({ id: hostInventories.id, collectedAt: hostInventories.collectedAt, data: hostInventories.data, connection: connections.name, kind: connections.kind })
      .from(hostInventories)
      .leftJoin(connections, eq(connections.id, hostInventories.connectionId))
      .where(eq(hostInventories.assetId, a.id))
      .orderBy(desc(hostInventories.collectedAt)),
    db
      .select({ version: agents.version, lastSeenAt: agents.lastSeenAt, status: agents.status, hostname: agents.hostname, inventoryId: agents.inventoryId, connection: connections.name })
      .from(agents)
      .innerJoin(connections, eq(connections.id, agents.connectionId))
      .leftJoin(hostInventories, eq(hostInventories.id, agents.inventoryId))
      .where(
        and(
          isNull(agents.retiredAt),
          inScope(c, agents.companyId),
          or(eq(hostInventories.assetId, a.id), names.length ? inArray(sql<string>`lower(split_part(${agents.hostname}, '.', 1))`, names) : sql`false`),
        ),
      )
      .orderBy(desc(agents.lastSeenAt))
      .limit(10),
    db.select({ sourceType: assetSources.sourceType, sourceRef: assetSources.sourceRef, lastSyncedAt: assetSources.lastSyncedAt }).from(assetSources).where(eq(assetSources.assetId, a.id)),
  ]);

  /* ---------- zdroje dat ---------- */
  const ago = (d: Date | null | undefined, ms: number) => (d ? now.getTime() - d.getTime() < ms : false);
  const ca = contixAgents[0];
  const wazuhAttr = (a.attributes as { wazuh?: { agentId?: string; status?: string; version?: string; lastKeepAlive?: string } } | null)?.wazuh;
  const wazuhSrc = sources.find((s) => s.sourceType === "wazuh");
  const contix = ca ? { version: ca.version, lastSeenAt: iso(ca.lastSeenAt), online: ago(ca.lastSeenAt, AGENT_ONLINE_MS), approved: ca.status === "approved" } : null;
  const wazuh = wazuhSrc || wazuhAttr?.agentId ? { agentId: wazuhAttr?.agentId ?? wazuhSrc!.sourceRef, status: wazuhAttr?.status ?? null, version: wazuhAttr?.version ?? null, lastKeepAlive: wazuhAttr?.lastKeepAlive ?? null } : null;
  const feeds: AssetStatusFeedDto[] = [];
  for (const g of contixAgents)
    feeds.push({ kind: "agent", connection: g.connection, detail: g.version ? `v${g.version}${g.status === "approved" ? "" : ` · ${g.status}`}` : g.status, at: iso(g.lastSeenAt), ok: g.status === "approved" ? ago(g.lastSeenAt, AGENT_ONLINE_MS) : false, hostId: g.inventoryId });
  const agentInv = new Set(contixAgents.map((g) => g.inventoryId).filter(Boolean));
  // inventář ze sběrače (bez agenta) – jeden řádek na připojení
  const seenConn = new Set<string>();
  for (const h of invs) {
    if (agentInv.has(h.id)) continue;
    const key = h.connection ?? h.id;
    if (seenConn.has(key)) continue;
    seenConn.add(key);
    feeds.push({ kind: "collector", connection: h.connection, detail: null, at: iso(h.collectedAt), ok: ago(h.collectedAt, FEED_FRESH_MS), hostId: h.id });
  }
  // manažer Wazuhu (agent 000) hlásí poslední spojení 9999-12-31 – místo něj čas synchronizace (v1.203.1)
  const ka = wazuh?.lastKeepAlive && !wazuh.lastKeepAlive.startsWith("9999") ? wazuh.lastKeepAlive : null;
  if (wazuh) feeds.push({ kind: "wazuh", connection: null, detail: [wazuh.status, wazuh.version].filter(Boolean).join(" · ") || null, at: ka ?? iso(wazuhSrc?.lastSyncedAt), ok: wazuh.status == null ? null : wazuh.status === "active", hostId: null });
  // ruční zadání a import nejsou zdrojem průběžných dat; sběrač je výše z inventáře
  const KNOWN = new Set(["action1", "network_scan", "ad", "netbox"]);
  for (const x of sources.filter((s) => !["wazuh", "manual", "import", "collector", "agent"].includes(s.sourceType)))
    feeds.push({ kind: (KNOWN.has(x.sourceType) ? x.sourceType : "other") as AssetStatusFeedDto["kind"], connection: KNOWN.has(x.sourceType) ? null : x.sourceType, detail: null, at: iso(x.lastSyncedAt), ok: null, hostId: null });
  const otherSources = sources.filter((s) => !["wazuh", "manual", "import"].includes(s.sourceType)).map((s) => ({ sourceType: s.sourceType, lastSyncedAt: iso(s.lastSyncedAt) }));
  const agent = feeds.length || invs.length ? { contix, wazuh, sources: otherSources, inventoryAt: iso(invs[0]?.collectedAt), feeds, tone: statusTone.feeds(feeds.map((f) => f.ok)) } : null;

  /* ---------- hardening ---------- */
  const titles = new Map(HARDENING_CHECKS.map((ch) => [ch.id, ch.title[locale]]));
  const evaluated = invs.map((h) => {
    const s = evaluateHardening(h.data as unknown as HostInventory);
    const failed = s.results
      .filter((r) => r.status === "fail")
      .sort((x, y) => SEV_RANK[x.sev] - SEV_RANK[y.sev])
      .slice(0, 5)
      .map((r) => ({ id: r.id, title: titles.get(r.id) ?? r.id, sev: r.sev }));
    return { hostId: h.id, score: s.score, pass: s.pass, fail: s.fail, failed, tone: statusTone.hardening(s.score) };
  });
  // s daty kontrol; bez nich jedna položka „bez dat“ (sběrač bez agenta CONTIX 0.3+), ať je vidět proč
  const scored = evaluated.filter((x) => x.score != null);
  const hardening = scored.length ? scored : evaluated.slice(0, 1);

  /* ---------- nálezy (konfigurace serveru ze sběrače, bezpečnostní testy) ---------- */
  const canTests = hasPerm(c, "sectests:read");
  const sevOrder = sql`case severity when 'critical' then 0 when 'high' then 1 when 'medium' then 2 else 3 end`;
  const [hostF, testF] = await Promise.all([
    db
      .select({ id: hostFindings.id, code: hostFindings.code, subject: hostFindings.subject, severity: hostFindings.severity, inventoryId: hostFindings.inventoryId, lastSeenAt: hostFindings.lastSeenAt })
      .from(hostFindings)
      .where(and(eq(hostFindings.assetId, a.id), eq(hostFindings.status, "open")))
      .orderBy(sevOrder, desc(hostFindings.lastSeenAt))
      .limit(500),
    canTests
      ? db
          .select({ id: secTestFindings.id, code: secTestFindings.code, title: secTestFindings.title, severity: secTestFindings.severity, host: secTestFindings.host, port: secTestFindings.port, runId: secTestFindings.runId, lastSeenAt: secTestFindings.lastSeenAt })
          .from(secTestFindings)
          .where(and(eq(secTestFindings.assetId, a.id), eq(secTestFindings.status, "open")))
          .orderBy(sevOrder, desc(secTestFindings.lastSeenAt))
          .limit(500)
      : Promise.resolve(null),
  ]);
  let findings: AssetStatusDto["findings"] = null;
  if (hostF.length || testF?.length) {
    const all = [
      ...hostF.map((f) => ({ kind: "host" as const, id: f.id, code: f.code, subject: f.subject, title: null, severity: f.severity, hostId: f.inventoryId, runId: null, lastSeenAt: f.lastSeenAt.toISOString() })),
      ...(testF ?? []).map((f) => ({ kind: "test" as const, id: f.id, code: f.code, subject: f.port ? `${f.host}:${f.port}` : f.host, title: f.title, severity: f.severity, hostId: null, runId: f.runId, lastSeenAt: f.lastSeenAt.toISOString() })),
    ];
    const rank = (x: string) => ({ critical: 0, high: 1, medium: 2, low: 3 })[x as "low"] ?? 4;
    all.sort((x, y) => rank(x.severity) - rank(y.severity) || y.lastSeenAt.localeCompare(x.lastSeenAt));
    const n = (sv: string) => all.filter((f) => f.severity === sv).length;
    const f = { open: all.length, critical: n("critical"), high: n("high"), medium: n("medium"), low: n("low"), items: all.slice(0, 5), tests: testF ? testF.length : null, host: hostF.length };
    findings = { ...f, tone: statusTone.findings(f) };
  }

  /* ---------- zranitelnosti ----------
   * Počty počítá databáze ze všech otevřených záznamů (aktivum jich může mít tisíce); načítají se jen řádky,
   * které panel zobrazí – pět nejdůležitějších a KEV (v1.188.2: dřív se načítalo nejvýš 5000 záznamů). */
  // stejně jako počty na aktivu: jen se známou závažností; nevyhodnocené (Wazuh „Pending evaluation“) zvlášť
  const openAny = and(eq(assetVulnerabilities.assetId, a.id), eq(assetVulnerabilities.status, "open"));
  const openVuln = and(openAny, ne(assetVulnerabilities.severity, "unknown"));
  const kevCol = sql<boolean>`coalesce(${vulnIntel.kev}, false)`;
  const due = sql<string | null>`${vulnDueSql(sla)}::text`;
  const [[agg], prioRows, [pend]] = await Promise.all([
    db
      .select({
        open: sql<number>`count(*)::int`,
        critical: sql<number>`count(*) filter (where ${assetVulnerabilities.severity} = 'critical')::int`,
        high: sql<number>`count(*) filter (where ${assetVulnerabilities.severity} = 'high')::int`,
        medium: sql<number>`count(*) filter (where ${assetVulnerabilities.severity} = 'medium')::int`,
        low: sql<number>`count(*) filter (where ${assetVulnerabilities.severity} = 'low')::int`,
        kev: sql<number>`count(distinct ${assetVulnerabilities.cveId}) filter (where ${kevCol})::int`,
        ransomware: sql<number>`count(distinct ${assetVulnerabilities.cveId}) filter (where coalesce(${vulnIntel.kevRansomware}, false))::int`,
        overdue: sql<number>`count(*) filter (where ${due}::date < current_date)::int`,
        maxEpss: sql<number | null>`max(${vulnIntel.epss})`,
      })
      .from(assetVulnerabilities)
      .innerJoin(assets, eq(assets.id, assetVulnerabilities.assetId))
      .leftJoin(vulnIntel, eq(vulnIntel.cveId, assetVulnerabilities.cveId))
      .where(openVuln),
    db
      .select({ p: vulnPrioritySql, n: sql<number>`count(*)::int` })
      .from(assetVulnerabilities)
      .innerJoin(assets, eq(assets.id, assetVulnerabilities.assetId))
      .leftJoin(vulnIntel, eq(vulnIntel.cveId, assetVulnerabilities.cveId))
      .where(openVuln)
      .groupBy(sql`1`),
    db.select({ n: sql<number>`count(*)::int` }).from(assetVulnerabilities).where(and(openAny, eq(assetVulnerabilities.severity, "unknown"))),
  ]);
  let vulns: AssetStatusDto["vulns"] = null;
  if (agg && (agg.open > 0 || (pend?.n ?? 0) > 0 || a.vulnCritical + a.vulnHigh + a.vulnMedium + a.vulnLow > 0)) {
    const rowSel = {
      id: assetVulnerabilities.id,
      cveId: assetVulnerabilities.cveId,
      severity: assetVulnerabilities.severity,
      packageName: assetVulnerabilities.packageName,
      packageVersion: assetVulnerabilities.packageVersion,
      endpoint: assetVulnerabilities.endpoint,
      prio: vulnPrioritySql,
      due,
      epss: vulnIntel.epss,
      kev: kevCol,
    };
    const order = [desc(kevCol), vulnPrioritySql, sql`${vulnIntel.epss} desc nulls last`, assetVulnerabilities.cveId] as const;
    const [topRows, kevRows] = await Promise.all([
      db.select(rowSel).from(assetVulnerabilities).innerJoin(assets, eq(assets.id, assetVulnerabilities.assetId)).leftJoin(vulnIntel, eq(vulnIntel.cveId, assetVulnerabilities.cveId)).where(openVuln).orderBy(...order).limit(5),
      // KEV: jedna položka na CVE (víc balíčků se stejnou CVE = víc míst výskytu, ukáže se první)
      db
        .selectDistinctOn([assetVulnerabilities.cveId], { ...rowSel, i: vulnIntel })
        .from(assetVulnerabilities)
        .innerJoin(assets, eq(assets.id, assetVulnerabilities.assetId))
        .innerJoin(vulnIntel, eq(vulnIntel.cveId, assetVulnerabilities.cveId))
        .where(and(openVuln, eq(vulnIntel.kev, true)))
        .orderBy(assetVulnerabilities.cveId, vulnPrioritySql)
        .limit(200),
    ]);
    const prio = (n: number) => VULN_PRIORITIES[Math.min(Math.max(n, 1), 4) - 1]!;
    const byPriority = Object.fromEntries(VULN_PRIORITIES.map((p) => [p, 0])) as Record<VulnPriority, number>;
    for (const r of prioRows) byPriority[prio(r.p)] += r.n;
    const kevSorted = kevRows.sort((x, y) => x.prio - y.prio || (y.epss ?? 0) - (x.epss ?? 0)).slice(0, 20);
    const soc = canSoc ? await socAlertsFor(db, c, a.id, kevSorted.map((v) => v.cveId), now) : null;
    const kevItems: AssetStatusKevDto[] = kevSorted.map((v) => ({
      cveId: v.cveId,
      packageName: v.packageName,
      packageVersion: v.packageVersion,
      endpoint: v.endpoint || null,
      severity: v.severity,
      epss: v.epss ?? null,
      due: v.due,
      overdue: !!v.due && v.due < today,
      name: v.i.kevName ?? null,
      vendor: v.i.kevVendor ?? null,
      product: v.i.kevProduct ?? null,
      description: v.i.kevDescription ?? null,
      action: v.i.kevAction ?? null,
      cwes: v.i.kevCwes ?? [],
      ransomware: !!v.i.kevRansomware,
      dateAdded: v.i.kevDateAdded ?? null,
      kevDueDate: v.i.kevDueDate ?? null,
      alerts: soc ? (soc.byCve.get(v.cveId.toUpperCase()) ?? []) : null,
    }));
    const v = {
      open: agg.open,
      pending: pend?.n ?? 0,
      critical: agg.critical,
      high: agg.high,
      medium: agg.medium,
      low: agg.low,
      kev: agg.kev,
      ransomware: agg.ransomware,
      overdue: agg.overdue,
      maxEpss: agg.maxEpss == null ? null : Number(agg.maxEpss),
      byPriority,
      top: topRows.map((x) => ({ id: x.id, cveId: x.cveId, severity: x.severity, priority: prio(x.prio), packageName: x.packageName, kev: x.kev, epss: x.epss ?? null, overdue: !!x.due && x.due < today })),
      kevItems,
      exploitAlerts: soc ? soc.exploit : null,
    };
    vulns = { ...v, tone: statusTone.vulns(v) };
  }

  /* ---------- incidenty ---------- */
  let incidentsOut: AssetStatusDto["incidents"] = null;
  if (canIncidents) {
    const rows = await db
      .select({ id: incidents.id, code: incidents.code, title: incidents.title, status: incidents.status, kind: incidents.kind, detectedAt: incidents.detectedAt })
      .from(incidents)
      .innerJoin(incidentAssets, eq(incidentAssets.incidentId, incidents.id))
      .where(and(eq(incidentAssets.targetId, a.id), inScope(c, incidents.companyId)))
      .orderBy(desc(incidents.detectedAt))
      .limit(200);
    const open = rows.filter((r) => r.status !== "resolved" && r.status !== "closed").length;
    const last12m = rows.filter((r) => now.getTime() - r.detectedAt.getTime() < 365 * DAY).length;
    if (rows.length)
      incidentsOut = {
        open,
        last12m,
        items: rows.slice(0, 5).map((r) => ({ ...r, detectedAt: r.detectedAt.toISOString() })),
        tone: statusTone.incidents(open, last12m),
      };
  }

  /* ---------- rizika ---------- */
  let risksOut: AssetStatusDto["risks"] = null;
  if (canRisks) {
    const rows = await riskListRows(
      db,
      and(inScope(c, risks.companyId), ne(risks.status, "closed"), exists(db.select({ x: sql`1` }).from(riskAssets).where(and(eq(riskAssets.riskId, risks.id), eq(riskAssets.assetId, a.id))))),
    );
    const pol = await riskPolicies(db, await getSettings(db));
    const items = rows.flatMap((x) => {
      const p = pol.get(x.r.companyId);
      return p ? [riskListItem(p, x)] : [];
    });
    const rank = { critical: 0, high: 1, medium: 2, low: 3 } as const;
    items.sort((x, y) => (x.level ? rank[x.level] : 9) - (y.level ? rank[y.level] : 9));
    const r = {
      count: items.length,
      worst: worstLevel(items.map((i) => i.level)),
      worstResidual: worstLevel(items.map((i) => i.residualLevel)),
      overAppetite: items.filter((i) => i.acceptable === false).length,
      items: items.slice(0, 5).map((i) => ({ id: i.id, code: i.code, name: i.name, level: i.level, residualLevel: i.residualLevel, acceptable: i.acceptable, tier: i.tier ?? null })),
    };
    risksOut = { ...r, tone: statusTone.risks(r) };
  }

  /* ---------- dokumentace a správa ---------- */
  let docs: { count: number; overdueReview: number; draft: number } | null = null;
  if (canDocs) {
    const rows = await db
      .select({ id: policies.id, status: policies.status, lastReviewedAt: policies.lastReviewedAt, reviewMonths: policies.reviewMonths, approvedAt: sql<Date | null>`max(${policyVersions.approvedAt})` })
      .from(policies)
      .innerJoin(policyAssets, eq(policyAssets.policyId, policies.id))
      .leftJoin(policyVersions, and(eq(policyVersions.policyId, policies.id), eq(policyVersions.status, "approved")))
      .where(and(eq(policyAssets.targetId, a.id), await policyInScope(db, c), ne(policies.status, "retired"))) // i dokumenty platné ve společnosti (ADR-283)
      .groupBy(policies.id);
    docs = {
      count: rows.length,
      draft: rows.filter((p) => p.status === "draft").length,
      overdueReview: rows.filter((p) => {
        const approvedAt = p.approvedAt ? new Date(p.approvedAt).toISOString().slice(0, 10) : null;
        const due = nextReview(p.lastReviewedAt, approvedAt, p.reviewMonths);
        return !!due && due < today;
      }).length,
    };
  }
  let taskStats: { open: number; overdue: number } | null = null;
  if (canTasks) {
    const rows = await db
      .select({ dueDate: tasks.dueDate })
      .from(tasks)
      .where(and(eq(tasks.sourceKind, "asset"), eq(tasks.sourceId, a.id), inArray(tasks.status, ["open", "in_progress"])));
    taskStats = { open: rows.length, overdue: rows.filter((r) => r.dueDate && r.dueDate < today).length };
  }
  const { gaps, completeness } = assetRecordGaps({
    assetType: a.assetType,
    assetClass: a.assetClass,
    description: a.description,
    location: a.location,
    ownerUserId: a.ownerUserId,
    ownerName: a.ownerName,
    ownerUnitId: a.ownerUnitId,
    technicalOwnerUserId: a.technicalOwnerUserId,
    confidentiality: a.confidentiality,
    integrity: a.integrity,
    availability: a.availability,
    zoneId: a.zoneId,
    scopeState: a.scopeState,
    riskCount: risksOut ? risksOut.count : null,
    docCount: docs ? docs.count : null,
  });
  const governance = { gaps, completeness, docs, tasks: taskStats, tone: statusTone.governance(completeness, (docs?.overdueReview ?? 0) + (taskStats?.overdue ?? 0)) };

  return { assetId: a.id, agent, hardening, vulns, findings, incidents: incidentsOut, risks: risksOut, governance };
}

/**
 * Alerty SOC na aktivu za 90 dní: počet pokusů o zneužití zranitelností a alerty k jednotlivým CVE z KEV
 * (CVE ve vazbě alertu na zranitelnosti nebo v popisu / názvu alertu).
 */
async function socAlertsFor(db: Db, c: Context<AppEnv>, assetId: string, cves: string[], now: Date) {
  const since = new Date(now.getTime() - 90 * DAY);
  const base = and(eq(alertSuggestions.assetId, assetId), inScope(c, alertSuggestions.companyId), gte(alertSuggestions.lastSeen, since));
  const [[ex], rows] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(alertSuggestions).where(and(base, sql`(${alertSuggestions.exposure}->>'exploit')::boolean is true`)),
    cves.length
      ? db
          .select({
            id: alertSuggestions.id,
            title: alertSuggestions.title,
            description: alertSuggestions.description,
            ruleLevel: alertSuggestions.ruleLevel,
            count: alertSuggestions.count,
            lastSeen: alertSuggestions.lastSeen,
            status: alertSuggestions.status,
            mitreIds: alertSuggestions.mitreIds,
            exposure: alertSuggestions.exposure,
          })
          .from(alertSuggestions)
          .where(
            and(
              base,
              or(
                sql`coalesce(${alertSuggestions.exposure}->'cves', '[]'::jsonb) ?| ${sql`array[${sql.join(cves.map((x) => sql`${x.toUpperCase()}`), sql`, `)}]::text[]`}`,
                ...cves.map((x) => sql`(${alertSuggestions.description} ilike ${`%${x}%`} or ${alertSuggestions.title} ilike ${`%${x}%`})`),
              ),
            ),
          )
          .orderBy(desc(alertSuggestions.lastSeen))
          .limit(100)
      : Promise.resolve([]),
  ]);
  const byCve = new Map<string, AssetStatusAlertDto[]>();
  for (const r of rows) {
    const hay = `${r.title ?? ""} ${r.description}`.toUpperCase();
    const linked = new Set((r.exposure?.cves ?? []).map((x) => x.toUpperCase()));
    for (const cve of cves.map((x) => x.toUpperCase())) {
      if (!linked.has(cve) && !hay.includes(cve)) continue;
      const list = byCve.get(cve) ?? [];
      if (list.length < 5)
        list.push({ id: r.id, title: r.title ?? r.description, ruleLevel: r.ruleLevel, count: r.count, lastSeen: r.lastSeen.toISOString(), status: r.status, mitreIds: r.mitreIds, exploit: !!r.exposure?.exploit });
      byCve.set(cve, list);
    }
  }
  return { exploit: ex?.n ?? 0, byCve };
}
