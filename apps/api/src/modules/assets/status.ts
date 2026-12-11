import {
  AGENT_ONLINE_MS,
  assetRecordGaps,
  evaluateHardening,
  HARDENING_CHECKS,
  nextReview,
  statusTone,
  VULN_PRIORITIES,
  vulnPriority,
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
import type { Db } from "../../db/client";
import {
  agents,
  alertSuggestions,
  assets,
  assetSources,
  assetVulnerabilities,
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
import { getVulnSla, vulnDueSql } from "../vulnerabilities/intel";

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
  const [invs, contixAgents, sources, vulnRows] = await Promise.all([
    db.select({ id: hostInventories.id, collectedAt: hostInventories.collectedAt, data: hostInventories.data }).from(hostInventories).where(eq(hostInventories.assetId, a.id)).orderBy(desc(hostInventories.collectedAt)),
    db
      .select({ version: agents.version, lastSeenAt: agents.lastSeenAt, status: agents.status })
      .from(agents)
      .innerJoin(hostInventories, eq(hostInventories.id, agents.inventoryId))
      .where(and(eq(hostInventories.assetId, a.id), isNull(agents.retiredAt)))
      .orderBy(desc(agents.lastSeenAt)),
    db.select({ sourceType: assetSources.sourceType, sourceRef: assetSources.sourceRef, lastSyncedAt: assetSources.lastSyncedAt }).from(assetSources).where(eq(assetSources.assetId, a.id)),
    db
      .select({
        id: assetVulnerabilities.id,
        cveId: assetVulnerabilities.cveId,
        severity: assetVulnerabilities.severity,
        packageName: assetVulnerabilities.packageName,
        packageVersion: assetVulnerabilities.packageVersion,
        endpoint: assetVulnerabilities.endpoint,
        exposed: assetVulnerabilities.exposed,
        due: sql<string | null>`${vulnDueSql(sla)}::text`,
        i: vulnIntel,
      })
      .from(assetVulnerabilities)
      .innerJoin(assets, eq(assets.id, assetVulnerabilities.assetId))
      .leftJoin(vulnIntel, eq(vulnIntel.cveId, assetVulnerabilities.cveId))
      .where(and(eq(assetVulnerabilities.assetId, a.id), eq(assetVulnerabilities.status, "open")))
      .limit(5000),
  ]);

  /* ---------- agent ---------- */
  const ca = contixAgents[0];
  const wazuhAttr = (a.attributes as { wazuh?: { agentId?: string; status?: string; version?: string; lastKeepAlive?: string } } | null)?.wazuh;
  const wazuhSrc = sources.find((s) => s.sourceType === "wazuh");
  const contix = ca ? { version: ca.version, lastSeenAt: iso(ca.lastSeenAt), online: !!ca.lastSeenAt && now.getTime() - ca.lastSeenAt.getTime() < AGENT_ONLINE_MS, approved: ca.status === "approved" } : null;
  const wazuh = wazuhSrc || wazuhAttr?.agentId ? { agentId: wazuhAttr?.agentId ?? wazuhSrc!.sourceRef, status: wazuhAttr?.status ?? null, version: wazuhAttr?.version ?? null, lastKeepAlive: wazuhAttr?.lastKeepAlive ?? null } : null;
  // ruční zadání a import nejsou zdrojem průběžných dat
  const otherSources = sources.filter((s) => !["wazuh", "manual", "import"].includes(s.sourceType)).map((s) => ({ sourceType: s.sourceType, lastSyncedAt: iso(s.lastSyncedAt) }));
  const agent =
    contix || wazuh || invs.length || otherSources.length
      ? { contix, wazuh, sources: otherSources, inventoryAt: iso(invs[0]?.collectedAt), tone: statusTone.agent({ contixOnline: contix ? contix.online : null, wazuhStatus: wazuh?.status ?? null }) }
      : null;

  /* ---------- hardening ---------- */
  const titles = new Map(HARDENING_CHECKS.map((ch) => [ch.id, ch.title[locale]]));
  const hardening = invs
    .map((h) => {
      const s = evaluateHardening(h.data as unknown as HostInventory);
      if (s.score == null) return null;
      const failed = s.results
        .filter((r) => r.status === "fail")
        .sort((x, y) => SEV_RANK[x.sev] - SEV_RANK[y.sev])
        .slice(0, 5)
        .map((r) => ({ id: r.id, title: titles.get(r.id) ?? r.id, sev: r.sev }));
      return { hostId: h.id, score: s.score, pass: s.pass, fail: s.fail, failed, tone: statusTone.hardening(s.score) };
    })
    .filter((x) => x !== null);

  /* ---------- zranitelnosti ---------- */
  const enriched = vulnRows.map((v) => {
    const p = vulnPriority({ severity: v.severity, kev: !!v.i?.kev, kevRansomware: !!v.i?.kevRansomware, epss: v.i?.epss ?? null, assetCriticality: a.criticality, exposed: a.internetFacing || v.exposed });
    return { ...v, priority: p.priority, overdue: !!v.due && v.due < today };
  });
  let vulns: AssetStatusDto["vulns"] = null;
  if (enriched.length || a.vulnCritical + a.vulnHigh + a.vulnMedium + a.vulnLow > 0) {
    const byPriority = Object.fromEntries(VULN_PRIORITIES.map((p) => [p, 0])) as Record<VulnPriority, number>;
    for (const v of enriched) byPriority[v.priority]++;
    const prioRank = (p: VulnPriority) => VULN_PRIORITIES.indexOf(p);
    const sorted = [...enriched].sort((x, y) => Number(!!y.i?.kev) - Number(!!x.i?.kev) || prioRank(x.priority) - prioRank(y.priority) || (y.i?.epss ?? 0) - (x.i?.epss ?? 0));
    // KEV: jedna položka na CVE (víc balíčků se stejnou CVE = víc míst výskytu, ukáže se první)
    const kevSeen = new Set<string>();
    const kevRows = sorted.filter((v) => v.i?.kev && !kevSeen.has(v.cveId) && kevSeen.add(v.cveId)).slice(0, 20);
    const soc = canSoc ? await socAlertsFor(db, c, a.id, kevRows.map((v) => v.cveId), now) : null;
    const kevItems: AssetStatusKevDto[] = kevRows.map((v) => ({
      cveId: v.cveId,
      packageName: v.packageName,
      packageVersion: v.packageVersion,
      endpoint: v.endpoint || null,
      severity: v.severity,
      epss: v.i?.epss ?? null,
      due: v.due,
      overdue: v.overdue,
      name: v.i?.kevName ?? null,
      vendor: v.i?.kevVendor ?? null,
      product: v.i?.kevProduct ?? null,
      description: v.i?.kevDescription ?? null,
      action: v.i?.kevAction ?? null,
      cwes: v.i?.kevCwes ?? [],
      ransomware: !!v.i?.kevRansomware,
      dateAdded: v.i?.kevDateAdded ?? null,
      kevDueDate: v.i?.kevDueDate ?? null,
      alerts: soc ? (soc.byCve.get(v.cveId.toUpperCase()) ?? []) : null,
    }));
    const count = (s: string) => enriched.filter((v) => v.severity === s).length;
    const kev = new Set(enriched.filter((v) => v.i?.kev).map((v) => v.cveId)).size;
    const v = {
      open: enriched.length,
      critical: count("critical"),
      high: count("high"),
      medium: count("medium"),
      low: count("low"),
      kev,
      ransomware: new Set(enriched.filter((x) => x.i?.kevRansomware).map((x) => x.cveId)).size,
      overdue: enriched.filter((x) => x.overdue).length,
      maxEpss: enriched.reduce<number | null>((m, x) => (x.i?.epss != null && (m == null || x.i.epss > m) ? x.i.epss : m), null),
      byPriority,
      top: sorted.slice(0, 5).map((x) => ({ id: x.id, cveId: x.cveId, severity: x.severity, priority: x.priority, packageName: x.packageName, kev: !!x.i?.kev, epss: x.i?.epss ?? null, overdue: x.overdue })),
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
      .where(and(eq(policyAssets.targetId, a.id), inScope(c, policies.companyId), ne(policies.status, "retired")))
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

  return { assetId: a.id, agent, hardening, vulns, incidents: incidentsOut, risks: risksOut, governance };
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
