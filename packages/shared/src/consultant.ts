import { z } from "zod";

/* ============================================================
 * Konzultantský přehled (v1.124, ADR-215): instance zákazníka posílá jednou denně SOUHRN (jen počty a stav,
 * žádné názvy rizik, incidentů ani aktiv) do instance konzultanta. Odesílá se jen ven (zákazník nemusí
 * nic otevírat dovnitř), autentizace tokenem klienta, který vydá konzultant. Co se posílá, vidí správce
 * zákazníka v náhledu dřív, než odesílání zapne.
 * ============================================================ */

const n = z.number().int().min(0).max(1_000_000);
const pct = z.number().min(0).max(100);

export const ConsultantCompanySummary = z.object({
  name: z.string().trim().max(300),
  /** Režim / regulatorní profil (text). */
  profile: z.string().trim().max(200).nullable(),
  framework: z.string().trim().max(200).nullable(),
  /** Míra shody hlavního rámce (%). */
  compliance: pct.nullable(),
  maturity: z.object({ current: z.number().min(0).max(5).nullable(), target: z.number().min(0).max(5).nullable(), assessedOn: z.string().date() }).nullable(),
  obligations: z.object({ overdue: n, soon: n, byKind: z.record(z.string().max(60), n) }),
  risks: z.object({ total: n, unacceptable: n, untreated: n }).nullable(),
  plan: z.object({ open: n, overdue: n }).nullable(),
  incidents: z.object({ incidents: n, significant: n, overdueReports: n }).nullable(),
  evidence: z.object({ kept: n, empty: n, stale: n }).nullable(),
  /** Nejbližší termíny povinností – jen druh a datum. */
  nextDeadlines: z.array(z.object({ kind: z.string().max(60), due: z.string().date() })).max(10),
});
export type ConsultantCompanySummary = z.infer<typeof ConsultantCompanySummary>;

export const CONSULTANT_SCHEMA = 1 as const;
export const ConsultantReport = z.object({
  schema: z.literal(CONSULTANT_SCHEMA),
  instance: z.string().trim().max(300),
  version: z.string().trim().max(30),
  generatedAt: z.string().datetime({ offset: true }),
  companies: z.array(ConsultantCompanySummary).max(200),
});
export type ConsultantReport = z.infer<typeof ConsultantReport>;

/* ---------- strana konzultanta ---------- */

export const ConsultantClientInput = z.object({
  name: z.string().trim().min(1).max(200),
  note: z.string().trim().max(2000).optional().nullable(),
});
export type ConsultantClientInput = z.input<typeof ConsultantClientInput>;

export const CONSULTANT_STATES = ["ok", "attention", "late", "never", "revoked"] as const;
export type ConsultantState = (typeof CONSULTANT_STATES)[number];
export const CONSULTANT_STATE_LABELS: Record<ConsultantState, string> = {
  ok: "V pořádku",
  attention: "Vyžaduje pozornost",
  late: "Souhrn nepřišel",
  never: "Zatím bez souhrnu",
  revoked: "Odpojeno",
};
/** Po kolika dnech bez souhrnu je klient „souhrn nepřišel“. */
export const CONSULTANT_LATE_DAYS = 3;

export interface ConsultantClientDto {
  id: string;
  name: string;
  note: string | null;
  tokenPrefix: string;
  createdAt: string;
  lastReportAt: string | null;
  revokedAt: string | null;
  report: ConsultantReport | null;
  state: ConsultantState;
  /** Součty přes společnosti klienta (pro řazení a dlaždice). */
  totals: { overdue: number; soon: number; incidentsOverdue: number; compliance: number | null };
}

/** Bod vývoje klienta v čase (denní součet, v1.130). */
export interface ConsultantHistoryPoint {
  day: string;
  overdue: number;
  soon: number;
  incidentsOverdue: number;
  compliance: number | null;
  maturity: number | null;
}

/** Průměrná stávající zralost přes společnosti souhrnu. */
export function consultantMaturity(r: ConsultantReport | null): number | null {
  const v = (r?.companies ?? []).map((c) => c.maturity?.current).filter((x): x is number => typeof x === "number");
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
}

/** Součty souhrnu a stav klienta (počítá se při čtení). */
export function consultantTotals(r: ConsultantReport | null): ConsultantClientDto["totals"] {
  if (!r) return { overdue: 0, soon: 0, incidentsOverdue: 0, compliance: null };
  const cs = r.companies.map((c) => c.compliance).filter((x): x is number => x != null);
  return {
    overdue: r.companies.reduce((a, c) => a + c.obligations.overdue, 0),
    soon: r.companies.reduce((a, c) => a + c.obligations.soon, 0),
    incidentsOverdue: r.companies.reduce((a, c) => a + (c.incidents?.overdueReports ?? 0), 0),
    compliance: cs.length ? Math.round((cs.reduce((a, b) => a + b, 0) / cs.length) * 10) / 10 : null,
  };
}

export function consultantState(c: { revokedAt: string | null; lastReportAt: string | null; report: ConsultantReport | null }, now = new Date()): ConsultantState {
  if (c.revokedAt) return "revoked";
  if (!c.lastReportAt || !c.report) return "never";
  if (now.getTime() - new Date(c.lastReportAt).getTime() > CONSULTANT_LATE_DAYS * 86_400_000) return "late";
  const t = consultantTotals(c.report);
  return t.overdue > 0 || t.incidentsOverdue > 0 ? "attention" : "ok";
}

/* ---------- strana zákazníka (odesílání) ---------- */

export const ConsultantPushInput = z.object({
  enabled: z.boolean(),
  /** Adresa instance konzultanta, např. https://contix.konzultant.cz */
  url: z
    .string()
    .trim()
    .max(500)
    .refine((u) => u === "" || /^https?:\/\/[^\s/]+(\/[^\s]*)?$/i.test(u), { message: "Neplatná adresa" }),
  /** Token klienta od konzultanta; prázdné = ponechat uložený. */
  token: z.string().trim().max(200).optional(),
});
export type ConsultantPushInput = z.input<typeof ConsultantPushInput>;

export interface ConsultantPushDto {
  enabled: boolean;
  url: string;
  hasToken: boolean;
  lastPushAt: string | null;
  lastStatus: "ok" | "error" | null;
  lastError: string | null;
}

/** Prefix tokenu klienta (rozlišení od jiných tokenů CONTIXu). */
export const CONSULTANT_TOKEN_PREFIX = "cxc_";
