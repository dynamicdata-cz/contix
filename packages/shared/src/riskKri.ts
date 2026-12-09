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
    /** Zdroj hodnot (v1.174): ručně nebo z dat CONTIX. */
    source: z.string().max(40).default("manual"),
  })
  .refine((k) => k.source === "manual" || (k.source.startsWith("contix:") && k.source.slice(7) in RISK_KRI_AUTO), { message: "Neznámý zdroj ukazatele", path: ["source"] })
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
  /** manual | contix:<klíč> (v1.174). */
  source: string;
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

/* ============================================================
 * Ukazatele z dat CONTIX (v1.174, ADR-261): hodnotu počítá CONTIX z profilu schopností (agenti, identity,
 * zranitelnosti, zóny, sběr logů, obnova, dodavatelé) jednou denně a na požádání. Zdroj = `contix:<klíč>`.
 * ============================================================ */
export const RISK_KRI_AUTO = {
  edr_missing: { capability: "edr", metric: "endpoints_covered", mode: "missing_pct", unit: "%", label: "Koncová zařízení bez EDR" },
  mfa_missing: { capability: "mfa", metric: "users_mfa", mode: "missing_pct", unit: "%", label: "Uživatelské účty bez MFA" },
  privileged_no_mfa: { capability: "privileged_access", metric: "privileged_no_mfa", mode: "value", unit: "účtů", label: "Privilegované účty bez MFA" },
  kev_exposed: { capability: "vuln_mgmt", metric: "kev_exposed_assets", mode: "value", unit: "aktiv", label: "Aktiva se zneužívanou zranitelností (KEV)" },
  patch_overdue: { capability: "vuln_mgmt", metric: "overdue_assets", mode: "value", unit: "aktiv", label: "Aktiva se zranitelností po termínu opravy" },
  eol_assets: { capability: "vuln_mgmt", metric: "eol_assets", mode: "value", unit: "aktiv", label: "Aktiva s nepodporovaným systémem" },
  unmanaged_devices: { capability: "segmentation", metric: "unmanaged_devices", mode: "value", unit: "zařízení", label: "Neevidovaná zařízení v síti" },
  uncontrolled_flows: { capability: "network_filtering", metric: "flows_controlled", mode: "missing_count", unit: "vazeb", label: "Rizikové vazby mezi zónami bez firewallu" },
  infra_unlogged: { capability: "detection", metric: "infra_logged", mode: "missing_pct", unit: "%", label: "Servery a síťová zařízení bez sběru logů" },
  restore_untested: { capability: "backup_recovery", metric: "processes_restore_tested", mode: "missing_pct", unit: "%", label: "Kritické procesy bez otestované obnovy" },
  suppliers_unassured: { capability: "supplier_assurance", metric: "suppliers_assured", mode: "missing_pct", unit: "%", label: "Významní dodavatelé bez ověření" },
} as const satisfies Record<string, { capability: string; metric: string; mode: "value" | "missing_pct" | "missing_count"; unit: string; label: string }>;
export type RiskKriAutoKey = keyof typeof RISK_KRI_AUTO;
export const RISK_KRI_AUTO_KEYS = Object.keys(RISK_KRI_AUTO) as RiskKriAutoKey[];
/** Zdroj ukazatele: ručně (i import CSV / API) nebo automaticky z dat CONTIX. */
export const RISK_KRI_SOURCES = ["manual", ...RISK_KRI_AUTO_KEYS.map((k) => `contix:${k}` as const)] as const;
export type RiskKriSource = (typeof RISK_KRI_SOURCES)[number];
export const autoKeyOf = (source: string): RiskKriAutoKey | null => (source.startsWith("contix:") && source.slice(7) in RISK_KRI_AUTO ? (source.slice(7) as RiskKriAutoKey) : null);

