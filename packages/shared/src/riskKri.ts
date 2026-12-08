/* ============================================================
 * Ukazatele rizika (KRI) u jednotlivých rizik (v1.170, ADR-257): např. fluktuace zaměstnanců, prostoje strojů.
 * Ke každému ukazateli se zapisují naměřené hodnoty; poslední hodnota v pásmu varování / překročení po posledním
 * hodnocení rizika je podnětem k přehodnocení (druh „kri“, ADR-058). Rozhoduje vlastník rizika.
 * Liší se od KRI apetitu (kri_settings) – ty jsou systémové metriky celé společnosti.
 * ============================================================ */
import { z } from "zod";

export const RISK_KRI_DIRECTIONS = ["max", "min"] as const;
export type RiskKriDirection = (typeof RISK_KRI_DIRECTIONS)[number];
export const RISK_KRI_FREQUENCIES = ["weekly", "monthly", "quarterly", "yearly"] as const;
export type RiskKriFrequency = (typeof RISK_KRI_FREQUENCIES)[number];
export const RISK_KRI_FREQ_DAYS: Record<RiskKriFrequency, number> = { weekly: 7, monthly: 31, quarterly: 92, yearly: 366 };
export const RISK_KRI_STATUSES = ["ok", "warn", "alert", "stale", "none"] as const;
export type RiskKriStatus = (typeof RISK_KRI_STATUSES)[number];

const num = z.number().finite();
export const RiskKriInput = z
  .object({
    name: z.string().trim().min(2).max(200),
    unit: z.string().trim().max(30).nullish(),
    /** max = vyšší hodnota je horší (fluktuace, prostoje), min = nižší je horší (dostupnost, plnění). */
    direction: z.enum(RISK_KRI_DIRECTIONS).default("max"),
    warn: num,
    alert: num,
    frequency: z.enum(RISK_KRI_FREQUENCIES).default("monthly"),
    note: z.string().trim().max(2000).nullish(),
  })
  .refine((k) => (k.direction === "max" ? k.warn <= k.alert : k.warn >= k.alert), { message: "Práh varování musí předcházet prahu překročení", path: ["alert"] });
export type RiskKriInput = z.input<typeof RiskKriInput>;

export const RiskKriValueInput = z.object({
  measuredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  value: num,
  note: z.string().trim().max(1000).nullish(),
});
export type RiskKriValueInput = z.input<typeof RiskKriValueInput>;

export interface RiskKriValueDto {
  id: string;
  measuredAt: string;
  value: number;
  note: string | null;
  createdByName: string | null;
}

export interface RiskKriDto {
  id: string;
  riskId: string;
  name: string;
  unit: string | null;
  direction: RiskKriDirection;
  warn: number;
  alert: number;
  frequency: RiskKriFrequency;
  note: string | null;
  status: RiskKriStatus;
  /** Pásmo poslední hodnoty bez ohledu na stáří (ok / warn / alert), null = bez měření. */
  band: "ok" | "warn" | "alert" | null;
  last: RiskKriValueDto | null;
  /** Posledních až 24 hodnot od nejstarší (pro graf). */
  values: RiskKriValueDto[];
}

/** Pásmo hodnoty podle prahů a směru. */
export function riskKriBand(k: { direction: RiskKriDirection; warn: number; alert: number }, value: number): "ok" | "warn" | "alert" {
  const worse = (a: number, b: number) => (k.direction === "max" ? a >= b : a <= b);
  return worse(value, k.alert) ? "alert" : worse(value, k.warn) ? "warn" : "ok";
}

/** Stav ukazatele: překročení a varování mají přednost před neaktuálností (poslední měření starší než 1,5× perioda). */
export function riskKriStatus(k: { direction: RiskKriDirection; warn: number; alert: number; frequency: RiskKriFrequency }, last: { measuredAt: string; value: number } | null, now = new Date()): RiskKriStatus {
  if (!last) return "none";
  const band = riskKriBand(k, last.value);
  if (band !== "ok") return band;
  const age = (now.getTime() - new Date(`${last.measuredAt}T00:00:00Z`).getTime()) / 86_400_000;
  return age > RISK_KRI_FREQ_DAYS[k.frequency] * 1.5 ? "stale" : "ok";
}

const ORDER: RiskKriStatus[] = ["none", "ok", "stale", "warn", "alert"];
/** Nejhorší stav ze seznamu (alert > warn > stale > ok > none). */
export const worstRiskKriStatus = (xs: RiskKriStatus[]): RiskKriStatus | null => (xs.length ? xs.reduce((m, s) => (ORDER.indexOf(s) > ORDER.indexOf(m) ? s : m)) : null);
