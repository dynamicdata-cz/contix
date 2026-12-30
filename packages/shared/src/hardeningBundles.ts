import { z } from "zod";
import { HARDENING_BY_ID, type HardeningCategory, type HardeningSeverity } from "./hardening";
import { SECTEST_TASK_DUE_DAYS } from "./securityTests";

/* ============================================================
 * Balíčky oprav hardeningu (v1.238, ADR-310): stejná nesplněná kontrola napříč servery = jedna změna,
 * úkol pro technického garanta (jeden úkol na garanta), automatické uzavření po ověření agentem
 * a měření doby od nálezu k opravě.
 * ============================================================ */

/** Váha závažnosti ve skóre hardeningu (stejná jako v summarizeHardening). */
export const HARDENING_WEIGHT: Record<HardeningSeverity, number> = { high: 3, medium: 2, low: 1 };
/** Lhůta opravy podle závažnosti (dny) – stejná jako u úkolů z nálezů serveru. */
export const HARDENING_FIX_SLA_DAYS: Record<HardeningSeverity, number> = { high: SECTEST_TASK_DUE_DAYS.high, medium: SECTEST_TASK_DUE_DAYS.medium, low: SECTEST_TASK_DUE_DAYS.low };
/** Období metrik opravy (dny). */
export const HARDENING_METRIC_DAYS = 90;

/** Otevřený nález hardeningu jednoho serveru (vstup seskupení). */
export interface HardeningBundleFindingRow {
  findingId: string;
  companyId: string;
  checkId: string;
  severity: HardeningSeverity;
  inventoryId: string;
  hostname: string;
  assetId: string | null;
  assetName: string | null;
  firstSeenAt: string;
  /** Součet vah ověřitelných kontrol serveru (pro odhad nárůstu skóre); null = neznámo. */
  hostMaxWeight: number | null;
  garantUserId: string | null;
  garantName: string | null;
  /** Otevřený balíček, do kterého nález patří. */
  bundleId: string | null;
}

export interface HardeningBundleHost {
  findingId: string;
  inventoryId: string;
  hostname: string;
  assetId: string | null;
  assetName: string | null;
  garantUserId: string | null;
  garantName: string | null;
  ageDays: number;
  /** Nárůst skóre serveru po opravě (body 0–100). */
  scoreGain: number | null;
  bundleId: string | null;
}

export interface HardeningBundleTask {
  bundleId: string;
  taskId: string | null;
  taskCode: string | null;
  taskStatus: string | null;
  assigneeName: string | null;
  dueDate: string | null;
  hosts: number;
  fixed: number;
}

export interface HardeningBundle {
  companyId: string;
  checkId: string;
  title: string;
  category: HardeningCategory | null;
  severity: HardeningSeverity;
  hosts: HardeningBundleHost[];
  /** Ztracené body napříč servery (váha × počet serverů) – podle toho se řadí. */
  weightLost: number;
  /** Průměrný nárůst skóre serveru po opravě. */
  avgScoreGain: number | null;
  oldestDays: number;
  /** Servery bez otevřeného balíčku (na ty lze vytvořit úkoly). */
  unbundled: number;
  tasks: HardeningBundleTask[];
}

const DAY = 86_400_000;
const daysBetween = (a: string, b: Date) => Math.max(0, Math.floor((b.getTime() - new Date(a).getTime()) / DAY));
const round1 = (v: number) => Math.round(v * 10) / 10;

/** Seskupí otevřené nálezy hardeningu podle společnosti a kontroly; řazeno podle ztracených bodů. */
export function groupHardeningFindings(rows: HardeningBundleFindingRow[], now = new Date()): HardeningBundle[] {
  const map = new Map<string, HardeningBundle>();
  for (const r of rows) {
    const key = `${r.companyId}\u0000${r.checkId}`;
    let b = map.get(key);
    if (!b) {
      const ch = HARDENING_BY_ID.get(r.checkId);
      b = { companyId: r.companyId, checkId: r.checkId, title: ch?.title.cs ?? r.checkId, category: ch?.cat ?? null, severity: ch?.sev ?? r.severity, hosts: [], weightLost: 0, avgScoreGain: null, oldestDays: 0, unbundled: 0, tasks: [] };
      map.set(key, b);
    }
    const w = HARDENING_WEIGHT[b.severity];
    const gain = r.hostMaxWeight && r.hostMaxWeight > 0 ? round1((w / r.hostMaxWeight) * 100) : null;
    const age = daysBetween(r.firstSeenAt, now);
    b.hosts.push({ findingId: r.findingId, inventoryId: r.inventoryId, hostname: r.hostname, assetId: r.assetId, assetName: r.assetName, garantUserId: r.garantUserId, garantName: r.garantName, ageDays: age, scoreGain: gain, bundleId: r.bundleId });
    b.weightLost += w;
    b.oldestDays = Math.max(b.oldestDays, age);
    if (!r.bundleId) b.unbundled++;
  }
  const out = [...map.values()];
  for (const b of out) {
    b.hosts.sort((x, y) => y.ageDays - x.ageDays || x.hostname.localeCompare(y.hostname, "cs"));
    const gains = b.hosts.map((h) => h.scoreGain).filter((g): g is number => g != null);
    b.avgScoreGain = gains.length ? round1(gains.reduce((s, g) => s + g, 0) / gains.length) : null;
  }
  return out.sort((a, b) => b.weightLost - a.weightLost || b.oldestDays - a.oldestDays || a.title.localeCompare(b.title, "cs"));
}