/** Hodnota automatického ukazatele z metriky schopnosti; null = bez dat (nic se nezapíše). */
export function autoKriValue(key: RiskKriAutoKey, metrics: { key: string; value: number; total?: number | null }[] | undefined): number | null {
  const def = RISK_KRI_AUTO[key];
  const m = metrics?.find((x) => x.key === def.metric);
  if (!m) return null;
  if (def.mode === "value") return m.value;
  if (m.total == null || m.total <= 0) return null;
  const missing = Math.max(0, m.total - m.value);
  return def.mode === "missing_count" ? missing : Math.round((missing / m.total) * 1000) / 10;
}

export const RiskKriImportInput = z.object({ csv: z.string().min(1).max(200_000) });
export interface RiskKriImportResult {
  imported: number;
  skipped: { line: number; reason: string }[];
  kri: RiskKriDto;
}

/** Řádky CSV: datum;hodnota;poznámka (oddělovač ; , nebo tabulátor, datum 2026-12-08 nebo 8. 12. 2026, desetinná čárka). */
export function parseKriCsv(csv: string, today: string): { rows: { line: number; measuredAt: string; value: number; note: string | null }[]; skipped: { line: number; reason: string }[] } {
  const rows: { line: number; measuredAt: string; value: number; note: string | null }[] = [];
  const skipped: { line: number; reason: string }[] = [];
  csv.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    if (!raw.trim()) return;
    const cells = (raw.includes(";") ? raw.split(";") : raw.includes("\t") ? raw.split("\t") : raw.split(",")).map((c) => c.trim().replace(/^"|"$/g, ""));
    const d = cells[0] ?? "";
    let iso: string | null = null;
    const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
    const m2 = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/.exec(d);
    if (m1) iso = d;
    else if (m2) iso = `${m2[3]}-${m2[2]!.padStart(2, "0")}-${m2[1]!.padStart(2, "0")}`;
    if (!iso || Number.isNaN(Date.parse(`${iso}T00:00:00Z`))) {
      // hlavička (datum;hodnota) se tiše přeskočí
      if (line === 1 && !/\d/.test(d)) return;
      skipped.push({ line, reason: "Neplatné datum" });
      return;
    }
    if (iso > today) return void skipped.push({ line, reason: "Datum měření nesmí být v budoucnosti" });
    const v = Number((cells[1] ?? "").replace(/\s/g, "").replace(",", "."));
    if (!cells[1] || !Number.isFinite(v)) return void skipped.push({ line, reason: "Neplatná hodnota" });
    rows.push({ line, measuredAt: iso, value: v, note: cells.slice(2).join(" ").trim().slice(0, 1000) || null });
  });
  return { rows: rows.slice(0, 2000), skipped };
}

/* ============================================================
 * Doporučené ukazatele (v1.186, ADR-273): automatické KRI ze schopností scénářů rizika s výchozími prahy.
 * ============================================================ */
export const RISK_KRI_SUGGEST: Record<RiskKriAutoKey, { warn: number; alert: number }> = {
  edr_missing: { warn: 5, alert: 15 },
  mfa_missing: { warn: 5, alert: 20 },
  privileged_no_mfa: { warn: 1, alert: 3 },
  kev_exposed: { warn: 1, alert: 3 },
  patch_overdue: { warn: 1, alert: 10 },
  eol_assets: { warn: 1, alert: 5 },
  unmanaged_devices: { warn: 1, alert: 10 },
  uncontrolled_flows: { warn: 1, alert: 5 },
  infra_unlogged: { warn: 10, alert: 30 },
  restore_untested: { warn: 20, alert: 50 },
  suppliers_unassured: { warn: 20, alert: 50 },
};

export interface RiskKriSuggestionDto {
  key: RiskKriAutoKey;
  label: string;
  unit: string;
  capability: string;
  warn: number;
  alert: number;
  /** Dnešní hodnota z dat (null = bez dat). */
  current: number | null;
}

/** Návrh hodnoty KRI pro založení – stejný tvar jako ruční zadání. */
export const kriFromSuggestion = (s: RiskKriSuggestionDto) => ({ name: s.label, unit: s.unit, direction: "max" as const, warn: s.warn, alert: s.alert, frequency: "monthly" as const, source: `contix:${s.key}` });
