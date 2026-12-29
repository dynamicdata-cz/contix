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

/* ---------- anonymní srovnání klientů (v1.237, ADR-309) ---------- */

/** Ukazatele srovnání; `higher` = vyšší hodnota je lepší. */
export const CONSULTANT_BENCH_METRICS = [
  { key: "compliance", label: "Míra shody hlavního rámce", unit: "%", higher: true },
  { key: "maturity", label: "Stávající zralost", unit: "", higher: true },
  { key: "overdue", label: "Povinnosti po termínu", unit: "", higher: false },
  { key: "untreatedRisks", label: "Neošetřená rizika (podíl)", unit: "%", higher: false },
  { key: "planOverdue", label: "Úkoly plánu po termínu", unit: "", higher: false },
  { key: "incidentReports", label: "Hlášení incidentů po lhůtě", unit: "", higher: false },
] as const;
export type ConsultantBenchKey = (typeof CONSULTANT_BENCH_METRICS)[number]["key"];
/** Nejmenší počet srovnatelných společností – při menším počtu by šlo poznat konkrétního klienta. */
export const CONSULTANT_BENCH_MIN_PEERS = 3;

export interface ConsultantBenchMetric {
  key: ConsultantBenchKey;
  value: number | null;
  /** Počet srovnatelných společností s hodnotou ukazatele. */
  peers: number;
  median: number | null;
  p25: number | null;
  p75: number | null;
  /** Podíl srovnatelných společností, kterým je společnost lepší (0–100); null = málo dat. */
  betterThan: number | null;
}

export interface ConsultantBenchCompany {
  name: string;
  profile: string | null;
  /** Skupina srovnání: stejný profil, všichni klienti, nebo nedostatek dat. */
  group: "profile" | "all" | null;
  peers: number;
  metrics: ConsultantBenchMetric[];
}

export interface ConsultantBenchmark {
  client: string;
  generatedAt: string;
  reportAt: string | null;
  /** Počet klientů a společností, ze kterých srovnání vychází (bez názvů). */
  basis: { clients: number; companies: number };
  companies: ConsultantBenchCompany[];
}

const round1 = (v: number) => Math.round(v * 10) / 10;

export function benchValue(c: ConsultantCompanySummary, key: ConsultantBenchKey): number | null {
  switch (key) {
    case "compliance":
      return c.compliance;
    case "maturity":
      return c.maturity?.current ?? null;
    case "overdue":
      return c.obligations.overdue;
    case "untreatedRisks":
      return c.risks && c.risks.total > 0 ? round1((c.risks.untreated / c.risks.total) * 100) : null;
    case "planOverdue":
      return c.plan ? c.plan.overdue : null;
    case "incidentReports":
      return c.incidents ? c.incidents.overdueReports : null;
  }
}

/** Kvantil s lineární interpolací (q 0–1) ze seřazených hodnot. */
export function benchQuantile(sorted: number[], q: number): number | null {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return round1(sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo));
}

const profileKey = (p: string | null) => (p ?? "").trim().toLocaleLowerCase("cs");

/**
 * Anonymní srovnání společností jednoho klienta s ostatními klienty. Srovnává se se společnostmi
 * stejného profilu u JINÝCH klientů; je-li jich méně než CONSULTANT_BENCH_MIN_PEERS, se všemi ostatními klienty,
 * a ani tak ne, srovnání se nevytvoří. Výstup neobsahuje názvy ostatních klientů ani jejich společností.
 */
export function buildConsultantBenchmark(
  client: { id: string; name: string; report: ConsultantReport | null },
  others: { id: string; report: ConsultantReport | null }[],
  now = new Date(),
): ConsultantBenchmark {
  const pool = others.filter((o) => o.id !== client.id && o.report).flatMap((o) => o.report!.companies);
  const clients = others.filter((o) => o.id !== client.id && o.report?.companies.length).length;
  const companies = (client.report?.companies ?? []).map((co): ConsultantBenchCompany => {
    const same = pool.filter((p) => profileKey(p.profile) === profileKey(co.profile) && profileKey(co.profile) !== "");
    const group: ConsultantBenchCompany["group"] = same.length >= CONSULTANT_BENCH_MIN_PEERS ? "profile" : pool.length >= CONSULTANT_BENCH_MIN_PEERS ? "all" : null;
    const peers = group === "profile" ? same : group === "all" ? pool : [];
    const metrics = CONSULTANT_BENCH_METRICS.map(({ key, higher }): ConsultantBenchMetric => {
      const value = benchValue(co, key);
      const vals = peers.map((p) => benchValue(p, key)).filter((x): x is number => x != null).sort((a, b) => a - b);
      if (vals.length < CONSULTANT_BENCH_MIN_PEERS) return { key, value, peers: vals.length, median: null, p25: null, p75: null, betterThan: null };
      const worse = value == null ? 0 : vals.filter((v) => (higher ? v < value : v > value)).length;
      const equal = value == null ? 0 : vals.filter((v) => v === value).length;
      return {
        key,
        value,
        peers: vals.length,
        median: benchQuantile(vals, 0.5),
        p25: benchQuantile(vals, 0.25),
        p75: benchQuantile(vals, 0.75),
        betterThan: value == null ? null : Math.round(((worse + equal / 2) / vals.length) * 100),
      };
    });
    return { name: co.name, profile: co.profile, group, peers: peers.length, metrics };
  });
  return { client: client.name, generatedAt: now.toISOString(), reportAt: client.report?.generatedAt ?? null, basis: { clients, companies: pool.length }, companies };
}