/** Rozdělení serverů balíčku podle technického garanta – jeden úkol na garanta (servery bez garanta zvlášť). */
export function splitByGarant<T extends { garantUserId: string | null }>(hosts: T[]): { garantUserId: string | null; hosts: T[] }[] {
  const m = new Map<string | null, T[]>();
  for (const h of hosts) {
    const k = h.garantUserId ?? null;
    m.set(k, [...(m.get(k) ?? []), h]);
  }
  return [...m.entries()].map(([garantUserId, hs]) => ({ garantUserId, hosts: hs })).sort((a, b) => (a.garantUserId === null ? 1 : 0) - (b.garantUserId === null ? 1 : 0) || b.hosts.length - a.hosts.length);
}

/** Nález pro metriky opravy. */
export interface HardeningFixRow {
  severity: HardeningSeverity;
  status: string;
  firstSeenAt: string;
  fixedAt: string | null;
}

export interface HardeningFixMetrics {
  days: number;
  open: number;
  /** Otevřené nálezy po lhůtě podle závažnosti. */
  openOverdue: number;
  fixed: number;
  /** Medián doby od nálezu k opravě (dny) u nálezů opravených v období. */
  medianDays: number | null;
  /** Podíl opravených v lhůtě (0–100). */
  withinSlaPct: number | null;
  bySeverity: Record<HardeningSeverity, { fixed: number; medianDays: number | null }>;
}

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : round1((s[m - 1]! + s[m]!) / 2);
};

/** Metriky opravy hardeningu: medián doby, podíl v lhůtě, otevřené po lhůtě. */
export function hardeningFixMetrics(rows: HardeningFixRow[], now = new Date(), days = HARDENING_METRIC_DAYS): HardeningFixMetrics {
  const since = now.getTime() - days * DAY;
  const fixed = rows.filter((r) => r.status === "fixed" && r.fixedAt && new Date(r.fixedAt).getTime() >= since);
  const dur = (r: HardeningFixRow) => Math.max(0, (new Date(r.fixedAt!).getTime() - new Date(r.firstSeenAt).getTime()) / DAY);
  const open = rows.filter((r) => r.status === "open" || r.status === "in_progress");
  const sevs: HardeningSeverity[] = ["high", "medium", "low"];
  const bySeverity = Object.fromEntries(
    sevs.map((s) => {
      const f = fixed.filter((r) => r.severity === s);
      return [s, { fixed: f.length, medianDays: median(f.map((r) => round1(dur(r)))) }];
    }),
  ) as HardeningFixMetrics["bySeverity"];
  return {
    days,
    open: open.length,
    openOverdue: open.filter((r) => daysBetween(r.firstSeenAt, now) > HARDENING_FIX_SLA_DAYS[r.severity]).length,
    fixed: fixed.length,
    medianDays: median(fixed.map((r) => round1(dur(r)))),
    withinSlaPct: fixed.length ? Math.round((fixed.filter((r) => dur(r) <= HARDENING_FIX_SLA_DAYS[r.severity]).length / fixed.length) * 100) : null,
    bySeverity,
  };
}

export interface HardeningBundlesDto {
  bundles: HardeningBundle[];
  metrics: HardeningFixMetrics;
}

export const HardeningBundleTasksInput = z.object({
  companyId: z.string().uuid(),
  checkId: z.string().trim().min(1).max(120),
  dueDate: z.string().date().nullable().optional(),
});
export type HardeningBundleTasksInput = z.input<typeof HardeningBundleTasksInput>;

export interface HardeningBundleTasksResult {
  /** Vytvořené úkoly (jeden na garanta). */
  created: number;
  hosts: number;
  /** Servery bez technického garanta (úkol bez řešitele). */
  unassigned: number;
  /** Dřívější úkoly k jednotlivým nálezům, které balíček nahradil. */
  merged: number;
}
