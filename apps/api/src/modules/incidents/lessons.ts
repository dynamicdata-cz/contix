import { lessonTaskDrafts, type LessonTaskDraft } from "@contix/shared";
import { eq, inArray } from "drizzle-orm";
import type { Db } from "../../db/client";
import { controls, incidentControls, incidentRisks, incidents, risks, tasks } from "../../db/schema";

/* ============================================================
 * Úkoly z poučení incidentu (v1.137, ADR-226): návrh podle pravidel (body poučení, navázaná opatření a rizika)
 * a založení vybraných úkolů. Stejné založení používá AI asistent (úloha incident_lessons).
 * ============================================================ */

export async function lessonTargets(db: Db, incidentId: string) {
  const [cs, rs] = await Promise.all([
    db.select({ id: controls.id, code: controls.code, name: controls.name }).from(incidentControls).innerJoin(controls, eq(controls.id, incidentControls.targetId)).where(eq(incidentControls.incidentId, incidentId)),
    db.select({ id: risks.id, code: risks.code, name: risks.name }).from(incidentRisks).innerJoin(risks, eq(risks.id, incidentRisks.targetId)).where(eq(incidentRisks.incidentId, incidentId)),
  ]);
  return { controls: cs, risks: rs };
}

/** Úkoly už založené z incidentu nebo k jeho opatřením / rizikům (podle názvu) – návrh je nenabízí znovu. */
async function existingTitles(db: Db, incidentId: string, targetIds: string[]) {
  const rows = await db
    .select({ title: tasks.title })
    .from(tasks)
    .where(inArray(tasks.sourceId, [incidentId, ...targetIds]));
  return new Set(rows.map((r) => r.title.trim().toLowerCase()));
}

export async function lessonDrafts(db: Db, incidentId: string): Promise<LessonTaskDraft[]> {
  const [i] = await db.select().from(incidents).where(eq(incidents.id, incidentId));
  if (!i) return [];
  const t = await lessonTargets(db, incidentId);
  const have = await existingTitles(db, incidentId, [...t.controls, ...t.risks].map((x) => x.id));
  return lessonTaskDrafts({ id: i.id, code: i.code, title: i.title, lessonsLearned: i.lessonsLearned, rootCause: i.rootCause, controls: t.controls, risks: t.risks }).filter((d) => !have.has(d.title.trim().toLowerCase()));
}

/** Založí úkoly; cíl musí být incident nebo opatření / riziko navázané na incident (jinak se úkol přiřadí incidentu). */
export async function createLessonTasks(
  db: Db,
  incidentId: string,
  items: { title: string; description?: string; targetKind: "incident" | "control" | "risk"; targetId: string; priority?: "low" | "medium" | "high" }[],
  userId: string | null,
  dueDate: string | null = null,
): Promise<number> {
  const [i] = await db.select().from(incidents).where(eq(incidents.id, incidentId));
  if (!i || !items.length) return 0;
  const t = await lessonTargets(db, incidentId);
  const linked = new Set([...t.controls.map((x) => `control:${x.id}`), ...t.risks.map((x) => `risk:${x.id}`)]);
  const have = await existingTitles(db, incidentId, [...t.controls, ...t.risks].map((x) => x.id));
  const ref = i.code ?? i.title;
  const rows = items
    .filter((x) => !have.has(x.title.trim().toLowerCase()))
    .map((x) => {
      const ok = x.targetKind !== "incident" && linked.has(`${x.targetKind}:${x.targetId}`);
      return {
        companyId: i.companyId,
        title: x.title.slice(0, 500),
        description: [x.description?.trim(), `Z poučení incidentu ${ref}.`].filter(Boolean).join("\n\n"),
        sourceKind: ok ? x.targetKind : "incident",
        sourceId: ok ? x.targetId : i.id,
        priority: x.priority ?? "medium",
        dueDate,
        createdById: userId,
      };
    });
  if (rows.length) await db.insert(tasks).values(rows);
  return rows.length;
}

