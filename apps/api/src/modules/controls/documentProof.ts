import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "../../db/client";
import { policies, policyControls, policyRequirements } from "../../db/schema";

/* ============================================================
 * Platný dokument jako doklad (v1.244, ADR-316).
 * Dokument ve stavu „platný“ (active), namapovaný k požadavku nebo k opatření, dokládá plnění stejně jako
 * záznam důkazu z Testů a důkazů. Návrh ani zrušený dokument se nepočítá.
 * ============================================================ */

export interface ProofDoc {
  id: string;
  code: string | null;
  title: string;
}

/** Platné dokumenty k požadavkům (jen dokumenty společností z `companyIds`). */
export async function documentsForRequirements(db: Db, requirementIds: string[], companyIds: string[]): Promise<Map<string, ProofDoc[]>> {
  const out = new Map<string, ProofDoc[]>();
  if (!requirementIds.length || !companyIds.length) return out;
  const rows = await db
    .select({ requirementId: policyRequirements.requirementId, id: policies.id, code: policies.code, title: policies.title })
    .from(policyRequirements)
    .innerJoin(policies, eq(policies.id, policyRequirements.policyId))
    .where(and(inArray(policyRequirements.requirementId, requirementIds), inArray(policies.companyId, companyIds), eq(policies.status, "active")));
  for (const r of rows) out.set(r.requirementId, [...(out.get(r.requirementId) ?? []), { id: r.id, code: r.code, title: r.title }]);
  return out;
}

/** Platné dokumenty k opatřením. */
export async function documentsForControls(db: Db, controlIds: string[]): Promise<Map<string, ProofDoc[]>> {
  const out = new Map<string, ProofDoc[]>();
  if (!controlIds.length) return out;
  const rows = await db
    .select({ controlId: policyControls.controlId, id: policies.id, code: policies.code, title: policies.title })
    .from(policyControls)
    .innerJoin(policies, eq(policies.id, policyControls.policyId))
    .where(and(inArray(policyControls.controlId, controlIds), eq(policies.status, "active")));
  for (const r of rows) out.set(r.controlId, [...(out.get(r.controlId) ?? []), { id: r.id, code: r.code, title: r.title }]);
  return out;
}

/** Opatření, která dokládá aspoň jeden platný dokument. */
export async function controlsWithDocuments(db: Db, controlIds: string[]): Promise<Set<string>> {
  return new Set((await documentsForControls(db, controlIds)).keys());
}
