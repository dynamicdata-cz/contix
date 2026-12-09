import {
  CAPABILITY_KEYS,
  CapabilityDeclarationInput,
  RISK_SCENARIO_LABELS,
  SCENARIO_TEMPLATES,
  ScenarioAcceptInput,
  ThreatAssessmentInput,
  threatCellState,
  threatCoverageSummary,
  triggerDue,
  ATTACK_TECHNIQUES,
  DetectionDeclarationInput,
  detectionState,
  detectionSummary,
  scenarioTechniques,
  techniqueMatches,
  type DetectionDto,
  type RiskDataReport,
  type ThreatCoverageCell,
  type ThreatCoverageDto,
  ScenarioDecisionInput,
  capabilityRequirementIds,
  coverageStatus,
  evaluateScenario,
  scenarioFingerprint,
  scenarioTriggered,
  templateApplies,
  templateByKey,
  type CapabilityDto,
  type CapabilityKey,
  type CapabilityMetric,
  type CapabilityStatus,
  type ScenarioEvaluation,
  type ScenarioProposalDto,
  type ScenarioStatus,
  type SignalHit,
  type SignalKey,
  riskScore,
  SIGNAL_META,
  buildModelTree,
  flattenModel,
  modelCounts,
  modelAreaKey,
  MODEL_ROOT_KEY,
  RISK_MODEL_LABELS,
  RiskModelApplyInput,
  CapabilitySimInput,
  TEMPLATE_AREA,
  MODEL_AREAS,
  levelRank,
  worstLevel,
  type CapabilitySimRow,
  type CapabilitySimDto,
  type ModelArea,
  type RiskLevel,
  type ModelExisting,
  type ModelProposal,
  type RiskModelApplyResult,
  type RiskModelDto,
  MS_CATALOG,
  MS_MODEL_LABELS,
  MS_MODEL_SYSTEMS,
  MsModelApplyInput,
  buildMsModelTree,
  type ModelNode as MsNode,
  msRootKey,
  type MsModelDto,
  type MsModelSystem,
  SavedSimInput,
  type SavedSimDto,
} from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { and, eq, gte, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { currentUser, requireModule, requirePerm } from "../../auth/middleware";
import { assertScope, hasPermIn, inScope, settingsFor, targetCompany } from "../../auth/scope";
import { audit, type AppEnv } from "../../auth/service";
import type { Db } from "../../db/client";
import {
  alertSuggestions,
  assetDependencies,
  assetLinks,
  assetSources,
  assetVulnerabilities,
  assets,
  biaAssessments,
  capabilityDeclarations,
  companies,
  controlMonitors,
  controlRequirements,
  detectionDeclarations,
  socHunts,
  controls,
  identityAccounts,
  identityFindings,
  netObservations,
  netSegments,
  planProcesses,
  planTests,
  processAssets,
  riskAssets,
  riskCatalog,
  riskCatalogLinks,
  appSettings,
  riskReviews,
  riskScenarioProposals,
  risks,
  scaResults,
  supplierAssets,
  supplierProcesses,
  supplierReports,
  suppliers,
  threatAssessments,
  users,
  vulnIntel,
} from "../../db/schema";
import type { Dispatch } from "../import/routes";
import { zoneMap } from "../zones/service";
import { quantOf } from "./quant";
import { buildModelReview, lastModelReview } from "./modelReview";
import { AiUnavailable } from "../sectests/ai";
import { tFor } from "../i18n/service";
import type { Config } from "../../config";
import type { FetchLike } from "../discovery/connectors/wazuh";
import { monitoringOf } from "../identity/computers";
import { getVulnSla, vulnOverdueSql } from "../vulnerabilities/intel";
import { threatLandscape } from "./landscape";
import { riskBaselineSql, riskTriggers } from "./triggers";

/* ============================================================
 * Rizikové scénáře z dat (v1.17, ADR-114): profil schopností `measureCompany`, návrhy `generateProposals`.
 * Vše jen čte data CONTIXu; riziko vznikne jen na pokyn člověka (přes POST /api/risks – stejné validace a audit).
 * ============================================================ */

type Ctx = Context<AppEnv>;
const ENDPOINT_TYPES = new Set(["server", "workstation", "laptop", "virtual_machine"]);
const AGENT_FRESH_DAYS = 7;
const MAX_ITEMS = 8;
const COMPONENT_TYPES = new Set(["application", "container", "saas_service", "database"]);
/** Infrastruktura, ze které se mají sbírat logy (v1.171). */
const LOG_SOURCE_TYPES = new Set(["server", "virtual_machine", "network_device", "security_device"]);
/** Aktiva, u kterých se posuzuje síťová segmentace (v1.177, ADR-264). */
const SEGMENT_TYPES = new Set(["server", "virtual_machine", "database", "workstation", "laptop", "network_device", "iot_ot"]);
/** Nevhodné umístění: OT mimo zónu OT, pracovní stanice v serverové / správcovské zóně, servery v uživatelské / hostovské. */
export function zoneMisplaced(assetType: string, kind: string) {
  if (assetType === "iot_ot") return kind !== "ot";
  if (assetType === "workstation" || assetType === "laptop") return kind === "server" || kind === "management" || kind === "ot";
  if (assetType === "server" || assetType === "virtual_machine" || assetType === "database") return kind === "user" || kind === "guest";
  return false;
}
const REDUNDANCY_TYPES = new Set(["server", "virtual_machine", "network_device", "security_device", "storage", "application", "database"]);
const day = 86_400_000;

type AssetRow = {
  id: string;
  name: string;
  assetType: string;
  assetClass: string;
  criticality: "low" | "medium" | "high" | "critical";
  c: number | null;
  i: number | null;
  a: number | null;
  internetFacing: boolean;
  supportStatus: string;
  attributes: Record<string, unknown>;
  lastSeenAt: Date | null;
  redundant: boolean;
};

interface Measurement {
  capabilities: Map<CapabilityKey, { status: CapabilityStatus; coverage: number | null; metrics: CapabilityMetric[]; links: { label: string; path: string }[] }>;
  assets: Map<string, AssetRow>;
  /** Signály za aktivum (asset-level) – počty a doklady. */
  assetSignals: Map<string, Partial<Record<SignalKey, number>>>;
  companySignals: Partial<Record<SignalKey, SignalHit>>;
  edrMeasured: boolean;
  /** Primární aktivum → podpůrná aktiva (vazby + jeden krok technických závislostí). */
  supporting: Map<string, string[]>;
  /** Aktivum → procesy, kritické procesy bez úspěšně otestované obnovy. */
  untestedProcessesFor: (assetIds: string[]) => { total: number; untested: { label: string; path: string }[] };
  suppliersWithoutAssurance: (assetIds: string[]) => { label: string; path: string }[];
}

/** Profil schopností a signály společnosti – jen čtení. */
export async function measureCompany(db: Db, companyId: string, now = new Date()): Promise<Measurement> {
  const aRows = (await db
    .select({
      id: assets.id,
      name: assets.name,
      assetType: assets.assetType,
      assetClass: assets.assetClass,
      criticality: assets.criticality,
      c: assets.confidentiality,
      i: assets.integrity,
      a: assets.availability,
      internetFacing: assets.internetFacing,
      supportStatus: assets.supportStatus,
      attributes: assets.attributes,
      lastSeenAt: assets.lastSeenAt,
      redundant: assets.redundant,
    })
    .from(assets)
    .where(and(eq(assets.companyId, companyId), inArray(assets.lifecycleStatus, ["active", "maintenance"])))) as AssetRow[];
  const byId = new Map(aRows.map((a) => [a.id, a]));
  const ids = aRows.map((a) => a.id);
  const none = ["00000000-0000-0000-0000-000000000000"];
  const idList = ids.length ? ids : none;
  const caps: Measurement["capabilities"] = new Map();
  const assetSignals = new Map<string, Partial<Record<SignalKey, number>>>();
  const bump = (assetId: string, k: SignalKey, n = 1) => {
    const m = assetSignals.get(assetId) ?? {};
    m[k] = (m[k] ?? 0) + n;
    assetSignals.set(assetId, m);
  };

  // --- EDR / agent (Wazuh) ---
  const wazuh = await db.select({ assetId: assetSources.assetId }).from(assetSources).where(and(eq(assetSources.sourceType, "wazuh"), inArray(assetSources.assetId, idList)));
  const withAgentSource = new Set(wazuh.map((w) => w.assetId));
  const endpoints = aRows.filter((a) => ENDPOINT_TYPES.has(a.assetType));
  const edrMeasured = withAgentSource.size > 0;
  if (edrMeasured) {
    const fresh = (a: AssetRow) => {
      const w = (a.attributes?.wazuh ?? {}) as { status?: string };
      return withAgentSource.has(a.id) && w.status === "active" && !!a.lastSeenAt && now.getTime() - a.lastSeenAt.getTime() < AGENT_FRESH_DAYS * day;
    };
    const covered = endpoints.filter(fresh);
    for (const a of endpoints) if (!fresh(a)) bump(a.id, "no_edr");
    const cov = endpoints.length ? covered.length / endpoints.length : null;
    caps.set("edr", { status: coverageStatus(cov), coverage: cov, metrics: [{ key: "endpoints_covered", value: covered.length, total: endpoints.length }], links: [{ label: "rsc.link.assets", path: "/assets" }] });
  } else caps.set("edr", { status: "unknown", coverage: null, metrics: [{ key: "endpoints", value: endpoints.length }], links: [{ label: "rsc.link.connectors", path: "/admin/connectors" }] });

  // --- zranitelnosti ---
  const sla = await getVulnSla(db);
  const vRows = ids.length
    ? await db
        .select({
          assetId: assetVulnerabilities.assetId,
          kev: sql<number>`count(*) filter (where coalesce(${vulnIntel.kev}, false))::int`,
          crit: sql<number>`count(*) filter (where ${assetVulnerabilities.severity} in ('critical', 'high'))::int`,
          overdue: sql<number>`count(*) filter (where ${vulnOverdueSql(sla)})::int`,
        })
        .from(assetVulnerabilities)
        .innerJoin(assets, eq(assets.id, assetVulnerabilities.assetId))
        .leftJoin(vulnIntel, eq(vulnIntel.cveId, assetVulnerabilities.cveId))
        .where(and(inArray(assetVulnerabilities.assetId, ids), eq(assetVulnerabilities.status, "open")))
        .groupBy(assetVulnerabilities.assetId)
    : [];
  const [anyVuln] = ids.length ? await db.select({ n: sql<number>`count(*)::int` }).from(assetVulnerabilities).where(inArray(assetVulnerabilities.assetId, ids)) : [{ n: 0 }];
  const vulnMeasured = (anyVuln?.n ?? 0) > 0 || edrMeasured;
  let kevExposed = 0;
  let overdueAssets = 0;
  for (const v of vRows) {
    const a = byId.get(v.assetId);
    if (!a) continue;
    if (a.internetFacing && v.kev > 0) (bump(a.id, "kev_exposed", v.kev), kevExposed++);
    else if (a.internetFacing && v.crit > 0) bump(a.id, "critical_exposed", v.crit);
    if (v.overdue > 0) (bump(a.id, "vuln_overdue", v.overdue), overdueAssets++);
  }
  for (const a of aRows) {
    if (a.supportStatus === "eol") bump(a.id, "eol_os");
    if (a.internetFacing) bump(a.id, "internet_exposed");
  }
  // v1.21 (ADR-118): komponenty, OT / IoT, redundance důležitých podpůrných aktiv
  const vByAsset = new Map(vRows.map((v) => [v.assetId, v]));
  for (const a of aRows) {
    const v = vByAsset.get(a.id);
    if (COMPONENT_TYPES.has(a.assetType) && v && v.crit > 0) bump(a.id, "component_vuln", v.crit);
    if (a.assetType === "iot_ot" && ((v && (v.kev > 0 || v.crit > 0)) || a.supportStatus === "eol" || a.internetFacing)) bump(a.id, "ot_vulnerable");
    if (REDUNDANCY_TYPES.has(a.assetType) && a.assetClass !== "primary" && !a.redundant && ((a.a ?? 0) >= 3 || a.criticality === "high" || a.criticality === "critical")) bump(a.id, "no_redundancy");
  }
  const eol = aRows.filter((a) => a.supportStatus === "eol").length;
  if (vulnMeasured) {
    const scanned = Math.max(endpoints.length, vRows.length, 1);
    const cov = 1 - Math.min(1, (overdueAssets + eol) / scanned);
    const status: CapabilityStatus = kevExposed > 0 ? "weak" : coverageStatus(cov);
    caps.set("vuln_mgmt", {
      status,
      coverage: cov,
      metrics: [
        { key: "kev_exposed_assets", value: kevExposed },
        { key: "overdue_assets", value: overdueAssets },
        { key: "eol_assets", value: eol },
      ],
      links: [{ label: "rsc.link.vulns", path: "/vulnerabilities" }],
    });
  } else caps.set("vuln_mgmt", { status: "unknown", coverage: null, metrics: [], links: [{ label: "rsc.link.vulns", path: "/vulnerabilities" }] });

  // --- hardening (Wazuh SCA) ---
  const sca = await db.select({ assetId: scaResults.assetId, score: sql<number>`min(${scaResults.score})::int` }).from(scaResults).where(eq(scaResults.companyId, companyId)).groupBy(scaResults.assetId);
  const scored = sca.filter((x) => x.score != null);
  for (const x of scored) if (x.assetId && x.score < 60) bump(x.assetId, "sca_low");
  if (scored.length) {
    const avg = scored.reduce((s, x) => s + x.score, 0) / scored.length;
    caps.set("hardening", { status: avg >= 80 ? "strong" : avg >= 60 ? "partial" : "weak", coverage: avg / 100, metrics: [{ key: "sca_avg", value: Math.round(avg) }, { key: "sca_low_assets", value: scored.filter((x) => x.score < 60).length, total: scored.length }], links: [{ label: "rsc.link.sca", path: "/sca" }] });
  } else caps.set("hardening", { status: "unknown", coverage: null, metrics: [], links: [{ label: "rsc.link.sca", path: "/sca" }] });

  // --- identity: MFA a privilegované účty ---
  const companySignals: Partial<Record<SignalKey, SignalHit>> = {};
  const acc = await db
    .select({ id: identityAccounts.id, login: identityAccounts.login, mfa: identityAccounts.mfa, privileged: identityAccounts.privileged })
    .from(identityAccounts)
    .where(and(eq(identityAccounts.companyId, companyId), isNull(identityAccounts.removedAt), eq(identityAccounts.enabled, true), eq(identityAccounts.kind, "user")));
  const withMfaInfo = acc.filter((a) => a.mfa != null);
  if (withMfaInfo.length) {
    const noMfa = withMfaInfo.filter((a) => a.mfa === false);
    const cov = 1 - noMfa.length / withMfaInfo.length;
    caps.set("mfa", { status: coverageStatus(cov), coverage: cov, metrics: [{ key: "users_mfa", value: withMfaInfo.length - noMfa.length, total: withMfaInfo.length }], links: [{ label: "rsc.link.identity", path: "/identity" }] });
    if (cov < 0.95) companySignals.mfa_gap = { key: "mfa_gap", count: noMfa.length, items: [{ label: "rsc.item.identity", path: "/identity" }] };
  } else caps.set("mfa", { status: "unknown", coverage: null, metrics: [], links: [{ label: "rsc.link.identity", path: "/identity" }] });
  if (acc.length) {
    const priv = acc.filter((a) => a.privileged);
    const privNoMfa = priv.filter((a) => a.mfa === false);
    const findings = await db
      .select({ rule: identityFindings.rule, n: sql<number>`count(*)::int` })
      .from(identityFindings)
      .where(and(eq(identityFindings.companyId, companyId), eq(identityFindings.status, "open")))
      .groupBy(identityFindings.rule);
    const f = (rules: string[]) => findings.filter((x) => rules.includes(x.rule)).reduce((s, x) => s + x.n, 0);
    const hygiene = f(["privileged_pwd_old", "privileged_group_size", "stale", "leaver"]);
    const kerb = f(["kerberoastable", "unconstrained_delegation", "preauth_disabled", "pwd_not_required"]);
    if (privNoMfa.length) companySignals.priv_no_mfa = { key: "priv_no_mfa", count: privNoMfa.length, items: [{ label: "rsc.item.identity", path: "/identity" }] };
    if (hygiene) companySignals.priv_hygiene = { key: "priv_hygiene", count: hygiene, items: [{ label: "rsc.item.identity", path: "/identity" }] };
    if (kerb) companySignals.kerberos_weak = { key: "kerberos_weak", count: kerb, items: [{ label: "rsc.item.identity", path: "/identity" }] };
    const issues = privNoMfa.length + hygiene + kerb;
    caps.set("privileged_access", {
      status: issues === 0 ? "strong" : privNoMfa.length > 0 || issues > 5 ? "weak" : "partial",
      coverage: priv.length ? 1 - privNoMfa.length / priv.length : null,
      metrics: [
        { key: "privileged", value: priv.length },
        { key: "privileged_no_mfa", value: privNoMfa.length },
        { key: "identity_findings", value: hygiene + kerb },
      ],
      links: [{ label: "rsc.link.identity", path: "/identity" }],
    });
  } else caps.set("privileged_access", { status: "unknown", coverage: null, metrics: [], links: [{ label: "rsc.link.identity", path: "/identity" }] });

  // --- segmentace (síťové segmenty, neevidovaná zařízení) ---
  const [seg] = await db.select({ n: sql<number>`count(*)::int` }).from(netSegments).where(and(eq(netSegments.companyId, companyId), eq(netSegments.enabled, true)));
  const [unk] = await db.select({ n: sql<number>`count(*)::int` }).from(netObservations).where(and(eq(netObservations.companyId, companyId), eq(netObservations.status, "unknown"), isNull(netObservations.decidedAt)));
  if (unk!.n) companySignals.unmanaged_devices = { key: "unmanaged_devices", count: unk!.n, items: [{ label: "rsc.item.discovery", path: "/discovery" }] };
  // Microsoft Secure Score pod prahem – nesplněný monitor opatření (v1.21, ADR-118)
  const ss = await db
    .select({ controlId: controlMonitors.controlId, name: controlMonitors.name })
    .from(controlMonitors)
    .where(and(eq(controlMonitors.companyId, companyId), eq(controlMonitors.kind, "m365_secure_score"), eq(controlMonitors.enabled, true), eq(controlMonitors.lastResult, "fail")));
  if (ss.length) companySignals.secure_score_low = { key: "secure_score_low", count: ss.length, items: ss.map((x) => ({ label: x.name || "Secure Score", path: `/controls/${x.controlId}` })) };
  // segmentace z bezpečnostních zón (v1.177, ADR-264): zařazení aktiv, oddělení druhů a nevhodné umístění
  const zm = await zoneMap(db, companyId);
  const zoneKind = new Map(zm.zones.map((z) => [z.id, z.kind]));
  const netAssets = zm.assets.filter((a) => SEGMENT_TYPES.has(a.assetType));
  const zoned = netAssets.filter((a) => a.zoneId);
  if (zm.zones.length && zoned.length) {
    const misplaced = zoned.filter((a) => zoneMisplaced(a.assetType, zoneKind.get(a.zoneId!) ?? "custom"));
    for (const a of misplaced) if (byId.has(a.id)) bump(a.id, "zone_misplaced");
    const used = new Set(zoned.map((a) => a.zoneId));
    const flat = used.size < 2;
    const total = zoned.length + zm.unassigned;
    const cov = total ? zoned.length / total : null;
    caps.set("segmentation", {
      status: misplaced.length || unk!.n > 0 || flat ? "weak" : coverageStatus(cov),
      coverage: cov,
      metrics: [
        { key: "zones_assigned", value: zoned.length, total },
        { key: "zones_used", value: used.size },
        { key: "zone_misplaced", value: misplaced.length },
        { key: "unmanaged_devices", value: unk!.n },
      ],
      links: [{ label: "rsc.link.zones", path: "/assets/zones" }],
    });
  } else
    caps.set("segmentation", {
      status: seg!.n === 0 ? "unknown" : unk!.n > 0 ? "weak" : seg!.n >= 2 ? "partial" : "unknown",
      coverage: null,
      metrics: [
        { key: "segments", value: seg!.n },
        { key: "unmanaged_devices", value: unk!.n },
      ],
      links: [{ label: "rsc.link.discovery", path: "/discovery" }],
    });

  // --- firewall a filtrování provozu (bezpečnostní zóny a řízené přechody, v1.171, ADR-258) ---
  if (zm.zones.length && zm.assets.some((a) => a.zoneId)) {
    // rizikové vazby přes hranici zón (nižší důvěra → vyšší, do OT / správy) a vystavení do internetu mimo DMZ
    const risky = zm.flows.filter((f) => f.level === "high");
    const uncontrolled = risky.filter((f) => !f.control);
    for (const f of uncontrolled) if (byId.has(f.toId)) bump(f.toId, "uncontrolled_flow");
    const exposed = zm.assets.filter((a) => a.internetFacing && byId.has(a.id) && (!a.zoneId || zoneKind.get(a.zoneId) !== "dmz"));
    for (const a of exposed) bump(a.id, "exposed_outside_dmz");
    const cov = risky.length ? (risky.length - uncontrolled.length) / risky.length : null;
    // bez rizikových vazeb i bez vystavení nelze filtrování z dat posoudit – rozhodne deklarace
    const status: CapabilityStatus = cov == null ? (exposed.length ? "partial" : "unknown") : exposed.length && cov >= 0.95 ? "partial" : coverageStatus(cov);
    caps.set("network_filtering", {
      status,
      coverage: cov,
      metrics: [
        { key: "flows_controlled", value: risky.length - uncontrolled.length, total: risky.length },
        { key: "exposed_outside_dmz", value: exposed.length },
        { key: "zones", value: zm.zones.length },
      ],
      links: [{ label: "rsc.link.zones", path: "/assets/zones" }],
    });
  } else caps.set("network_filtering", { status: "unknown", coverage: null, metrics: [{ key: "zones", value: zm.zones.length }], links: [{ label: "rsc.link.zones", path: "/assets/zones" }] });

  // --- detekce: sběr logů z infrastruktury a pokrytí technik ATT&CK (SIEM, v1.171, ADR-258) ---
  const infra = aRows.filter((a) => LOG_SOURCE_TYPES.has(a.assetType));
  const mon = await monitoringOf(db, infra.map((a) => a.id));
  const logged = infra.filter((a) => mon.get(a.id)?.size);
  const det = await detectionFor(db, companyId, now);
  if (logged.length || det.measured) {
    for (const a of infra) if (!mon.get(a.id)?.size) bump(a.id, "unmonitored");
    const cov = infra.length ? logged.length / infra.length : null;
    const blind = det.measured && det.summary.total ? det.summary.blind / det.summary.total : null;
    let status = coverageStatus(cov);
    // většina technik scénářů bez detekce → o stupeň níž (logy se sbírají, ale nic je nevyhodnocuje)
    if (blind != null && blind >= 0.5) status = status === "strong" ? "partial" : status === "partial" ? "weak" : status;
    caps.set("detection", {
      status: cov == null && blind != null ? (blind >= 0.5 ? "weak" : blind >= 0.2 ? "partial" : "strong") : status,
      coverage: cov,
      metrics: [
        { key: "infra_logged", value: logged.length, total: infra.length },
        ...(det.measured ? [{ key: "techniques_blind", value: det.summary.blind, total: det.summary.total }] : []),
      ],
      links: [{ label: "rsc.link.detection", path: "/risks/scenarios?tab=detection" }],
    });
  } else caps.set("detection", { status: "unknown", coverage: null, metrics: [{ key: "infra", value: infra.length }], links: [{ label: "rsc.link.connectors", path: "/admin/connectors" }] });

  // --- zálohy a obnova (BIA + testy plánů) ---
  const pa = ids.length ? await db.select({ processId: processAssets.processId, assetId: processAssets.assetId }).from(processAssets).where(inArray(processAssets.assetId, ids)) : [];
  const bia = await db.select({ processId: biaAssessments.processId, rto: biaAssessments.rtoHours }).from(biaAssessments).where(and(eq(biaAssessments.companyId, companyId), sql`${biaAssessments.rtoHours} is not null`));
  const rtoBy = new Map<string, number>();
  for (const b of bia) rtoBy.set(b.processId, Math.min(rtoBy.get(b.processId) ?? Infinity, b.rto!));
  const procIds = [...rtoBy.keys()];
  const tests = procIds.length
    ? await db
        .select({ processId: planProcesses.processId, result: planTests.result, rto: planTests.achievedRtoHours })
        .from(planTests)
        .innerJoin(planProcesses, eq(planProcesses.planId, planTests.planId))
        .where(and(inArray(planProcesses.processId, procIds), gte(planTests.testedAt, new Date(now.getTime() - 365 * day).toISOString().slice(0, 10))))
    : [];
  const okProc = new Set(tests.filter((x) => x.result === "passed" && (x.rto == null || x.rto <= (rtoBy.get(x.processId) ?? Infinity))).map((x) => x.processId));
  if (procIds.length) {
    const cov = okProc.size / procIds.length;
    caps.set("backup_recovery", { status: coverageStatus(cov), coverage: cov, metrics: [{ key: "processes_restore_tested", value: okProc.size, total: procIds.length }], links: [{ label: "rsc.link.continuity", path: "/bia" }] });
  } else caps.set("backup_recovery", { status: "unknown", coverage: null, metrics: [], links: [{ label: "rsc.link.continuity", path: "/bia" }] });
  const procOfAsset = new Map<string, Set<string>>();
  for (const x of pa) procOfAsset.set(x.assetId, (procOfAsset.get(x.assetId) ?? new Set()).add(x.processId));

  // --- dodavatelé ---
  const sig = await db.select({ id: suppliers.id, name: suppliers.name }).from(suppliers).where(and(eq(suppliers.companyId, companyId), eq(suppliers.significant, true)));
  const today = now.toISOString().slice(0, 10);
  const valid = sig.length ? new Set((await db.select({ id: supplierReports.supplierId }).from(supplierReports).where(and(inArray(supplierReports.supplierId, sig.map((s) => s.id)), gte(supplierReports.validUntil, today)))).map((x) => x.id)) : new Set<string>();
  if (sig.length) {
    const cov = valid.size / sig.length;
    caps.set("supplier_assurance", { status: coverageStatus(cov), coverage: cov, metrics: [{ key: "suppliers_assured", value: valid.size, total: sig.length }], links: [{ label: "rsc.link.suppliers", path: "/suppliers" }] });
  } else caps.set("supplier_assurance", { status: "unknown", coverage: null, metrics: [], links: [{ label: "rsc.link.suppliers", path: "/suppliers" }] });
  const supA = ids.length ? await db.select({ supplierId: supplierAssets.supplierId, assetId: supplierAssets.assetId }).from(supplierAssets).where(inArray(supplierAssets.assetId, ids)) : [];
  const allProc = [...new Set(pa.map((x) => x.processId))];
  const supP = allProc.length ? await db.select({ supplierId: supplierProcesses.supplierId, processId: supplierProcesses.processId }).from(supplierProcesses).where(inArray(supplierProcesses.processId, allProc)) : [];
  const sigById = new Map(sig.map((s) => [s.id, s.name]));

  // --- primární aktivum → podpůrná (vazby + jeden krok závislostí) ---
  const links = ids.length ? await db.select({ p: assetLinks.primaryId, s: assetLinks.supportingId }).from(assetLinks).where(inArray(assetLinks.primaryId, ids)) : [];
  const deps = ids.length ? await db.select({ from: assetDependencies.fromId, to: assetDependencies.toId }).from(assetDependencies).where(inArray(assetDependencies.fromId, ids)) : [];
  const supporting = new Map<string, string[]>();
  for (const a of aRows.filter((x) => x.assetClass === "primary")) {
    const direct = links.filter((l) => l.p === a.id).map((l) => l.s);
    const more = deps.filter((d) => direct.includes(d.from)).map((d) => d.to);
    supporting.set(a.id, [...new Set([...direct, ...more])].filter((x) => x !== a.id && byId.has(x)));
  }

  return {
    capabilities: caps,
    assets: byId,
    assetSignals,
    companySignals,
    edrMeasured,
    supporting,
    untestedProcessesFor: (assetIds) => {
      const procs = new Set(assetIds.flatMap((x) => [...(procOfAsset.get(x) ?? [])]).filter((p) => rtoBy.has(p)));
      return { total: procs.size, untested: [...procs].filter((p) => !okProc.has(p)).map((p) => ({ label: "rsc.item.process", path: `/processes/${p}` })) };
    },
    suppliersWithoutAssurance: (assetIds) => {
      const procs = new Set(assetIds.flatMap((x) => [...(procOfAsset.get(x) ?? [])]));
      const sids = new Set([...supA.filter((x) => assetIds.includes(x.assetId)).map((x) => x.supplierId), ...supP.filter((x) => procs.has(x.processId)).map((x) => x.supplierId)]);
      return [...sids].filter((s) => sigById.has(s) && !valid.has(s)).map((s) => ({ label: sigById.get(s)!, path: `/suppliers/${s}` }));
    },
  };
}

/** Výsledná schopnost: změřený stav má přednost, deklarace doplní neznámé (s nižší jistotou). */
export async function capabilityDtos(db: Db, companyId: string, m: Measurement): Promise<CapabilityDto[]> {
  const decl = await db.select({ d: capabilityDeclarations, by: users.displayName }).from(capabilityDeclarations).leftJoin(users, eq(users.id, capabilityDeclarations.declaredById)).where(eq(capabilityDeclarations.companyId, companyId));
  const today = new Date().toISOString().slice(0, 10);
  const rank: Record<CapabilityStatus, number> = { unknown: 0, weak: 1, partial: 2, strong: 3 };
  return CAPABILITY_KEYS.map((key) => {
    const meas = m.capabilities.get(key)!;
    const d = decl.find((x) => x.d.key === key);
    const expired = !!d?.d.validUntil && d.d.validUntil < today;
    const declared = d && !expired ? (d.d.status as CapabilityStatus) : null;
    const status: CapabilityStatus = meas.status !== "unknown" ? meas.status : (declared ?? "unknown");
    return {
      key,
      status,
      confidence: meas.status !== "unknown" ? "measured" : declared ? "declared" : "none",
      measuredStatus: meas.status,
      coverage: meas.coverage,
      metrics: meas.metrics,
      links: meas.links,
      declaration: d ? { status: d.d.status as CapabilityStatus, product: d.d.product, note: d.d.note, url: d.d.url, validUntil: d.d.validUntil, byName: d.by, at: d.d.updatedAt.toISOString(), expired } : null,
      conflict: !!declared && meas.status !== "unknown" && rank[declared] > rank[meas.status],
      requirements: capabilityRequirementIds(key),
    };
  });
}

const hitsOf = (counts: Partial<Record<SignalKey, number>>, items: Partial<Record<SignalKey, { label: string; path: string | null }[]>>): SignalHit[] =>
  (Object.entries(counts) as [SignalKey, number][]).filter(([, n]) => n > 0).map(([key, count]) => ({ key, count, items: (items[key] ?? []).slice(0, MAX_ITEMS) }));

/** Pokrytí technik ATT&CK ze šablon detekcí – alerty za 90 dní, zapnutá hledání, deklarace (v1.22, ADR-119). Jen čtení. */
export async function detectionFor(db: Db, companyId: string, now = new Date()): Promise<DetectionDto> {
  const [alerts, everAlert, hunts, decl] = await Promise.all([
    db
      .select({ mitre: alertSuggestions.mitreIds })
      .from(alertSuggestions)
      .where(and(eq(alertSuggestions.companyId, companyId), gte(alertSuggestions.lastSeen, new Date(now.getTime() - 90 * day)), or(isNull(alertSuggestions.verdict), ne(alertSuggestions.verdict, "false_positive")))),
    db.select({ n: sql<number>`count(*)::int` }).from(alertSuggestions).where(eq(alertSuggestions.companyId, companyId)),
    db.select({ id: socHunts.id, name: socHunts.name, mitre: socHunts.mitreIds }).from(socHunts).where(and(eq(socHunts.companyId, companyId), eq(socHunts.enabled, true))),
    db
      .select({ d: detectionDeclarations, by: users.displayName })
      .from(detectionDeclarations)
      .leftJoin(users, eq(users.id, detectionDeclarations.declaredById))
      .where(eq(detectionDeclarations.companyId, companyId)),
  ]);
  const name = new Map(ATTACK_TECHNIQUES.map((t) => [t.id, t.name]));
  const declOf = new Map(decl.map((x) => [x.d.technique, x]));
  const techniques = scenarioTechniques().map((id) => {
    const a = alerts.filter((x) => x.mitre.some((m) => techniqueMatches(m, id))).length;
    const h = hunts.filter((x) => x.mitre.some((m) => techniqueMatches(m, id)));
    const d = declOf.get(id);
    return {
      id,
      name: name.get(id) ?? null,
      state: detectionState({ alerts: a, hunts: h.length, declared: !!d }),
      alerts: a,
      hunts: h.map((x) => ({ id: x.id, name: x.name })),
      declaration: d ? { source: d.d.source, note: d.d.note, byName: d.by, at: d.d.updatedAt.toISOString() } : null,
      templates: SCENARIO_TEMPLATES.filter((t) => t.attack.includes(id)).map((t) => t.key),
    };
  });
  return { measured: (everAlert[0]?.n ?? 0) > 0 || hunts.length > 0 || decl.length > 0, techniques, summary: detectionSummary(techniques.map((t) => t.state)) };
}

/** Vygeneruje / aktualizuje návrhy pro primární aktiva společnosti. Rozhodnuté návrhy se jen aktualizují (důkazy), zamítnuté se při změně dat znovu otevřou. */
/**
 * Vyhodnocení všech scénářů společnosti bez zápisu (v1.176, ADR-263). `overrides` = simulace stavu schopností:
 * silná schopnost zároveň odstraní signály, které k ní patří (např. EDR na 100 % → žádná zařízení bez EDR).
 */
export async function evaluateCompany(db: Db, companyId: string, now = new Date(), overrides: Partial<Record<CapabilityKey, CapabilityStatus>> = {}) {
  const m = await measureCompany(db, companyId, now);
  const capDtos = await capabilityDtos(db, companyId, m);
  const caps = { ...Object.fromEntries(capDtos.map((c) => [c.key, c.status])), ...overrides } as Partial<Record<CapabilityKey, CapabilityStatus>>;
  const cleared = new Set(Object.entries(overrides).filter(([, st]) => st === "strong").map(([k]) => k));
  const policy = (await settingsFor(db, null, companyId)).riskPolicy;
  const levels = policy.levels;

  // útoky v SOC za 90 dní (techniky ATT&CK) – bez zamítnutých a falešných poplachů
  const alerts = await db
    .select({ mitre: alertSuggestions.mitreIds })
    .from(alertSuggestions)
    .where(and(eq(alertSuggestions.companyId, companyId), gte(alertSuggestions.lastSeen, new Date(now.getTime() - 90 * day)), ne(alertSuggestions.status, "dismissed"), or(isNull(alertSuggestions.verdict), ne(alertSuggestions.verdict, "false_positive"))));
  const alertCount = (attack: string[]) => alerts.filter((a) => a.mitre.some((t) => attack.some((x) => t === x || t.startsWith(`${x}.`)))).length;

  // opatření společnosti mapovaná na požadavky schopností
  const reqIds = new Map<CapabilityKey, { ids: string[]; prefixes: string[] }>();
  for (const c of capDtos) reqIds.set(c.key, { ids: c.requirements.ids, prefixes: [...c.requirements.decree409.map((p) => `cz409:${p}`), ...c.requirements.decree410.map((p) => `cz410:${p}`)] });
  const ctlRows = await db
    .select({ id: controls.id, code: controls.code, name: controls.name, status: controls.status, effectiveness: controls.effectiveness, req: controlRequirements.requirementId })
    .from(controls)
    .innerJoin(controlRequirements, eq(controlRequirements.controlId, controls.id))
    .where(eq(controls.companyId, companyId));
  const controlsFor = (keys: CapabilityKey[]) => {
    const out = new Map<string, ScenarioProposalDto["controls"][number]>();
    for (const r of ctlRows)
      for (const k of keys) {
        const q = reqIds.get(k)!;
        if (q.ids.includes(r.req) || q.prefixes.some((p) => r.req === p || r.req.startsWith(`${p}/`))) out.set(r.id, { id: r.id, code: r.code, name: r.name, status: r.status, effectiveness: r.effectiveness });
      }
    return [...out.values()];
  };

  const det = await detectionFor(db, companyId, now);
  const land = await threatLandscape(db, companyId, det, now);
  const sectorOf = (key: string) => land.templates.find((x) => x.key === key) ?? null;
  const blindOf = (attack: string[]) => (det.measured ? { blind: attack.filter((id) => det.techniques.find((x) => x.id === id)?.state === "blind").length, total: attack.length } : null);
  const items: { t: (typeof SCENARIO_TEMPLATES)[number]; primaryId: string; supp: string[]; relevant: SignalHit[]; applies: boolean; ev: ScenarioEvaluation | null; al: number }[] = [];
  for (const [primaryId, supp] of m.supporting) {
    const primary = m.assets.get(primaryId)!;
    const scope = [primaryId, ...supp];
    const counts: Partial<Record<SignalKey, number>> = {};
    const sigItems: Partial<Record<SignalKey, { label: string; path: string | null }[]>> = {};
    for (const aid of scope) {
      const s = m.assetSignals.get(aid) ?? {};
      for (const [k, n] of Object.entries(s) as [SignalKey, number][]) {
        counts[k] = (counts[k] ?? 0) + n;
        (sigItems[k] ??= []).push({ label: m.assets.get(aid)!.name, path: `/assets/${aid}` });
      }
    }
    for (const h of Object.values(m.companySignals)) {
      counts[h!.key] = h!.count;
      sigItems[h!.key] = h!.items;
    }
    const untested = m.untestedProcessesFor(scope);
    if (untested.untested.length) {
      counts.restore_untested = untested.untested.length;
      sigItems.restore_untested = untested.untested;
    }
    const sup = m.suppliersWithoutAssurance(scope);
    if (sup.length) {
      counts.supplier_no_assurance = sup.length;
      sigItems.supplier_no_assurance = sup;
    }
    const hits = hitsOf(counts, sigItems).filter((h) => !cleared.has(SIGNAL_META[h.key].capability ?? ""));
    for (const t of SCENARIO_TEMPLATES) {
      const relevant = hits.filter((h) => h.key in t.signals);
      const scopeAssets = [primaryId, ...supp].map((id) => m.assets.get(id)).filter((a): a is AssetRow => !!a);
      const applies = templateApplies(t, scopeAssets) && scenarioTriggered(t, relevant, caps);
      const al = alertCount(t.attack);
      const ev = applies ? evaluateScenario(t, { levels, cia: { c: primary.c, i: primary.i, a: primary.a }, criticality: primary.criticality, hits: relevant, capabilities: caps, alerts: al, detection: blindOf(t.attack), sector: sectorOf(t.key) }) : null;
      items.push({ t, primaryId, supp, relevant, applies, ev, al });
    }
  }
  return { m, caps, levels, controlsFor, items };
}

export async function generateProposals(db: Db, companyId: string, now = new Date()) {
  const { m, caps, levels, controlsFor, items } = await evaluateCompany(db, companyId, now);
  const existing = await db.select().from(riskScenarioProposals).where(eq(riskScenarioProposals.companyId, companyId));
  const seen = new Set<string>();
  let created = 0;
  let updated = 0;
  let reopened = 0;
  for (const { t, primaryId, supp, relevant, applies, ev, al } of items) {
    const key = `${t.key}|${primaryId}`;
    seen.add(key);
    const cur = existing.find((e) => e.templateKey === t.key && e.primaryAssetId === primaryId);
    if (!applies || !ev) {
      if (cur && cur.status === "proposed") await db.update(riskScenarioProposals).set({ status: "obsolete", generatedAt: now, updatedAt: now }).where(eq(riskScenarioProposals.id, cur.id));
      continue;
    }
    const capList = t.capabilities.map((k) => ({ key: k, status: caps[k] ?? ("unknown" as CapabilityStatus) }));
    const fp = scenarioFingerprint(relevant, caps, t);
    const evidence = { hits: relevant, capabilities: capList, alerts: al, reasons: ev.reasons, controls: controlsFor(t.capabilities), supportingAssets: supp.map((id) => ({ id, name: m.assets.get(id)!.name })) };
    const values = { levels, impact: ev.impact, threatLevel: ev.threatLevel, vulnLevel: ev.vulnLevel, likelihood: ev.likelihood, lowConfidence: ev.lowConfidence, evidence, fingerprint: fp, generatedAt: now, updatedAt: now };
    if (!cur) {
      await db.insert(riskScenarioProposals).values({ ...values, companyId, templateKey: t.key, primaryAssetId: primaryId, status: "proposed" });
      created++;
    } else {
      const reopen = (cur.status === "rejected" && cur.decidedFingerprint !== fp) || cur.status === "obsolete";
      await db
        .update(riskScenarioProposals)
        .set({ ...values, ...(cur.fingerprint !== fp ? { fingerprintChangedAt: now } : {}), ...(reopen ? { status: "proposed" as ScenarioStatus } : {}) })
        .where(eq(riskScenarioProposals.id, cur.id));
      if (reopen && cur.status === "rejected") reopened++;
      else updated++;
    }
  }
  // primární aktivum už není primární / bylo vyřazeno → otevřené návrhy jsou neaktuální
  const stale = existing.filter((e) => e.status === "proposed" && !seen.has(`${e.templateKey}|${e.primaryAssetId}`)).map((e) => e.id);
  if (stale.length) await db.update(riskScenarioProposals).set({ status: "obsolete", updatedAt: now }).where(inArray(riskScenarioProposals.id, stale));
  return { created, updated, reopened, obsolete: stale.length, primaryAssets: m.supporting.size };
}

/* ============================================================
 * Pokrytí katalogu hrozeb (v1.18, ADR-115) – jen čtení; „nerelevantní“ ukládá člověk se zdůvodněním.
 * ============================================================ */

export async function threatCoverage(db: Db, companyId: string): Promise<ThreatCoverageDto> {
  const prim = await db
    .select({ id: assets.id, name: assets.name, criticality: assets.criticality })
    .from(assets)
    .where(and(eq(assets.companyId, companyId), eq(assets.assetClass, "primary"), inArray(assets.lifecycleStatus, ["active", "maintenance"])))
    .orderBy(assets.name);
  const threats = await db
    .select({ id: riskCatalog.id, code: riskCatalog.code, name: riskCatalog.name, category: riskCatalog.category })
    .from(riskCatalog)
    // jen hrozby informační / kybernetické bezpečnosti – kvalita, BOZP, energie… se aktivům nepřiřazují (v1.167, ADR-254)
    .where(and(eq(riskCatalog.kind, "threat"), eq(riskCatalog.isActive, true), sql`(cardinality(${riskCatalog.systems}) = 0 or 'isms' = any(${riskCatalog.systems}))`))
    .orderBy(riskCatalog.code, riskCatalog.name);
  const primIds = prim.map((a) => a.id);
  if (!primIds.length || !threats.length) return { threats, assets: prim.map((a) => ({ ...a, cells: {}, assessed: 0 })), summary: threatCoverageSummary([]) };

  // primární aktivum → podpůrná (vazby + jeden krok technických závislostí), stejně jako u návrhů scénářů
  const links = await db.select({ p: assetLinks.primaryId, s: assetLinks.supportingId }).from(assetLinks).where(inArray(assetLinks.primaryId, primIds));
  const direct = [...new Set(links.map((l) => l.s))];
  const deps = direct.length ? await db.select({ from: assetDependencies.fromId, to: assetDependencies.toId }).from(assetDependencies).where(inArray(assetDependencies.fromId, direct)) : [];
  const scopeOf = new Map<string, Set<string>>();
  for (const id of primIds) {
    const d = links.filter((l) => l.p === id).map((l) => l.s);
    scopeOf.set(id, new Set([id, ...d, ...deps.filter((x) => d.includes(x.from)).map((x) => x.to)]));
  }
  const allAssets = [...new Set([...scopeOf.values()].flatMap((x) => [...x]))];

  // rizika společnosti (mimo uzavřená) na aktivech rozsahu – hlavní i další hrozby
  const ra = await db
    .select({ riskId: risks.id, name: risks.name, threatId: risks.threatId, assetId: riskAssets.assetId })
    .from(riskAssets)
    .innerJoin(risks, eq(risks.id, riskAssets.riskId))
    .where(and(eq(risks.companyId, companyId), ne(risks.status, "closed"), inArray(riskAssets.assetId, allAssets)));
  const riskIds = [...new Set(ra.map((r) => r.riskId))];
  const more = riskIds.length ? await db.select({ riskId: riskCatalogLinks.riskId, catalogId: riskCatalogLinks.catalogId }).from(riskCatalogLinks).where(inArray(riskCatalogLinks.riskId, riskIds)) : [];
  const threatsOfRisk = new Map<string, Set<string>>();
  for (const r of ra) if (r.threatId) (threatsOfRisk.get(r.riskId) ?? threatsOfRisk.set(r.riskId, new Set()).get(r.riskId)!).add(r.threatId);
  for (const l of more) (threatsOfRisk.get(l.riskId) ?? threatsOfRisk.set(l.riskId, new Set()).get(l.riskId)!).add(l.catalogId);
  const riskName = new Map(ra.map((r) => [r.riskId, r.name]));
  const risksOnAsset = new Map<string, Set<string>>();
  for (const r of ra) (risksOnAsset.get(r.assetId) ?? risksOnAsset.set(r.assetId, new Set()).get(r.assetId)!).add(r.riskId);

  // otevřené návrhy scénářů z dat → hrozby šablony
  const codeToId = new Map(threats.filter((t) => t.code).map((t) => [t.code!, t.id]));
  const props = await db
    .select({ id: riskScenarioProposals.id, templateKey: riskScenarioProposals.templateKey, assetId: riskScenarioProposals.primaryAssetId })
    .from(riskScenarioProposals)
    .where(and(eq(riskScenarioProposals.companyId, companyId), eq(riskScenarioProposals.status, "proposed")));

  const na = await db
    .select({ assetId: threatAssessments.assetId, catalogId: threatAssessments.catalogId, reason: threatAssessments.reason, by: users.displayName, at: threatAssessments.decidedAt })
    .from(threatAssessments)
    .leftJoin(users, eq(users.id, threatAssessments.decidedById))
    .where(eq(threatAssessments.companyId, companyId));
  const naOf = new Map(na.map((x) => [`${x.assetId}|${x.catalogId}`, x]));

  const states: ThreatCoverageCell["state"][] = [];
  const rows = prim.map((a) => {
    const scope = scopeOf.get(a.id)!;
    const rset = new Set([...scope].flatMap((x) => [...(risksOnAsset.get(x) ?? [])]));
    const propsByThreat = new Map<string, string[]>();
    for (const p of props.filter((x) => x.assetId === a.id)) {
      const t = templateByKey(p.templateKey);
      if (!t) continue;
      for (const code of [t.threat, ...t.moreThreats]) {
        const id = codeToId.get(code);
        if (id) propsByThreat.set(id, [...(propsByThreat.get(id) ?? []), p.id]);
      }
    }
    const cells: Record<string, ThreatCoverageCell> = {};
    let assessed = 0;
    for (const t of threats) {
      const rs = [...rset].filter((r) => threatsOfRisk.get(r)?.has(t.id));
      const ps = propsByThreat.get(t.id) ?? [];
      const n = naOf.get(`${a.id}|${t.id}`);
      const state = threatCellState({ risks: rs.length, proposals: ps.length, notRelevant: !!n });
      states.push(state);
      if (state !== "unassessed") assessed++;
      cells[t.id] = { state, risks: rs.map((id) => ({ id, name: riskName.get(id)! })), proposalIds: ps, reason: n?.reason ?? null, decidedByName: n?.by ?? null, decidedAt: n?.at.toISOString() ?? null };
    }
    return { ...a, cells, assessed };
  });
  return { threats, assets: rows, summary: threatCoverageSummary(states) };
}

/* ============================================================
 * Analýza rizik z dat pro zprávu o hodnocení rizik (v1.19, ADR-116) – jen čtení, výsledek se zmrazí ve snímku.
 * Vrací null, když společnost nemá primární aktiva ani scénáře z dat (část se do zprávy nepřidá).
 * ============================================================ */

export async function riskDataReport(db: Db, companyId: string, period: { from?: string | null; to?: string | null } = {}, now = new Date()): Promise<RiskDataReport | null> {
  const cov = await threatCoverage(db, companyId);
  const [{ n: proposalCount } = { n: 0 }] = await db.select({ n: sql<number>`count(*)::int` }).from(riskScenarioProposals).where(eq(riskScenarioProposals.companyId, companyId));
  if (!cov.assets.length && !proposalCount) return null;
  const caps = await capabilityDtos(db, companyId, await measureCompany(db, companyId, now));
  const label = (t: { code: string | null; name: string }) => (t.code ? `${t.code} – ${t.name}` : t.name);
  const threatById = new Map(cov.threats.map((t) => [t.id, t]));
  const notRelevant: RiskDataReport["coverage"]["notRelevant"] = [];
  const assetsOut = cov.assets.map((a) => {
    const cells = Object.entries(a.cells);
    const by = (st: string) => cells.filter(([, c]) => c.state === st);
    for (const [id, c] of cells)
      if (c.reason) notRelevant.push({ asset: a.name, threat: label(threatById.get(id)!), reason: c.reason, by: c.decidedByName, at: c.decidedAt, });
    return {
      name: a.name,
      criticality: a.criticality,
      risk: by("risk").length,
      proposed: by("proposed").length,
      notRelevant: by("not_relevant").length,
      unassessed: by("unassessed").length,
      unassessedCodes: by("unassessed").map(([id]) => threatById.get(id)!.code ?? threatById.get(id)!.name),
    };
  });

  const props = await db
    .select({ p: riskScenarioProposals, asset: assets.name, risk: risks.name, riskCode: risks.code, by: users.displayName, baseline: sql<Date | null>`case when ${risks.id} is null then null else ${riskBaselineSql} end` })
    .from(riskScenarioProposals)
    .innerJoin(assets, eq(assets.id, riskScenarioProposals.primaryAssetId))
    .leftJoin(risks, eq(risks.id, riskScenarioProposals.riskId))
    .leftJoin(users, eq(users.id, riskScenarioProposals.decidedById))
    .where(eq(riskScenarioProposals.companyId, companyId))
    .orderBy(assets.name, riskScenarioProposals.templateKey);
  const counts = { proposed: 0, accepted: 0, linked: 0, rejected: 0, obsolete: 0 } as Record<ScenarioStatus, number>;
  for (const x of props) counts[x.p.status as ScenarioStatus]++;
  const tpl = (k: string) => RISK_SCENARIO_LABELS.template[k as keyof typeof RISK_SCENARIO_LABELS.template] ?? k;
  const decided = props
    .filter((x) => ["accepted", "linked", "rejected"].includes(x.p.status))
    .map((x) => ({
      template: tpl(x.p.templateKey),
      asset: x.asset,
      status: x.p.status as ScenarioStatus,
      risk: x.risk ? `${x.riskCode ? `${x.riskCode} ` : ""}${x.risk}` : null,
      reason: x.p.reason,
      by: x.by,
      at: x.p.decidedAt?.toISOString() ?? null,
      changed: !!x.p.decidedFingerprint && x.p.decidedFingerprint !== x.p.fingerprint && x.p.status !== "rejected" && (!x.baseline || x.p.fingerprintChangedAt.getTime() > new Date(x.baseline).getTime()),
    }));

  const rv = await db
    .select({ r: riskReviews, name: risks.name, code: risks.code, by: users.displayName })
    .from(riskReviews)
    .innerJoin(risks, eq(risks.id, riskReviews.riskId))
    .leftJoin(users, eq(users.id, riskReviews.userId))
    .where(
      and(
        eq(riskReviews.companyId, companyId),
        period.from ? gte(riskReviews.createdAt, new Date(`${period.from}T00:00:00Z`)) : undefined,
        period.to ? sql`${riskReviews.createdAt} < (${period.to}::date + 1)` : undefined,
      ),
    )
    .orderBy(riskReviews.createdAt);
  const open = await db.select({ id: risks.id, name: risks.name, code: risks.code }).from(risks).where(and(eq(risks.companyId, companyId), ne(risks.status, "closed")));
  const trig = await riskTriggers(db, open.map((r) => r.id));
  const nm = (r: { code: string | null; name: string }) => `${r.code ? `${r.code} ` : ""}${r.name}`;
  const det = await detectionFor(db, companyId, now);
  return {
    ...(det.measured ? { detection: { summary: det.summary, blind: det.techniques.filter((x) => x.state === "blind").map((x) => (x.name ? `${x.id} ${x.name}` : x.id)) } } : {}),
    generatedAt: now.toISOString(),
    capabilities: caps.map((c) => ({ key: c.key, status: c.status, confidence: c.confidence, coverage: c.coverage, product: c.declaration?.product ?? null, note: c.declaration?.note ?? null, validUntil: c.declaration?.validUntil ?? null, conflict: c.conflict, metrics: c.metrics })),
    coverage: { summary: cov.summary, threats: cov.threats.length, assets: assetsOut, notRelevant },
    scenarios: { counts, decided },
    reviews: rv.map((x) => ({ risk: nm(x), decision: x.r.decision as "confirmed" | "changed", note: x.r.note, kinds: [...new Set((x.r.triggers ?? []).map((t) => t.kind))], levelBefore: x.r.levelBefore, levelAfter: x.r.levelAfter, by: x.by, at: x.r.createdAt.toISOString() })),
    pending: open
      .filter((r) => trig.get(r.id)?.length)
      .map((r) => {
        const l = trig.get(r.id)!;
        return { risk: nm(r), kinds: [...new Set(l.map((t) => t.kind))], strong: l.some((t) => t.strong), due: triggerDue(l) };
      }),
  };
}

/* ============================================================
 * Denní obnova návrhů (v1.18, ADR-115) – jen u společností, které scénáře z dat už používají
 * (mají aspoň jeden návrh). Mění jen návrhy, nikdy rizika.
 * ============================================================ */

let refreshing = false;
export async function processScenarioRefresh(db: Db, now = new Date()) {
  if (refreshing) return { companies: 0 };
  refreshing = true;
  try {
    const last = await db
      .select({ companyId: riskScenarioProposals.companyId, at: sql<Date>`max(${riskScenarioProposals.generatedAt})` })
      .from(riskScenarioProposals)
      .innerJoin(companies, eq(companies.id, riskScenarioProposals.companyId))
      .groupBy(riskScenarioProposals.companyId);
    let n = 0;
    for (const r of last) {
      if (now.getTime() - new Date(r.at).getTime() < day) continue;
      await generateProposals(db, r.companyId, now).catch((e) => console.error("Rizikové scénáře z dat:", (e as Error).message));
      n++;
    }
    return { companies: n };
  } finally {
    refreshing = false;
  }
}

export function scenarioRoutes(db: Db, deps: { dispatch: () => Dispatch; config: Config; fetchImpl?: FetchLike }) {
  async function proposalDtos(where: ReturnType<typeof and>): Promise<ScenarioProposalDto[]> {
    const rows = await db
      .select({ p: riskScenarioProposals, asset: assets.name, risk: risks.name, baseline: sql<Date | null>`case when ${risks.id} is null then null else ${riskBaselineSql} end`, by: users.displayName })
      .from(riskScenarioProposals)
      .innerJoin(assets, eq(assets.id, riskScenarioProposals.primaryAssetId))
      .leftJoin(risks, eq(risks.id, riskScenarioProposals.riskId))
      .leftJoin(users, eq(users.id, riskScenarioProposals.decidedById))
      .where(where)
      .orderBy(sql`${riskScenarioProposals.impact} * ${riskScenarioProposals.likelihood} desc`, assets.name);
    return rows.map(({ p, asset, risk, baseline, by }) => {
      const e = p.evidence as Record<string, any>;
      return {
        id: p.id,
        companyId: p.companyId,
        templateKey: p.templateKey,
        primaryAssetId: p.primaryAssetId,
        primaryAssetName: asset,
        status: p.status as ScenarioStatus,
        levels: p.levels,
        impact: p.impact,
        threatLevel: p.threatLevel,
        vulnLevel: p.vulnLevel,
        likelihood: p.likelihood,
        lowConfidence: p.lowConfidence,
        hits: e.hits ?? [],
        capabilities: e.capabilities ?? [],
        alerts: e.alerts ?? 0,
        reasons: e.reasons ?? [],
        controls: e.controls ?? [],
        supportingAssets: e.supportingAssets ?? [],
        riskId: p.riskId,
        riskName: risk,
        reason: p.reason,
        decidedByName: by,
        decidedAt: p.decidedAt?.toISOString() ?? null,
        changedSinceDecision:
          !!p.decidedFingerprint && p.decidedFingerprint !== p.fingerprint && (p.status === "accepted" || p.status === "linked") && (!baseline || p.fingerprintChangedAt.getTime() > new Date(baseline).getTime()),
        generatedAt: p.generatedAt.toISOString(),
      };
    });
  }
  async function proposal(c: Ctx, id: string) {
    const [p] = await db.select().from(riskScenarioProposals).where(eq(riskScenarioProposals.id, id));
    if (!p) throw new HTTPException(404, { message: "Návrh nenalezen" });
    assertScope(c, p.companyId, "Návrh nenalezen");
    return p;
  }
  const decided = (c: Ctx, fp: string) => ({ decidedById: currentUser(c).id, decidedAt: new Date(), decidedFingerprint: fp, updatedAt: new Date() });
  /** Přijetí návrhu = nové riziko přes POST /api/risks (stejné validace, audit a vazby); `extra` = zařazení do hierarchie (v1.172). */
  async function acceptProposal(c: Ctx, p: typeof riskScenarioProposals.$inferSelect, o: z.infer<typeof ScenarioAcceptInput>, extra: { parentId?: string | null; tier?: "operational"; systems?: string[] } = {}): Promise<string> {
      const t = templateByKey(p.templateKey);
      if (!t) throw new HTTPException(409, { message: "Šablona scénáře už neexistuje." });
      const e = p.evidence as Record<string, any>;
      const cat = await db.select({ id: riskCatalog.id, code: riskCatalog.code, kind: riskCatalog.kind }).from(riskCatalog).where(inArray(riskCatalog.code, [t.threat, ...t.moreThreats, ...t.weaknesses]));
      const idOf = (code: string, kind: string) => cat.find((x) => x.code === code && x.kind === kind)?.id ?? null;
      const policy = (await settingsFor(db, null, p.companyId)).riskPolicy;
      const [asset] = await db.select({ name: assets.name }).from(assets).where(eq(assets.id, p.primaryAssetId));
      const impact = o.impact ?? p.impact;
      const threatLevel = o.threatLevel ?? p.threatLevel;
      const vulnLevel = o.vulnLevel ?? p.vulnLevel;
      const builtin = policy.methodology === "zkb409" || !policy.methodology;
      const levelsOk = p.levels === policy.levels;
      const scored = builtin && levelsOk ? (policy.method === "two_factor" ? { impact, likelihood: Math.round((threatLevel + vulnLevel) / 2) } : { impact, threatLevel, vulnLevel }) : {};
      const evidenceText = [
        "Návrh z dat CONTIXu (rizikové scénáře, ADR-114).",
        ...((e.hits ?? []) as { key: SignalKey; count: number }[]).map((h) => `• ${RISK_SCENARIO_LABELS.signal[h.key] ?? h.key}: ${h.count}`),
        e.alerts ? `• alerty SOC se stejnými technikami ATT&CK za 90 dní: ${e.alerts}` : null,
      ]
        .filter(Boolean)
        .join("\n");
      const payload = {
        companyId: p.companyId,
        name: o.name ?? `${RISK_SCENARIO_LABELS.template[t.key as keyof typeof RISK_SCENARIO_LABELS.template] ?? t.key}: ${asset?.name ?? ""}`.slice(0, 500),
        description: evidenceText.slice(0, 10000),
        threatId: idOf(t.threat, "threat"),
        weaknessId: idOf(t.weaknesses[0]!, "weakness"),
        moreThreatIds: t.moreThreats.map((x) => idOf(x, "threat")).filter(Boolean),
        moreWeaknessIds: t.weaknesses.slice(1).map((x) => idOf(x, "weakness")).filter(Boolean),
        ownerPositionId: o.ownerPositionId ?? null,
        assetIds: [p.primaryAssetId, ...((e.supportingAssets ?? []) as { id: string }[]).map((x) => x.id)],
        controlIds: ((e.controls ?? []) as { id: string }[]).map((x) => x.id),
        ...scored,
        ...extra,
      };
      const base = new URL(c.req.url);
      const res = await deps.dispatch()(
        new Request(`${base.origin}/api/risks`, {
          method: "POST",
          headers: { "content-type": "application/json", cookie: c.req.header("cookie") ?? "", authorization: c.req.header("authorization") ?? "", origin: c.req.header("origin") ?? base.origin, "x-forwarded-for": c.req.header("x-forwarded-for") ?? "", "x-contix-company": p.companyId },
          body: JSON.stringify(payload),
        }),
      );
      const body = (await res.json().catch(() => null)) as { id?: string; error?: string } | null;
      if (!res.ok || !body?.id) throw new HTTPException(res.status === 403 ? 403 : 400, { message: body?.error ?? "Riziko se nepodařilo založit." });
      await db.update(riskScenarioProposals).set({ status: "accepted", riskId: body.id, ...decided(c, p.fingerprint) }).where(eq(riskScenarioProposals.id, p.id));
      await audit(db, { c, user: currentUser(c), action: "risk.scenario_accepted", entityType: "risk", entityId: body.id, details: { proposalId: p.id, template: p.templateKey, assetId: p.primaryAssetId } });
      return body.id;
  }

  /** Volání API rizik jménem uživatele (stejné validace, oprávnění a audit jako z formuláře). */
  async function callRisks(c: Ctx, method: "POST" | "PATCH", path: string, companyId: string, json: unknown): Promise<{ id?: string; error?: string }> {
    const base = new URL(c.req.url);
    const res = await deps.dispatch()(
      new Request(`${base.origin}/api/risks${path}`, {
        method,
        headers: { "content-type": "application/json", cookie: c.req.header("cookie") ?? "", authorization: c.req.header("authorization") ?? "", origin: c.req.header("origin") ?? base.origin, "x-forwarded-for": c.req.header("x-forwarded-for") ?? "", "x-contix-company": companyId },
        body: JSON.stringify(json),
      }),
    );
    const body = (await res.json().catch(() => null)) as { id?: string; error?: string } | null;
    if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
    return body ?? {};
  }

  /* ---------- simulace „co kdyby“ (v1.176, ADR-263; uložené v1.184, ADR-271) ---------- */
  type SimOv = Partial<Record<CapabilityKey, "strong" | "partial" | "weak">>;
  async function simulate(companyId: string, overrides: SimOv): Promise<CapabilitySimDto> {
      const now = new Date();
      const [base, sim] = [await evaluateCompany(db, companyId, now), await evaluateCompany(db, companyId, now, overrides)];
      const policy = (await settingsFor(db, null, companyId)).riskPolicy;
      const sc = (ev: ScenarioEvaluation | null, levels: number) => (ev ? riskScore(policy, { impact: ev.impact, threatLevel: ev.threatLevel, vulnLevel: ev.vulnLevel, likelihood: ev.likelihood }, levels) : { score: null, level: null });
      const factor = (ev: ScenarioEvaluation | null) => (ev ? (policy.method === "two_factor" ? (ev.likelihood ?? 1) : ev.vulnLevel) : 1);
      const simBy = new Map(sim.items.map((x) => [`${x.t.key}|${x.primaryId}`, x]));
      const props = await db
        .select({ t: riskScenarioProposals.templateKey, a: riskScenarioProposals.primaryAssetId, riskId: riskScenarioProposals.riskId, status: riskScenarioProposals.status, quant: risks.quant, rid: risks.id, rstatus: risks.status })
        .from(riskScenarioProposals)
        .leftJoin(risks, eq(risks.id, riskScenarioProposals.riskId))
        .where(eq(riskScenarioProposals.companyId, companyId));
      const propOf = new Map(props.map((p) => [`${p.t}|${p.a}`, p]));
      const rows: CapabilitySimRow[] = [];
      const counts = { improved: 0, worsened: 0, unchanged: 0, resolved: 0 };
      const areaAcc = new Map<ModelArea, { base: (RiskLevel | null)[]; sim: (RiskLevel | null)[] }>();
      let aleBase = 0;
      let aleSim = 0;
      const aleRisks = new Set<string>();
      for (const b of base.items) {
        if (!b.applies) continue;
        // zamítnuté scénáře do simulace nepatří – organizace je nepovažuje za relevantní
        const p = propOf.get(`${b.t.key}|${b.primaryId}`);
        if (p?.status === "rejected") continue;
        const s2 = simBy.get(`${b.t.key}|${b.primaryId}`);
        const bs = sc(b.ev, base.levels);
        const ss = s2?.applies ? sc(s2.ev, sim.levels) : { score: null, level: null };
        const bl = bs.level;
        const sl = ss.level;
        const resolved = !s2?.applies;
        const area = (TEMPLATE_AREA[b.t.key] ?? null) as ModelArea | null;
        if (area) {
          const acc = areaAcc.get(area) ?? { base: [], sim: [] };
          acc.base.push(bl);
          acc.sim.push(sl);
          areaAcc.set(area, acc);
        }
        const d = levelRank(sl) - levelRank(bl) || Math.sign((ss.score ?? 0) - (bs.score ?? 0));
        if (resolved) counts.resolved++;
        else if (d < 0) counts.improved++;
        else if (d > 0) counts.worsened++;
        else counts.unchanged++;
        let ale: CapabilitySimRow["ale"] = null;
        if (p?.quant && p.rid && p.rstatus !== "closed" && !aleRisks.has(p.rid)) {
          const q = quantOf(p.rid, p.quant, policy.quant);
          if (q) {
            // orientačně: četnost události úměrná úrovni zranitelnosti / pravděpodobnosti scénáře
            const ratio = (resolved ? 1 : factor(s2!.ev)) / Math.max(1, factor(b.ev));
            ale = { base: q.inherent.mean, sim: q.inherent.mean * ratio };
            aleRisks.add(p.rid);
            aleBase += ale.base;
            aleSim += ale.sim;
          }
        }
        if (resolved || d !== 0)
          rows.push({ templateKey: b.t.key, primaryAssetId: b.primaryId, name: `${RISK_SCENARIO_LABELS.template[b.t.key as keyof typeof RISK_SCENARIO_LABELS.template] ?? b.t.key}: ${base.m.assets.get(b.primaryId)?.name ?? "?"}`, area, base: bl, sim: sl, baseScore: bs.score, simScore: ss.score, resolved, riskId: p?.riskId ?? null, ale });
      }
      const delta = (r: CapabilitySimRow) => levelRank(r.sim) - levelRank(r.base) || ((r.simScore ?? 0) - (r.baseScore ?? 0)) / 1000;
      rows.sort((x, y) => delta(x) - delta(y) || x.name.localeCompare(y.name, "cs"));
      const areas = MODEL_AREAS.filter((a) => areaAcc.has(a)).map((a) => ({ area: a, base: worstLevel(areaAcc.get(a)!.base), sim: worstLevel(areaAcc.get(a)!.sim), scenarios: areaAcc.get(a)!.base.length }));
      return {
        overrides,
        root: { base: worstLevel(areas.map((a) => a.base)), sim: worstLevel(areas.map((a) => a.sim)) },
        areas,
        scenarios: rows.slice(0, 200),
        counts,
        ale: aleRisks.size ? { base: aleBase, sim: aleSim, risks: aleRisks.size } : null,
      } satisfies CapabilitySimDto;
  }
  const simKey = (companyId: string) => `risks.simulations.${companyId}`;
  async function savedSims(companyId: string): Promise<SavedSimDto[]> {
    const [r] = await db.select().from(appSettings).where(eq(appSettings.key, simKey(companyId)));
    return (r?.value as SavedSimDto[] | undefined) ?? [];
  }

  /* ---------- model systému řízení (v1.179, ADR-266) ---------- */
  async function msModel(companyId: string, system: MsModelSystem): Promise<MsModelDto & { threats: { id: string; code: string; name: string; category: string }[] }> {
    const policy = (await settingsFor(db, null, companyId)).riskPolicy;
    const prefix = MS_CATALOG[system].prefix;
    const threats = (
      await db
        .select({ id: riskCatalog.id, code: riskCatalog.code, name: riskCatalog.name, category: riskCatalog.category })
        .from(riskCatalog)
        .where(and(eq(riskCatalog.kind, "threat"), eq(riskCatalog.isActive, true), sql`${riskCatalog.code} like ${`${prefix}-%`}`))
    )
      .filter((t) => t.code)
      .map((t) => ({ id: t.id, code: t.code!, name: t.name, category: t.category ?? MS_MODEL_LABELS.other }))
      .sort((a, b) => a.code.localeCompare(b.code));
    const rows = await db
      .select({ r: risks, threatCode: riskCatalog.code })
      .from(risks)
      .leftJoin(riskCatalog, eq(riskCatalog.id, risks.threatId))
      .where(and(eq(risks.companyId, companyId), or(sql`${system} = any(${risks.systems})`, sql`${riskCatalog.code} like ${`${prefix}-%`}`, sql`${risks.modelKey} like ${`ms:${system}:%`}`)));
    const root = buildMsModelTree(
      system,
      threats,
      rows.map((x) => ({
        existing: { id: x.r.id, code: x.r.code, name: x.r.name, tier: x.r.tier, level: riskScore(policy, x.r, x.r.scaleLevels).level, parentId: x.r.parentId },
        modelKey: x.r.modelKey?.startsWith(`ms:${system}:`) ? x.r.modelKey : null,
        systems: x.r.systems ?? [],
        threatCode: x.threatCode,
        status: x.r.status,
      })),
    );
    const counts = modelCounts(root);
    const uncovered = root ? root.children.flatMap((a) => a.children).filter((n) => n.action === "create").length : 0;
    return { system, root, counts, catalogImported: threats.length > 0, uncovered, threats };
  }

  /* ---------- model prostředí → návrh stromu rizik (v1.172, ADR-259) ---------- */
  async function riskModel(companyId: string): Promise<RiskModelDto> {
    const m = await measureCompany(db, companyId);
    const caps = await capabilityDtos(db, companyId, m);
    const policy = (await settingsFor(db, null, companyId)).riskPolicy;
    const ex = (r: typeof risks.$inferSelect): ModelExisting => ({ id: r.id, code: r.code, name: r.name, tier: r.tier, level: riskScore(policy, r, r.scaleLevels).level, parentId: r.parentId });
    const rows = await db
      .select({ p: riskScenarioProposals, asset: assets.name, r: risks })
      .from(riskScenarioProposals)
      .innerJoin(assets, eq(assets.id, riskScenarioProposals.primaryAssetId))
      .leftJoin(risks, eq(risks.id, riskScenarioProposals.riskId))
      .where(and(eq(riskScenarioProposals.companyId, companyId), inArray(riskScenarioProposals.status, ["proposed", "accepted", "linked"])));
    const proposals: ModelProposal[] = rows
      // přijatý scénář s uzavřeným nebo smazaným rizikem do modelu nepatří
      .filter((x) => x.p.status === "proposed" || (x.r && x.r.status !== "closed"))
      .map(({ p, asset, r }) => {
        const e = p.evidence as { hits?: SignalHit[]; capabilities?: { key: CapabilityKey; status: CapabilityStatus }[] };
        return {
          id: p.id,
          templateKey: p.templateKey,
          name: `${RISK_SCENARIO_LABELS.template[p.templateKey as keyof typeof RISK_SCENARIO_LABELS.template] ?? p.templateKey}: ${asset}`,
          assetId: p.primaryAssetId,
          assetName: asset,
          status: p.status as ModelProposal["status"],
          level: riskScore(policy, { impact: p.impact, threatLevel: p.threatLevel, vulnLevel: p.vulnLevel, likelihood: p.likelihood }, p.levels).level,
          lowConfidence: p.lowConfidence,
          hits: e.hits ?? [],
          capabilities: e.capabilities ?? [],
          risk: r && p.status !== "proposed" ? ex(r) : null,
        };
      });
    const keyed = await db.select().from(risks).where(and(eq(risks.companyId, companyId), isNotNull(risks.modelKey), ne(risks.status, "closed")));
    const root = buildModelTree(proposals, new Map(keyed.map((r) => [r.modelKey!, ex(r)])));
    const last = rows.reduce<Date | null>((mx, x) => (!mx || x.p.generatedAt > mx ? x.p.generatedAt : mx), null);
    return {
      root,
      capabilities: caps.map((x) => ({ key: x.key, status: x.status, confidence: x.confidence })),
      counts: modelCounts(root),
      generatedAt: last?.toISOString() ?? null,
    };
  }

  return new Hono<AppEnv>()
    .use("*", requireModule(db, "risks"))
    .get("/model", requirePerm("risks:read"), async (c) => c.json(await riskModel(targetCompany(c, c.req.query("companyId") ?? null))))
    /* průvodce řízením rizik (v1.181, ADR-268) */
    .get("/guide", requirePerm("risks:read"), async (c) => {
      const { riskGuide } = await import("./guide");
      return c.json(await riskGuide(db, targetCompany(c, c.req.query("companyId") ?? null)));
    })
    /* model dalších systémů řízení – ISO 9001 / 14001 / 45001 / 50001 (v1.179, ADR-266) */
    .get("/ms-model/:system", requirePerm("risks:read"), async (c) => {
      const system = c.req.param("system") as MsModelSystem;
      if (!MS_MODEL_SYSTEMS.includes(system)) throw new HTTPException(404, { message: "Neznámý systém řízení" });
      return c.json(await msModel(targetCompany(c, c.req.query("companyId") ?? null), system));
    })
    .post("/ms-model/apply", requirePerm("risks:write"), zValidator("json", MsModelApplyInput), async (c) => {
      const companyId = targetCompany(c, null, "risks:write");
      const { system, keys, ownerPositionId } = c.req.valid("json");
      const want = new Set(keys);
      const model = await msModel(companyId, system);
      const out: RiskModelApplyResult = { created: [], attached: [], skipped: [] };
      const threatId = new Map(model.threats.map((t) => [t.code, t.id]));
      const walk = async (n: MsNode, parentId: string | null) => {
        let id = n.existing?.id ?? null;
        if (want.has(n.key))
          try {
            if (n.action === "create") {
              const tier = n.tier;
              if (tier !== "operational") await db.update(risks).set({ modelKey: null }).where(and(eq(risks.companyId, companyId), eq(risks.modelKey, n.key)));
              const description =
                tier === "operational"
                  ? `Vytvořeno z modelu systému řízení CONTIX (${MS_MODEL_LABELS.system[system]}) z hrozby vzorového katalogu ${n.templateKey}. Hodnocení stanoví vlastník.`
                  : [`Vytvořeno z modelu systému řízení CONTIX (${MS_MODEL_LABELS.system[system]}, ${tier === "strategic" ? "strategické riziko" : "oblast"}).`, n.children.length ? `Pod ním: ${n.children.map((k) => k.name).join("; ")}.` : null, "Hodnocení stanoví vlastník; CONTIX navrhne úroveň z větve."].filter(Boolean).join("\n").slice(0, 10000);
              if (tier !== "strategic" && !parentId) throw new Error("Chybí nadřazené riziko.");
              const body = await callRisks(c, "POST", "", companyId, { companyId, name: n.name, tier, parentId, systems: [system], ownerPositionId: ownerPositionId ?? null, description, ...(tier === "operational" && n.templateKey && threatId.get(n.templateKey) ? { threatId: threatId.get(n.templateKey) } : {}) });
              if (tier !== "operational") await db.update(risks).set({ modelKey: n.key }).where(eq(risks.id, body.id!));
              id = body.id!;
              out.created.push({ key: n.key, riskId: id, name: n.name });
            } else if (n.action === "attach" && n.existing && parentId) {
              await callRisks(c, "PATCH", `/${n.existing.id}`, companyId, { parentId });
              out.attached.push({ key: n.key, riskId: n.existing.id });
            } else out.skipped.push({ key: n.key, reason: n.action === "attach" ? "Chybí nadřazené riziko." : "Uzel nevyžaduje změnu." });
          } catch (e) {
            out.skipped.push({ key: n.key, reason: (e as Error).message });
          }
        for (const ch of n.children) await walk(ch, id);
      };
      if (model.root) await walk(model.root, null);
      await audit(db, { c, user: currentUser(c), action: "risk.ms_model_applied", entityType: "company", entityId: companyId, details: { system, created: out.created.length, attached: out.attached.length, skipped: out.skipped.length } });
      return c.json(out);
    })
    /** Vybrané uzly návrhu → rizika (shora dolů); stávající rizika se jen zařadí, jejich hodnocení se nemění. */
    .post("/model/apply", requirePerm("risks:write"), zValidator("json", RiskModelApplyInput), async (c) => {
      const companyId = targetCompany(c, null, "risks:write");
      const { keys, ownerPositionId } = c.req.valid("json");
      const want = new Set(keys);
      const model = await riskModel(companyId);
      const out: RiskModelApplyResult = { created: [], attached: [], skipped: [] };
      const idOf = new Map<string, string>();
      const capText = (n: { weakCapabilities: { key: CapabilityKey; status: CapabilityStatus }[] }) =>
        n.weakCapabilities.map((x) => `${RISK_SCENARIO_LABELS.capability[x.key]} (${RISK_SCENARIO_LABELS.status[x.status].toLowerCase()})`).join(", ");
      for (const n of flattenModel(model.root)) {
        if (n.existing) idOf.set(n.key, n.existing.id);
        const parentId = n.tier === "strategic" ? null : n.tier === "area" ? (idOf.get(MODEL_ROOT_KEY) ?? null) : (idOf.get(modelAreaKey(n.area!)) ?? idOf.get(MODEL_ROOT_KEY) ?? null);
        if (!want.has(n.key)) continue;
        try {
          if (n.action === "create" && n.proposalId) {
            const [p] = await db.select().from(riskScenarioProposals).where(eq(riskScenarioProposals.id, n.proposalId));
            if (!p || p.status !== "proposed" || p.companyId !== companyId) {
              out.skipped.push({ key: n.key, reason: "Návrh už byl rozhodnut." });
              continue;
            }
            const id = await acceptProposal(c, p, { ownerPositionId: ownerPositionId ?? null }, { parentId, tier: "operational", systems: ["isms"] });
            idOf.set(n.key, id);
            out.created.push({ key: n.key, riskId: id, name: n.name });
          } else if (n.action === "create") {
            // uzavřené riziko se stejným uzlem modelu uvolní klíč
            await db.update(risks).set({ modelKey: null }).where(and(eq(risks.companyId, companyId), eq(risks.modelKey, n.key)));
            const description = [
              `Vytvořeno z modelu prostředí CONTIX (${n.tier === "strategic" ? "strategické riziko" : "oblast"}) – sdružuje rizikové scénáře z dat.`,
              n.children.length ? `Pod ním: ${n.children.map((k) => k.name).join("; ")}.` : null,
              capText(n) ? `Slabé a částečné schopnosti: ${capText(n)}.` : null,
              "Hodnocení stanoví vlastník; CONTIX navrhne úroveň z větve.",
            ]
              .filter(Boolean)
              .join("\n")
              .slice(0, 10000);
            const body = await callRisks(c, "POST", "", companyId, { companyId, name: n.name, tier: n.tier, parentId, systems: ["isms"], ownerPositionId: ownerPositionId ?? null, description });
            await db.update(risks).set({ modelKey: n.key }).where(eq(risks.id, body.id!));
            idOf.set(n.key, body.id!);
            out.created.push({ key: n.key, riskId: body.id!, name: n.name });
          } else if (n.action === "attach" && n.existing && parentId) {
            await callRisks(c, "PATCH", `/${n.existing.id}`, companyId, { parentId });
            out.attached.push({ key: n.key, riskId: n.existing.id });
          } else out.skipped.push({ key: n.key, reason: n.action === "attach" ? "Chybí nadřazené riziko." : "Uzel nevyžaduje změnu." });
        } catch (e) {
          out.skipped.push({ key: n.key, reason: (e as Error).message });
        }
      }
      await audit(db, { c, user: currentUser(c), action: "risk.model_applied", entityType: "company", entityId: companyId, details: { created: out.created.length, attached: out.attached.length, skipped: out.skipped.length } });
      return c.json(out);
    })
    /* simulace „co kdyby“ nad schopnostmi (v1.176, ADR-263) – nic se neukládá */
    .post("/model/simulate", requirePerm("risks:read"), zValidator("json", CapabilitySimInput), async (c) => {
      const companyId = targetCompany(c, null);
      return c.json(await simulate(companyId, c.req.valid("json").overrides as SimOv));
    })
    /* uložené simulace (v1.184, ADR-271) – do zprávy pro vedení a k porovnání */
    .get("/model/simulations", requirePerm("risks:read"), async (c) => c.json(await savedSims(targetCompany(c, c.req.query("companyId") ?? null))))
    .post("/model/simulations", requirePerm("risks:write"), zValidator("json", SavedSimInput), async (c) => {
      const companyId = targetCompany(c, null, "risks:write");
      const { name, overrides } = c.req.valid("json");
      const r = await simulate(companyId, overrides as SimOv);
      const u = currentUser(c);
      const item: SavedSimDto = { id: crypto.randomUUID(), name, overrides: r.overrides, createdAt: new Date().toISOString(), byName: u.displayName || u.email || null, root: r.root, counts: r.counts, ale: r.ale };
      const list = [item, ...(await savedSims(companyId))].slice(0, 20);
      await db.insert(appSettings).values({ key: simKey(companyId), value: list }).onConflictDoUpdate({ target: appSettings.key, set: { value: list, updatedAt: new Date() } });
      await audit(db, { c, user: u, action: "risk.simulation_saved", entityType: "company", entityId: companyId, details: { name, overrides } });
      return c.json(list);
    })
    .delete("/model/simulations/:simId", requirePerm("risks:write"), async (c) => {
      const companyId = targetCompany(c, null, "risks:write");
      const list = (await savedSims(companyId)).filter((x) => x.id !== c.req.param("simId"));
      await db.insert(appSettings).values({ key: simKey(companyId), value: list }).onConflictDoUpdate({ target: appSettings.key, set: { value: list, updatedAt: new Date() } });
      return c.json(list);
    })
    /* revize návrhu stromu pomocí AI (v1.173, ADR-260) – jen upozornění, nic se nemění */
    .get("/model/review", requirePerm("risks:read"), async (c) => c.json(await lastModelReview(db, targetCompany(c, c.req.query("companyId") ?? null))))
    .post("/model/review", requirePerm("risks:read"), requirePerm("ai:use"), async (c) => {
      const companyId = targetCompany(c, null);
      if (!hasPermIn(c, "ai:use", companyId)) throw new HTTPException(403, { message: "Nedostatečná oprávnění" });
      const model = await riskModel(companyId);
      if (!model.root) throw new HTTPException(409, { message: "Návrh stromu je prázdný – nejdřív přepočítejte scénáře z dat." });
      try {
        const r = await buildModelReview(db, deps.config, companyId, model, await tFor(db, c), deps.fetchImpl);
        await audit(db, { c, user: currentUser(c), action: "risk.model_reviewed", entityType: "company", entityId: companyId, details: { model: r.model, considered: r.considered, items: r.items.length } });
        return c.json(r);
      } catch (e) {
        if (e instanceof AiUnavailable) throw new HTTPException(400, { message: "AI asistent není zapnutý." });
        throw new HTTPException(502, { message: `AI: ${(e as Error).message}`.slice(0, 300) });
      }
    })
    .get("/capabilities", requirePerm("risks:read"), async (c) => {
      const companyId = targetCompany(c, c.req.query("companyId") ?? null);
      return c.json(await capabilityDtos(db, companyId, await measureCompany(db, companyId)));
    })
    .put("/capabilities/:key", requirePerm("risks:write"), zValidator("json", CapabilityDeclarationInput), async (c) => {
      const key = c.req.param("key") as CapabilityKey;
      if (!CAPABILITY_KEYS.includes(key)) throw new HTTPException(404, { message: "Neznámá schopnost" });
      const companyId = targetCompany(c, null, "risks:write");
      const v = c.req.valid("json");
      const row = { status: v.status, product: v.product ?? null, note: v.note ?? null, url: v.url ?? null, validUntil: v.validUntil ?? null, declaredById: currentUser(c).id, updatedAt: new Date() };
      await db
        .insert(capabilityDeclarations)
        .values({ ...row, companyId, key })
        .onConflictDoUpdate({ target: [capabilityDeclarations.companyId, capabilityDeclarations.key], set: row });
      await audit(db, { c, user: currentUser(c), action: "risk.capability_declared", entityType: "company", entityId: companyId, details: { key, status: v.status, product: v.product ?? null } });
      return c.json(await capabilityDtos(db, companyId, await measureCompany(db, companyId)));
    })
    .delete("/capabilities/:key", requirePerm("risks:write"), async (c) => {
      const companyId = targetCompany(c, null, "risks:write");
      await db.delete(capabilityDeclarations).where(and(eq(capabilityDeclarations.companyId, companyId), eq(capabilityDeclarations.key, c.req.param("key"))));
      await audit(db, { c, user: currentUser(c), action: "risk.capability_declaration_removed", entityType: "company", entityId: companyId, details: { key: c.req.param("key") } });
      return c.json(await capabilityDtos(db, companyId, await measureCompany(db, companyId)));
    })
    .get("/detection", requirePerm("risks:read"), async (c) => {
      const companyId = targetCompany(c, c.req.query("companyId") ?? null);
      return c.json(await detectionFor(db, companyId));
    })
    .put("/detection/:technique", requirePerm("risks:write"), zValidator("json", DetectionDeclarationInput), async (c) => {
      const technique = c.req.param("technique");
      if (!scenarioTechniques().includes(technique)) throw new HTTPException(404, { message: "Technika není v rozsahu scénářů" });
      const companyId = targetCompany(c, null, "risks:write");
      const v = c.req.valid("json");
      const row = { source: v.source, note: v.note ?? null, declaredById: currentUser(c).id, updatedAt: new Date() };
      await db.insert(detectionDeclarations).values({ ...row, companyId, technique }).onConflictDoUpdate({ target: [detectionDeclarations.companyId, detectionDeclarations.technique], set: row });
      await audit(db, { c, user: currentUser(c), action: "risk.detection_declared", entityType: "company", entityId: companyId, details: { technique, source: v.source } });
      return c.json(await detectionFor(db, companyId));
    })
    .delete("/detection/:technique", requirePerm("risks:write"), async (c) => {
      const companyId = targetCompany(c, null, "risks:write");
      await db.delete(detectionDeclarations).where(and(eq(detectionDeclarations.companyId, companyId), eq(detectionDeclarations.technique, c.req.param("technique"))));
      await audit(db, { c, user: currentUser(c), action: "risk.detection_declaration_removed", entityType: "company", entityId: companyId, details: { technique: c.req.param("technique") } });
      return c.json(await detectionFor(db, companyId));
    })
    .get("/coverage", requirePerm("risks:read"), async (c) => {
      const companyId = targetCompany(c, c.req.query("companyId") ?? null);
      return c.json(await threatCoverage(db, companyId));
    })
    .put("/coverage/:assetId/:catalogId", requirePerm("risks:write"), zValidator("json", ThreatAssessmentInput), async (c) => {
      const { assetId, catalogId } = c.req.param();
      const [a] = await db.select({ id: assets.id, companyId: assets.companyId, assetClass: assets.assetClass }).from(assets).where(eq(assets.id, assetId));
      if (!a) throw new HTTPException(404, { message: "Aktivum nenalezeno" });
      assertScope(c, a.companyId, "Aktivum nenalezeno");
      if (!hasPermIn(c, "risks:write", a.companyId)) throw new HTTPException(403, { message: "Nedostatečné oprávnění" });
      if (a.assetClass !== "primary") throw new HTTPException(400, { message: "Pokrytí hrozeb se posuzuje u primárních aktiv." });
      const [t] = await db.select({ id: riskCatalog.id, kind: riskCatalog.kind }).from(riskCatalog).where(eq(riskCatalog.id, catalogId));
      if (!t || t.kind !== "threat") throw new HTTPException(404, { message: "Hrozba v katalogu nenalezena" });
      const v = c.req.valid("json");
      const row = { reason: v.reason, decidedById: currentUser(c).id, decidedAt: new Date() };
      await db
        .insert(threatAssessments)
        .values({ ...row, companyId: a.companyId, assetId, catalogId })
        .onConflictDoUpdate({ target: [threatAssessments.assetId, threatAssessments.catalogId], set: row });
      await audit(db, { c, user: currentUser(c), action: "risk.threat_not_relevant", entityType: "asset", entityId: assetId, details: { catalogId, reason: v.reason } });
      return c.json(await threatCoverage(db, a.companyId));
    })
    .delete("/coverage/:assetId/:catalogId", requirePerm("risks:write"), async (c) => {
      const { assetId, catalogId } = c.req.param();
      const [r] = await db.select({ companyId: threatAssessments.companyId }).from(threatAssessments).where(and(eq(threatAssessments.assetId, assetId), eq(threatAssessments.catalogId, catalogId)));
      if (!r) throw new HTTPException(404, { message: "Posouzení nenalezeno" });
      assertScope(c, r.companyId, "Posouzení nenalezeno");
      if (!hasPermIn(c, "risks:write", r.companyId)) throw new HTTPException(403, { message: "Nedostatečné oprávnění" });
      await db.delete(threatAssessments).where(and(eq(threatAssessments.assetId, assetId), eq(threatAssessments.catalogId, catalogId)));
      await audit(db, { c, user: currentUser(c), action: "risk.threat_not_relevant_removed", entityType: "asset", entityId: assetId, details: { catalogId } });
      return c.json(await threatCoverage(db, r.companyId));
    })
    .get("/", requirePerm("risks:read"), zValidator("query", z.object({ status: z.enum(["open", "all"]).default("open") })), async (c) => {
      const open = c.req.valid("query").status === "open";
      return c.json(await proposalDtos(and(inScope(c, riskScenarioProposals.companyId), open ? inArray(riskScenarioProposals.status, ["proposed"]) : undefined)));
    })
    .post("/generate", requirePerm("risks:write"), async (c) => {
      const companyId = targetCompany(c, null, "risks:write");
      const r = await generateProposals(db, companyId);
      await audit(db, { c, user: currentUser(c), action: "risk.scenarios_generated", entityType: "company", entityId: companyId, details: r });
      return c.json(r);
    })
    /** Přijetí návrhu = nové riziko přes POST /api/risks (stejné validace, audit a vazby). */
    .post("/:id/accept", requirePerm("risks:write"), zValidator("json", ScenarioAcceptInput), async (c) => {
      const p = await proposal(c, c.req.param("id"));
      if (p.status !== "proposed") throw new HTTPException(409, { message: "Návrh už byl rozhodnut." });
      const riskId = await acceptProposal(c, p, c.req.valid("json"));
      return c.json({ riskId, proposal: (await proposalDtos(eq(riskScenarioProposals.id, p.id)))[0] }, 201);
    })
    .post("/:id/decision", requirePerm("risks:write"), zValidator("json", ScenarioDecisionInput), async (c) => {
      const p = await proposal(c, c.req.param("id"));
      const v = c.req.valid("json");
      if (v.action === "reopen") {
        if (p.status !== "rejected") throw new HTTPException(409, { message: "Znovu otevřít lze jen zamítnutý návrh." });
        await db.update(riskScenarioProposals).set({ status: "proposed", reason: null, decidedById: null, decidedAt: null, decidedFingerprint: null, updatedAt: new Date() }).where(eq(riskScenarioProposals.id, p.id));
      } else {
        if (p.status !== "proposed") throw new HTTPException(409, { message: "Návrh už byl rozhodnut." });
        if (v.action === "link") {
          const [r] = await db.select({ id: risks.id, companyId: risks.companyId }).from(risks).where(eq(risks.id, v.riskId));
          if (!r || r.companyId !== p.companyId) throw new HTTPException(400, { message: "Riziko nepatří do společnosti návrhu." });
          await db.update(riskScenarioProposals).set({ status: "linked", riskId: r.id, reason: v.reason ?? null, ...decided(c, p.fingerprint) }).where(eq(riskScenarioProposals.id, p.id));
        } else await db.update(riskScenarioProposals).set({ status: "rejected", reason: v.reason, ...decided(c, p.fingerprint) }).where(eq(riskScenarioProposals.id, p.id));
      }
      await audit(db, { c, user: currentUser(c), action: `risk.scenario_${v.action === "link" ? "linked" : v.action === "reject" ? "rejected" : "reopened"}`, entityType: "company", entityId: p.companyId, details: { proposalId: p.id, template: p.templateKey, assetId: p.primaryAssetId, ...(v.action === "link" ? { riskId: v.riskId } : {}), ...(v.action === "reject" ? { reason: v.reason } : {}) } });
      return c.json((await proposalDtos(eq(riskScenarioProposals.id, p.id)))[0]);
    });
}
