import { z } from "zod";

/* ============================================================
 * DORA – klasifikace incidentů souvisejících s IKT (čl. 18 nařízení (EU) 2022/2554, nařízení v přenesené pravomoci
 * (EU) 2024/1772) a lhůty hlášení (nařízení v přenesené pravomoci (EU) 2025/301, čl. 5). v1.141, ADR-231.
 * Klasifikace se počítá při čtení z uložených kritérií, nepersistuje se – uloží se jen okamžik klasifikace
 * jako závažného (od něj běží lhůta 4 h).
 * ============================================================ */

export const DORA_REPUTATION = ["media", "complaints", "regulatory", "client_loss"] as const;
export type DoraReputation = (typeof DORA_REPUTATION)[number];

const n = z.number().min(0).max(1e12).nullable().optional();
const pct = z.number().min(0).max(100).nullable().optional();

/** Kritéria klasifikace (čl. 1–7 nař. 2024/1772). Doba trvání a odstávky se berou z incidentu. */
export const DoraCriteria = z.object({
  /** Čl. 6 písm. a), b): dotčeny služby IKT podporující zásadní / důležité funkce nebo licencované finanční služby. */
  significantServices: z.boolean().default(false),
  /** Čl. 6 písm. c), čl. 9 odst. 5 písm. b): úspěšný, zlovolný a neoprávněný přístup, který může vést ke ztrátám údajů. */
  maliciousAccess: z.boolean().default(false),
  /** Čl. 1 odst. 1, čl. 9 odst. 1 písm. a), b) – dotčení klienti a všichni klienti dotčené služby. */
  clientsAffected: n,
  clientsTotal: n,
  /** Čl. 9 odst. 1 písm. c) – finanční protistrany. */
  counterpartiesAffected: n,
  counterpartiesTotal: n,
  /** Čl. 9 odst. 1 písm. d), e) – % průměrného denního počtu / hodnoty transakcí dotčené služby. */
  transactionsPct: pct,
  transactionsValuePct: pct,
  /** Čl. 9 odst. 1 písm. f) – dotčeni významní klienti nebo protistrany (čl. 1 odst. 3). */
  significantClients: z.boolean().default(false),
  /** Čl. 2 – poškození dobré pověsti. */
  reputation: z.array(z.enum(DORA_REPUTATION)).max(4).default([]),
  /** Čl. 4 – počet členských států s dopadem (včetně domovského). */
  memberStates: z.number().int().min(0).max(30).nullable().optional(),
  /** Čl. 5, čl. 9 odst. 5 písm. a) – dopad na dostupnost, hodnověrnost, integritu nebo důvěrnost údajů s nepříznivým dopadem na obchodní cíle nebo regulatorní požadavky. */
  dataImpact: z.boolean().default(false),
  /** Čl. 7 – přímé a nepřímé náklady a ztráty v EUR (bez zpětně získaných prostředků). */
  economicEur: n,
});
export type DoraCriteria = z.infer<typeof DoraCriteria>;

export const DORA_THRESHOLDS = ["clients", "reputation", "duration", "geography", "data", "economic"] as const;
export type DoraThreshold = (typeof DORA_THRESHOLDS)[number];

export interface DoraClassification {
  /** Čl. 6 – dotčeny významné služby (včetně zlovolného přístupu). */
  significantServices: boolean;
  /** Prahy čl. 9 odst. 1–6, které jsou dosaženy. */
  met: DoraThreshold[];
  /** Čl. 9 odst. 5 písm. b) – sám o sobě stačí k závažnosti. */
  maliciousDataAccess: boolean;
  /** Závažný incident související s IKT (čl. 8 odst. 1). */
  major: boolean;
  /** Doba trvání incidentu v hodinách (čl. 3 odst. 1) – od výskytu (jinak zjištění) do vyřešení (jinak teď). */
  durationHours: number | null;
}

const H = 3600_000;
const ratio = (a: number | null | undefined, b: number | null | undefined) => (a != null && b != null && b > 0 ? a / b : null);

