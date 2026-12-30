/**
 * Rekapitulace stavu na Přehledu – „co hoří“ (v1.229, ADR-301).
 *
 * Čistá funkce nad daty, která Přehled už načítá (souhrn Přehledu, technické karty, zranitelnosti, rizika,
 * varování NÚKIB, Moje práce). Každý vstup je null, když ho uživatel nevidí (modul vypnutý, chybí oprávnění) –
 * oblast se pak nehodnotí ani nepočítá mezi sledované. Nic nového se neukládá ani nenačítá.
 */
import type { DashboardDto, DashboardTechDto } from "./dashboard";
import type { MsgKey } from "./i18n";
import type { ObligationItem } from "./notifications";
import type { RiskSummaryDto } from "./risk";
import type { VulnSummaryDto } from "./vuln";

export type BriefingTone = "fire" | "warn";

export interface BriefingItem {
  /** oblast-položka, např. „soc-critical“ */
  key: string;
  tone: BriefingTone;
  n: number;
  /** i18n klíč s parametrem {n} */
  label: MsgKey;
  link: string;
}

export interface BriefingInput {
  dashboard?: DashboardDto | null;
  tech?: DashboardTechDto | null;
  vulns?: Pick<VulnSummaryDto, "kevOpen" | "overdue"> | null;
  risks?: Pick<RiskSummaryDto, "untreated" | "reviewDue"> | null;
  /** neposouzená varování NÚKIB (Informační servis); null = uživatel je nevidí */
  infoWarnings?: number | null;
  /** dodavatelé s aktivně zneužívanou zranitelností (v1.239); null = uživatel je nevidí */
  supplierThreats?: number | null;
  /** fronta Moje práce; null = uživatel nemá vlastní povinnosti */
  mine?: readonly Pick<ObligationItem, "urgency">[] | null;
}

export interface Briefing {
  items: BriefingItem[];
  fire: number;
  warn: number;
  /** Kolik oblastí bylo zkontrolováno. */
  checked: number;
  /** Zkontrolované oblasti bez nálezu (pro „ostatní jsou v pořádku“). */
  ok: number;
}

/** Sestaví rekapitulaci: nejdřív co hoří, pak co vyžaduje pozornost; v rámci tónu pořadí podle závažnosti. */
export function buildBriefing(i: BriefingInput): Briefing {
  const items: BriefingItem[] = [];
  let checked = 0;
  const add = (key: string, tone: BriefingTone, n: number | null | undefined, label: MsgKey, link: string) => {
    if (n && n > 0) items.push({ key, tone, n, label, link });
  };
  const d = i.dashboard;
  const tech = i.tech;

  if (i.mine) {
    checked++;
    add("mine-overdue", "fire", i.mine.filter((o) => o.urgency === "overdue").length, "brief.mineOverdue", "/my");
    add("mine-today", "warn", i.mine.filter((o) => o.urgency === "today").length, "brief.mineToday", "/my");
  }
  if (d?.incidents) {
    checked++;
    add("incidents-unassessed", "fire", d.incidents.unassessed, "brief.incidentsUnassessed", "/incidents");
    add("incidents-open", "warn", d.incidents.open, "brief.incidentsOpen", "/incidents");
  }
  if (tech?.soc) {
    checked++;
    add("soc-critical", "fire", tech.soc.bySeverity.critical, "brief.socCritical", "/soc");
    add("soc-sla", "fire", tech.soc.slaBreached, "brief.socSla", "/soc");
    add("soc-unassigned", "warn", tech.soc.unassigned, "brief.socUnassigned", "/soc");
  }
  if (i.infoWarnings != null) {
    checked++;
    add("nukib", "fire", i.infoWarnings, "brief.nukibWarnings", "/infoservice");
  }
  if (i.supplierThreats != null) {
    checked++;
    add("suppliers-threats", "fire", i.supplierThreats, "brief.supplierThreats", "/suppliers");
  }
  if (i.vulns) {
    checked++;
    add("vuln-kev", "fire", i.vulns.kevOpen, "brief.vulnKev", "/vulnerabilities");
    add("vuln-overdue", "warn", i.vulns.overdue, "brief.vulnOverdue", "/vulnerabilities");
  }
  if (d?.identity) {
    checked++;
    add("identity-critical", "fire", d.identity.critical, "brief.identityCritical", "/identity");
    add("identity-sources", "warn", d.identity.sourceErrors, "brief.identitySources", "/identity");
  }
  if (tech?.tls) {
    checked++;
    add("tls-expired", "fire", tech.tls.expired, "brief.tlsExpired", "/assets/certificates");
    add("tls-expiring", "warn", tech.tls.expiring, "brief.tlsExpiring", "/assets/certificates");
  }
  if (tech?.monitoring) {
    checked++;
    add("monitoring-critical", "fire", tech.monitoring.open.critical, "brief.monitoringCritical", "/findings");
  }
  if (tech?.ops) {
    checked++;
    add("ops-error", "fire", tech.ops.checks.filter((c) => c.level === "error").length, "brief.opsError", "/admin/ops");
    add("ops-warning", "warn", tech.ops.checks.filter((c) => c.level === "warning").length, "brief.opsWarning", "/admin/ops");
  }
  if (d?.audits) {
    checked++;
    add("audit-major", "fire", d.audits.major, "brief.auditMajor", "/audits");
    add("audit-overdue", "warn", d.audits.overdueFindings, "brief.auditOverdue", "/audits");
  }
  if (i.risks) {
    checked++;
    add("risks-untreated", "warn", i.risks.untreated, "brief.risksUntreated", "/risks");
    add("risks-review", "warn", i.risks.reviewDue, "brief.risksReview", "/risks");
  }
  if (d?.isms) {
    checked++;
    add("isms-changes", "warn", d.isms.significantOpen, "brief.ismsChanges", "/isms");
  }
  if (d?.gdpr) {
    checked++;
    add("gdpr-dpia", "warn", d.gdpr.dpiaMissing, "brief.gdprDpia", "/gdpr");
  }

  const fire = items.filter((x) => x.tone === "fire");
  const warn = items.filter((x) => x.tone === "warn");
  const areas = new Set(items.map((x) => x.key.split("-")[0]));
  return { items: [...fire, ...warn], fire: fire.length, warn: warn.length, checked, ok: Math.max(0, checked - areas.size) };
}

/** Pozdrav podle denní doby (hodina v místním čase). */
export function greetingKey(hour: number): MsgKey {
  if (hour < 5) return "brief.hello.evening";
  if (hour < 10) return "brief.hello.morning";
  if (hour < 18) return "brief.hello.day";
  return "brief.hello.evening";
}
