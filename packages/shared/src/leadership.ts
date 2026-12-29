import { z } from "zod";
import type { ManagementReport } from "./reports";

/* ============================================================
 * Přehled pro vedení (v1.224, ADR-296) a měsíční prohlášení vedení (v1.234, ADR-306).
 * Prohlášení = neměnný měsíční stav (zpráva pro vedení za posledních 30 dní v den vzniku) a potvrzení
 * statutárů, že se se stavem seznámili – průběžný důkaz o zapojení vedení (odpovědnost podle zákona 264/2025).
 * ============================================================ */

export type PlainTone = "ok" | "warn" | "bad" | "none";

export interface PlainItem {
  key: "compliance" | "risks" | "incidents" | "plan" | "audits" | "obligations";
  tone: PlainTone;
  state: "ok" | "warn" | "bad" | "none";
  params: Record<string, string>;
  link: string | null;
}

/** Shrnutí lidskou řečí z dat zprávy pro vedení (stejné prahy jako ukazatele zprávy). */
export function plainItems(r: ManagementReport): PlainItem[] {
  const out: PlainItem[] = [];
  const c = r.compliance[0];
  if (c) {
    const s = Math.round(c.score);
    out.push({ key: "compliance", tone: s >= 80 ? "ok" : s >= 50 ? "warn" : "bad", state: s >= 80 ? "ok" : s >= 50 ? "warn" : "bad", params: { pct: String(s), fw: c.name, gaps: String(c.nonCompliant + c.notAssessed) }, link: "/compliance-path" });
  } else out.push({ key: "compliance", tone: "none", state: "none", params: {}, link: "/compliance-path" });
  if (r.risks) {
    const bad = r.risks.unacceptable;
    const untreated = r.risks.untreated;
    out.push({ key: "risks", tone: bad ? "bad" : untreated ? "warn" : "ok", state: bad ? "bad" : untreated ? "warn" : "ok", params: { n: String(bad), u: String(untreated), total: String(r.risks.total) }, link: "/risks" });
  }
  if (r.incidents) {
    const sig = r.incidents.significant;
    const over = r.incidents.overdueReports;
    out.push({ key: "incidents", tone: over ? "bad" : sig ? "warn" : "ok", state: over ? "bad" : sig ? "warn" : "ok", params: { sig: String(sig), over: String(over), all: String(r.incidents.events + r.incidents.incidents) }, link: "/incidents" });
  }
  if (r.plan) out.push({ key: "plan", tone: r.plan.overdue ? "warn" : "ok", state: r.plan.overdue ? "warn" : "ok", params: { over: String(r.plan.overdue), open: String(r.plan.open) }, link: "/risks" });
  if (r.audits) out.push({ key: "audits", tone: r.audits.overdueFindings ? "warn" : "ok", state: r.audits.overdueFindings ? "warn" : "ok", params: { over: String(r.audits.overdueFindings), open: String(r.audits.openFindings) }, link: "/audits" });
  out.push({ key: "obligations", tone: r.obligations.overdue ? "warn" : "ok", state: r.obligations.overdue ? "warn" : "ok", params: { over: String(r.obligations.overdue), soon: String(r.obligations.soon) }, link: null });
  return out;
}

export const LeadershipAckInput = z.object({ note: z.string().trim().max(2000).optional() });
export type LeadershipAckInput = z.input<typeof LeadershipAckInput>;

export interface LeadershipAck {
  userId: string;
  name: string;
  roles: string[];
  at: string;
  note: string | null;
}

export interface LeadershipStatementListItem {
  id: string;
  companyId: string;
  /** YYYY-MM */
  period: string;
  createdAt: string;
  acks: LeadershipAck[];
  acknowledgedByMe: boolean;
  /** Souhrn tónů (kolik oblastí v pořádku / pozor / špatně) pro archiv. */
  tones: Record<PlainTone, number>;
}

export interface LeadershipStatementDto extends LeadershipStatementListItem {
  report: ManagementReport;
}

/** Měsíc ve tvaru YYYY-MM (UTC). */
export const statementPeriod = (d: Date) => d.toISOString().slice(0, 7);