/** Klasifikace incidentu podle čl. 8 a 9 nařízení 2024/1772. */
export function doraClassify(
  c: Partial<DoraCriteria> | null | undefined,
  i: { detectedAt?: string | null; occurredAt?: string | null; resolvedAt?: string | null; downtimeHours?: number | null; affectedUsers?: number | null },
  now = new Date(),
): DoraClassification {
  const k = c ?? {};
  const start = i.occurredAt || i.detectedAt;
  const end = i.resolvedAt ? new Date(i.resolvedAt).getTime() : now.getTime();
  const durationHours = start ? Math.max(0, (end - new Date(start).getTime()) / H) : null;
  const clients = k.clientsAffected ?? i.affectedUsers ?? null;
  const met: DoraThreshold[] = [];
  if (
    (clients != null && clients > 100_000) ||
    (ratio(clients, k.clientsTotal) ?? 0) > 0.1 ||
    (ratio(k.counterpartiesAffected, k.counterpartiesTotal) ?? 0) > 0.3 ||
    (k.transactionsPct ?? 0) > 10 ||
    (k.transactionsValuePct ?? 0) > 10 ||
    k.significantClients
  )
    met.push("clients");
  if (k.reputation?.length) met.push("reputation");
  // čl. 9 odst. 3: trvání > 24 h, nebo odstávka služeb IKT podporujících zásadní či důležité funkce > 2 h
  if ((durationHours ?? 0) > 24 || (!!k.significantServices && (i.downtimeHours ?? 0) > 2)) met.push("duration");
  if ((k.memberStates ?? 0) >= 2) met.push("geography");
  if (k.dataImpact || k.maliciousAccess) met.push("data");
  if ((k.economicEur ?? 0) > 100_000) met.push("economic");
  const maliciousDataAccess = !!k.maliciousAccess;
  const significantServices = !!k.significantServices || maliciousDataAccess;
  // čl. 8 odst. 1: významné služby a (práh čl. 9 odst. 5 písm. b) nebo alespoň dva jiné prahy)
  const major = significantServices && (maliciousDataAccess || met.length >= 2);
  return { significantServices, met, maliciousDataAccess, major, durationHours: durationHours == null ? null : Math.round(durationHours * 10) / 10 };
}

/* ---------- lhůty (nař. 2025/301 čl. 5) ---------- */

/** Typ subjektu (číslo možnosti B_01.02.0040), pro který neplatí víkendová úleva u prvotního oznámení a průběžné zprávy (čl. 5 odst. 5): úvěrové instituce, ústřední protistrany, obchodní systémy. */
export const DORA_NO_WEEKEND_RELIEF_TYPES = [1, 9, 10];

/**
 * Víkendová úleva (čl. 5 odst. 4–5 nař. 2025/301): úvěrové instituce, ústřední protistrany, obchodní systémy a subjekty
 * regulované podle NIS2 (v ČR zákon č. 264/2025 Sb.) ji u prvotního oznámení a průběžné zprávy nemají → `final`.
 */
export function doraWeekendOf(s: { pack?: string | null; regime?: string | null }, co?: { dora?: { entityType?: number | null } | null } | null): "all" | "final" {
  const type = co?.dora?.entityType ?? null;
  if (type != null && DORA_NO_WEEKEND_RELIEF_TYPES.includes(type)) return "final";
  return (s.pack ?? "cz") === "cz" && s.regime != null && s.regime !== "none" ? "final" : "all";
}

/** Velikonoční neděle (gregoriánský kalendář). */
function easter(y: number): [number, number] {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month, day];
}

/** Státní svátky a ostatní svátky ČR, kdy se nepracuje (YYYY-MM-DD). */
export function czHolidays(y: number): Set<string> {
  const p = (m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const [em, ed] = easter(y);
  const es = Date.UTC(y, em - 1, ed);
  const off = (days: number) => new Date(es + days * 86_400_000).toISOString().slice(0, 10);
  return new Set([p(1, 1), off(-2), off(1), p(5, 1), p(5, 8), p(7, 5), p(7, 6), p(9, 28), p(10, 28), p(11, 17), p(12, 24), p(12, 25), p(12, 26)]);
}

const TZ = "Europe/Prague";
const ymdIn = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
const hourIn = (t: number) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(new Date(t)));

/** Poledne daného dne v Praze jako UTC čas. */
function pragueNoon(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  for (const utcH of [10, 11]) {
    const t = Date.UTC(y, m - 1, d, utcH);
    if (hourIn(t) === 12) return t;
  }
  return Date.UTC(y, m - 1, d, 11);
}

/** Čl. 5 odst. 4: připadne-li lhůta na víkend nebo svátek v ČR, lze podat nejpozději v poledne následujícího pracovního dne. */
export function doraWeekendShift(due: number, holidays: (y: number) => Set<string> = czHolidays): number {
  const isOff = (ymd: string) => {
    const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return wd === 0 || wd === 6 || holidays(y).has(ymd);
  };
  let ymd = ymdIn(due);
  if (!isOff(ymd)) return due;
  let t = Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)));
  do {
    t += 86_400_000;
    ymd = new Date(t).toISOString().slice(0, 10);
  } while (isOff(ymd));
  return pragueNoon(ymd);
}

