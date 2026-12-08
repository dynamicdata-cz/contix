/* Ukazatele rizika (KRI) u rizik (v1.170, ADR-257): načtení se stavem a poslední hodnotou. */
import { riskKriBand, riskKriStatus, type RiskKriDto, type RiskKriValueDto } from "@contix/shared";
import { asc, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "../../db/client";
import { riskKris, riskKriValues, users } from "../../db/schema";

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
      status: riskKriStatus(k, last, now),
      band: last ? riskKriBand(k, last.value) : null,
      last,
      values: [...desc].reverse(),
    };
  });
}
