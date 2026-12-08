/* Ukazatele rizika (KRI) u rizik (v1.170, ADR-257): načtení se stavem a poslední hodnotou. */
import { autoKeyOf, autoKriValue, RISK_KRI_AUTO, riskKriBand, riskKriStatus, type CapabilityKey, type RiskKriDto, type RiskKriValueDto } from "@contix/shared";
import { and, asc, desc, eq, inArray, isNull, like, ne } from "drizzle-orm";
import type { Db } from "../../db/client";
import { risks, riskKris, riskKriValues, users } from "../../db/schema";

const VALUES_KEPT = 24;

/** Ukazatele zadaných rizik se stavem (now = pro testy). */
export async function loadRiskKris(db: Db, riskIds: string[], now = new Date()): Promise<RiskKriDto[]> {
  if (!riskIds.length) return [];
  const kris = await db.select().from(riskKris).where(inArray(riskKris.riskId, riskIds)).orderBy(asc(riskKris.createdAt));
  if (!kris.length) return [];
  const vals = await db
    .select({ v: riskKriValues, userName: users.displayName })
    .from(riskKriValues)
    .leftJoin(users, eq(users.id, riskKriValues.createdById))
    .where(inArray(riskKriValues.kriId, kris.map((k) => k.id)))
    .orderBy(desc(riskKriValues.measuredAt), desc(riskKriValues.createdAt));
  const byKri = new Map<string, RiskKriValueDto[]>();
  for (const { v, userName } of vals) {
    const list = byKri.get(v.kriId) ?? [];
    if (list.length < VALUES_KEPT) list.push({ id: v.id, measuredAt: v.measuredAt, value: v.value, note: v.note, createdByName: userName });
    byKri.set(v.kriId, list);
  }
  return kris.map((k) => {
    const desc = byKri.get(k.id) ?? [];
    const last = desc[0] ?? null;
    return {
      id: k.id,
      riskId: k.riskId,
      name: k.name,
      unit: k.unit,
      direction: k.direction,
      warn: k.warn,
      alert: k.alert,
      frequency: k.frequency,
      note: k.note,
      source: k.source,
      status: riskKriStatus(k, last, now),
      band: last ? riskKriBand(k, last.value) : null,
      last,
      values: [...desc].reverse(),
    };
  });
}

export const AUTO_NOTE = "Automaticky z dat CONTIX";

/**
 * Zápis hodnot ukazatelů z dat CONTIX (v1.174, ADR-261): jednou denně z plánovače, na požádání s nahrazením dnešní
 * automatické hodnoty. Profil schopností se měří jednou za společnost. Vrací počet zapsaných hodnot.
 */
export async function sampleAutoKris(db: Db, opts: { companyId?: string; kriId?: string; now?: Date; replaceToday?: boolean } = {}): Promise<number> {
  const now = opts.now ?? new Date();
  const today = now.toISOString().slice(0, 10);
  let rows = await db
    .select({ k: riskKris, companyId: risks.companyId })
    .from(riskKris)
    .innerJoin(risks, eq(risks.id, riskKris.riskId))
    .where(and(like(riskKris.source, "contix:%"), ne(risks.status, "closed"), opts.companyId ? eq(risks.companyId, opts.companyId) : undefined, opts.kriId ? eq(riskKris.id, opts.kriId) : undefined));
  // ukazatele s dnešní automatickou hodnotou se bez nahrazení neměří znovu – plánovač běží často
  const done = opts.replaceToday || !rows.length
    ? new Set<string>()
    : new Set((await db.select({ k: riskKriValues.kriId }).from(riskKriValues).where(and(inArray(riskKriValues.kriId, rows.map((r) => r.k.id)), eq(riskKriValues.measuredAt, today), isNull(riskKriValues.createdById), eq(riskKriValues.note, AUTO_NOTE)))).map((x) => x.k));
  rows = rows.filter((r) => !done.has(r.k.id));
  if (!rows.length) return 0;
  const { measureCompany } = await import("./scenarios");
  let n = 0;
  for (const co of new Set(rows.map((r) => r.companyId))) {
    const m = await measureCompany(db, co, now);
    for (const { k } of rows.filter((r) => r.companyId === co)) {
      const key = autoKeyOf(k.source);
      if (!key) continue;
      const value = autoKriValue(key, m.capabilities.get(RISK_KRI_AUTO[key].capability as CapabilityKey)?.metrics);
      if (value == null) continue;
      const todayAuto = and(eq(riskKriValues.kriId, k.id), eq(riskKriValues.measuredAt, today), isNull(riskKriValues.createdById), eq(riskKriValues.note, AUTO_NOTE));
      if (opts.replaceToday) await db.delete(riskKriValues).where(todayAuto);
      else if ((await db.select({ id: riskKriValues.id }).from(riskKriValues).where(todayAuto)).length) continue;
      await db.insert(riskKriValues).values({ kriId: k.id, measuredAt: today, value, note: AUTO_NOTE, createdById: null });
      n++;
    }
  }
  return n;
}
