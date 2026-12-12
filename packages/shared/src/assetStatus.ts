import type { RiskLevel } from "./risk";
import type { VulnPriority } from "./vulnIntel";
import { isNetworkedAsset, isTechnicalAsset } from "./asset";

/**
 * Souhrn stavu aktiva pro kartu aktiva (v1.188, ADR-275): agent, hardening, zranitelnosti s detailem KEV
 * a souvisejícími alerty SOC, incidenty, rizikovost a úplnost záznamu na jednom místě.
 * Oddíl je `null`, když k němu aktivum nemá data nebo uživatel nemá oprávnění – dlaždice se pak nezobrazí.
 */
export type StatusTone = "green" | "amber" | "red" | "slate";

export interface AssetStatusAgentDto {
  /** Agent CONTIX (sběr inventáře a hardeningu). */
  contix: { version: string; lastSeenAt: string | null; online: boolean; approved: boolean } | null;
  /** Agent Wazuhu podle posledního načtení z konektoru. */
  wazuh: { agentId: string; status: string | null; version: string | null; lastKeepAlive: string | null } | null;
  /** Další zdroje dat (Action1, sken sítě…) s časem poslední synchronizace. */
  sources: { sourceType: string; lastSyncedAt: string | null }[];
  /** Poslední inventář serveru (agent nebo sběrač). */
  inventoryAt: string | null;
  /**
   * Všechny zdroje, ze kterých o aktivu CONTIX ví (v1.188.2): agent CONTIX (a koncentrátor, přes který hlásí),
   * sběrač inventáře, Wazuh, Action1, sken sítě… `ok` = zdroj se hlásí včas (null = bez průběžného hlášení).
   */
  feeds: AssetStatusFeedDto[];
  tone: StatusTone;
}

export interface AssetStatusFeedDto {
  kind: "agent" | "collector" | "wazuh" | "action1" | "network_scan" | "ad" | "netbox" | "other";
  /** Název připojení (koncentrátor / sběrač / konektor), u agenta koncentrátor, přes který hlásí. */
  connection: string | null;
  /** Verze agenta, stav agenta Wazuhu… */
  detail: string | null;
  at: string | null;
  ok: boolean | null;
  /** Odkaz na detail serveru v Discovery (inventář sběrače / agenta). */
  hostId: string | null;
}

export interface AssetStatusHardeningDto {
  hostId: string;
  /** null = inventář nemá data kontrol (sběrač bez agenta CONTIX 0.3+). */
  score: number | null;
  pass: number;
  fail: number;
  /** Nesplněné kontroly, nejzávažnější první (nejvýš 5). */
  failed: { id: string; title: string; sev: "high" | "medium" | "low" }[];
  tone: StatusTone;
}

export interface AssetStatusAlertDto {
  id: string;
  title: string;
  ruleLevel: number;
  count: number;
  lastSeen: string;
  status: string;
  mitreIds: string[];
  /** Alert byl vyhodnocen jako pokus o zneužití zranitelnosti (shoda CVE nebo technika zneužití). */
  exploit: boolean;
}

export interface AssetStatusKevDto {
  cveId: string;
  packageName: string | null;
  packageVersion: string | null;
  endpoint: string | null;
  severity: string;
  epss: number | null;
  due: string | null;
  overdue: boolean;
  name: string | null;
  vendor: string | null;
  product: string | null;
  description: string | null;
  action: string | null;
  cwes: string[];
  ransomware: boolean;
  dateAdded: string | null;
  kevDueDate: string | null;
  /** Alerty SOC na tomto aktivu, které se k CVE vztahují (null = bez oprávnění k SOC). */
  alerts: AssetStatusAlertDto[] | null;
}

export interface AssetStatusVulnsDto {
  /** Otevřené se známou závažností (stejně jako počty na aktivu a v seznamu). */
  open: number;
  /** Otevřené, které zdroj ještě nevyhodnotil (Wazuh „Pending evaluation“, závažnost neznámá). */
  pending: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  kev: number;
  ransomware: number;
  overdue: number;
  maxEpss: number | null;
  byPriority: Record<VulnPriority, number>;
  /** Nejdůležitější otevřené (KEV vždy první), nejvýš 5. */
  top: { id: string; cveId: string; severity: string; priority: VulnPriority; packageName: string | null; kev: boolean; epss: number | null; overdue: boolean }[];
  kevItems: AssetStatusKevDto[];
  /** Pokusy o zneužití zranitelností tohoto aktiva zachycené SOC za 90 dní (null = bez oprávnění). */
  exploitAlerts: number | null;
  tone: StatusTone;
}

export interface AssetStatusIncidentsDto {
  open: number;
  last12m: number;
  items: { id: string; code: string | null; title: string; status: string; kind: string; detectedAt: string }[];
  tone: StatusTone;
}

export interface AssetStatusRisksDto {
  count: number;
  worst: RiskLevel | null;
  worstResidual: RiskLevel | null;
  overAppetite: number;
  items: { id: string; code: string | null; name: string; level: RiskLevel | null; residualLevel: RiskLevel | null; acceptable: boolean | null; tier: string | null }[];
  tone: StatusTone;
}

export interface AssetStatusFindingsDto {
  open: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  /** Nejzávažnější otevřené nálezy (nejvýš 5): konfigurace serveru ze sběrače a bezpečnostní testy. */
  items: { kind: "host" | "test"; id: string; code: string; subject: string | null; title: string | null; severity: string; hostId: string | null; runId: string | null; lastSeenAt: string }[];
  /** Počet nálezů bezpečnostních testů (null = bez oprávnění). */
  tests: number | null;
  host: number;
  tone: StatusTone;
}