/** Termín prvotního oznámení (čl. 5 odst. 1 písm. a) a odst. 2): do 4 h od klasifikace, nejpozději 24 h od zjištění; klasifikace po 24 h → 4 h od ní. */
export function doraInitialDue(detectedAt: string, classifiedAt: string | null): number {
  const det = new Date(detectedAt).getTime();
  if (!classifiedAt) return det + 24 * H;
  const cl = new Date(classifiedAt).getTime();
  return cl <= det + 24 * H ? Math.min(cl + 4 * H, det + 24 * H) : cl + 4 * H;
}

/* ---------- opakující se incidenty (čl. 8 odst. 2) ---------- */

export interface DoraRecurringInput {
  id: string;
  code: string | null;
  title: string;
  cause: string;
  detectedAt: string;
  occurredAt: string | null;
  resolvedAt: string | null;
  downtimeHours: number | null;
  affectedUsers: number | null;
  criteria: Partial<DoraCriteria>;
}

export interface DoraRecurringGroup {
  cause: string;
  incidents: { id: string; code: string | null; title: string; detectedAt: string }[];
  classification: DoraClassification;
}

/**
 * Opakující se incidenty: nezávažné incidenty se stejnou zjevnou hlavní příčinou, alespoň dva za 6 měsíců, které společně
 * splňují kritéria závažného incidentu. Posuzuje se měsíčně; nepoužije se na mikropodniky a subjekty podle čl. 16 odst. 1.
 * Souhrn: počty a náklady se sčítají, příznaky platí, je-li splněn u kteréhokoli incidentu, trvání a odstávka se sčítají.
 */
export function doraRecurring(items: DoraRecurringInput[], now = new Date()): DoraRecurringGroup[] {
  const since = new Date(now);
  since.setMonth(since.getMonth() - 6);
  const pool = items.filter((x) => x.cause !== "unknown" && new Date(x.detectedAt) >= since && !doraClassify(x.criteria, x, now).major);
  const byCause = new Map<string, DoraRecurringInput[]>();
  for (const x of pool) byCause.set(x.cause, [...(byCause.get(x.cause) ?? []), x]);
  const out: DoraRecurringGroup[] = [];
  for (const [cause, list] of byCause) {
    if (list.length < 2) continue;
    const sum = (f: (c: Partial<DoraCriteria>, x: DoraRecurringInput) => number | null | undefined) => {
      const v = list.map((x) => f(x.criteria, x)).filter((y): y is number => y != null);
      return v.length ? v.reduce((a, b) => a + b, 0) : null;
    };
    const any = (f: (c: Partial<DoraCriteria>) => boolean | undefined) => list.some((x) => !!f(x.criteria));
    const agg: Partial<DoraCriteria> = {
      significantServices: any((c) => c.significantServices),
      maliciousAccess: any((c) => c.maliciousAccess),
      clientsAffected: sum((c, x) => c.clientsAffected ?? x.affectedUsers),
      clientsTotal: Math.max(0, ...list.map((x) => x.criteria.clientsTotal ?? 0)) || null,
      counterpartiesAffected: sum((c) => c.counterpartiesAffected),
      counterpartiesTotal: Math.max(0, ...list.map((x) => x.criteria.counterpartiesTotal ?? 0)) || null,
      transactionsPct: sum((c) => c.transactionsPct),
      transactionsValuePct: sum((c) => c.transactionsValuePct),
      significantClients: any((c) => c.significantClients),
      reputation: [...new Set(list.flatMap((x) => x.criteria.reputation ?? []))],
      memberStates: Math.max(0, ...list.map((x) => x.criteria.memberStates ?? 0)),
      dataImpact: any((c) => c.dataImpact),
      economicEur: sum((c) => c.economicEur),
    };
    const durationH = list.reduce((a, x) => a + (doraClassify(x.criteria, x, now).durationHours ?? 0), 0);
    const classification = doraClassify(agg, { detectedAt: new Date(now.getTime() - durationH * H).toISOString(), resolvedAt: now.toISOString(), downtimeHours: sum((_c, x) => x.downtimeHours) }, now);
    if (!classification.major) continue;
    out.push({ cause, incidents: list.map((x) => ({ id: x.id, code: x.code, title: x.title, detectedAt: x.detectedAt })).sort((a, b) => a.detectedAt.localeCompare(b.detectedAt)), classification });
  }
  return out.sort((a, b) => b.incidents.length - a.incidents.length);
}