export type AssetRecordGap = "owner" | "techOwner" | "cia" | "zone" | "location" | "description" | "scope" | "risks" | "docs";

export interface AssetStatusGovernanceDto {
  gaps: AssetRecordGap[];
  /** Podíl vyplněných položek záznamu (0–100). */
  completeness: number;
  docs: { count: number; overdueReview: number; draft: number } | null;
  tasks: { open: number; overdue: number } | null;
  tone: StatusTone;
}

export interface AssetStatusDto {
  assetId: string;
  agent: AssetStatusAgentDto | null;
  hardening: AssetStatusHardeningDto[];
  vulns: AssetStatusVulnsDto | null;
  findings: AssetStatusFindingsDto | null;
  incidents: AssetStatusIncidentsDto | null;
  risks: AssetStatusRisksDto | null;
  governance: AssetStatusGovernanceDto;
}

/** Agent se považuje za online, pokud se ozval za posledních 24 hodin. */
export const AGENT_ONLINE_MS = 24 * 3600_000;
/** Sběrač / inventář je aktuální, pokud přišel za posledních 48 hodin (sběr bývá denně). */
export const FEED_FRESH_MS = 48 * 3600_000;

export interface RecordGapInput {
  assetType: string;
  assetClass: "primary" | "supporting";
  description: string | null;
  location: string | null;
  ownerUserId: string | null;
  ownerName: string | null;
  ownerUnitId: string | null;
  technicalOwnerUserId: string | null;
  confidentiality: number | null;
  integrity: number | null;
  availability: number | null;
  zoneId: string | null;
  scopeState: string | null;
  riskCount: number | null;
  docCount: number | null;
}

/**
 * Chybějící položky záznamu aktiva. Posuzuje se jen to, co pro daný druh aktiva dává smysl:
 * technický vlastník a lokalita u techniky, zóna u síťových zařízení, CIA, rozsah a rizika u primárních aktiv.
 * `riskCount` / `docCount` = null → uživatel nevidí rizika / dokumentaci, položka se nehodnotí.
 */
export function assetRecordGaps(a: RecordGapInput): { gaps: AssetRecordGap[]; completeness: number } {
  const tech = isTechnicalAsset(a.assetType);
  const net = isNetworkedAsset(a.assetType);
  const primary = a.assetClass === "primary";
  const checks: [AssetRecordGap, boolean | null][] = [
    ["owner", !!(a.ownerUserId || a.ownerName || a.ownerUnitId)],
    ["techOwner", tech ? !!a.technicalOwnerUserId : null],
    ["cia", primary ? a.confidentiality != null && a.integrity != null && a.availability != null : null],
    ["zone", net ? !!a.zoneId : null],
    ["location", tech && !net ? !!a.location?.trim() : null],
    ["description", !!a.description?.trim()],
    ["scope", primary ? !!a.scopeState && a.scopeState !== "unassessed" : null],
    ["risks", primary && a.riskCount != null ? a.riskCount > 0 : null],
    ["docs", primary && a.docCount != null ? a.docCount > 0 : null],
  ];
  const judged = checks.filter(([, ok]) => ok !== null);
  const gaps = judged.filter(([, ok]) => !ok).map(([k]) => k);
  return { gaps, completeness: judged.length ? Math.round(((judged.length - gaps.length) / judged.length) * 100) : 100 };
}

/** Barva dlaždic – jedno místo pro pravidla, aby se dala otestovat. */
export const statusTone = {
  /** `ok` jednotlivých zdrojů: všechny včas zelená, část oranžová, žádný červená, bez průběžných zdrojů šedá. */
  feeds(oks: (boolean | null)[]): StatusTone {
    const vals = oks.filter((x): x is boolean => x !== null);
    if (!vals.length) return "slate";
    return vals.every(Boolean) ? "green" : vals.some(Boolean) ? "amber" : "red";
  },
  findings(f: { critical: number; high: number; medium: number }): StatusTone {
    return f.critical + f.high > 0 ? "red" : f.medium > 0 ? "amber" : "green";
  },
  agent(a: { contixOnline: boolean | null; wazuhStatus: string | null }): StatusTone {
    const vals = [a.contixOnline == null ? null : a.contixOnline, a.wazuhStatus == null ? null : a.wazuhStatus === "active"].filter((x): x is boolean => x !== null);
    if (!vals.length) return "slate";
    return vals.every(Boolean) ? "green" : vals.some(Boolean) ? "amber" : "red";
  },
  hardening(score: number | null): StatusTone {
    return score == null ? "slate" : score >= 85 ? "green" : score >= 65 ? "amber" : "red";
  },
  vulns(v: { open: number; kev: number; critical: number; high: number; overdue: number; exploitAlerts: number | null }): StatusTone {
    if (v.kev > 0 || v.critical > 0 || (v.exploitAlerts ?? 0) > 0) return "red";
    if (v.high > 0 || v.overdue > 0) return "amber";
    return "green";
  },
  incidents(open: number, last12m: number): StatusTone {
    return open > 0 ? "red" : last12m > 0 ? "amber" : "green";
  },
  risks(r: { count: number; worst: RiskLevel | null; overAppetite: number }): StatusTone {
    if (!r.count) return "slate";
    if (r.overAppetite > 0 || r.worst === "critical") return "red";
    if (r.worst === "high") return "amber";
    return "green";
  },
  governance(completeness: number, overdue: number): StatusTone {
    if (completeness < 60) return "red";
    if (completeness < 100 || overdue > 0) return "amber";
    return "green";
  },
};
