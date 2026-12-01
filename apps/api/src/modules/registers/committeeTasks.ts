import type { MeetingAction } from "@contix/shared";
import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import type { Db } from "../../db/client";
import { registerEntries, tasks } from "../../db/schema";

/* ============================================================
 * Úkoly z jednání Výboru (v1.129, ADR-219): každý bod zápisu je úkol v CONTIXu (`source_kind = committee`).
 * Zápis je zdroj pravdy pro název a termín; stav se synchronizuje oběma směry (splnění bodu ↔ splnění úkolu).
 * Odebraný bod → úkol zrušen. Vazba = `taskId` v bodu; cizí `taskId` (jiný zdroj) se ignoruje.
 * ============================================================ */

type Task = typeof tasks.$inferSelect;

export async function syncCommitteeTasks(db: Db, entryId: string, userId: string | null): Promise<void> {
  const [e] = await db.select().from(registerEntries).where(eq(registerEntries.id, entryId));
  if (!e || e.kind !== "committee_meeting") return;
  const actions = (Array.isArray(e.data?.actions) ? e.data.actions : []) as MeetingAction[];
  const existing = await db.select().from(tasks).where(and(eq(tasks.sourceKind, "committee"), eq(tasks.sourceId, e.id)));
  const byId = new Map<string, Task>(existing.map((x) => [x.id, x]));
  let changed = false;
  const next: MeetingAction[] = [];
  const used = new Set<string>();
  for (const a of actions) {
    // stejný úkol nesmí sledovat dva body (kopie řádku) – druhý dostane nový úkol
    const t = a.taskId && !used.has(a.taskId) ? byId.get(a.taskId) : undefined;
    if (t) used.add(t.id);
    if (!t) {
      const [n] = await db
        .insert(tasks)
        .values({
          companyId: e.companyId,
          title: a.title.slice(0, 500),
          description: [a.owner ? `Odpovídá: ${a.owner}` : null, `Z jednání Výboru: ${e.title}${e.eventDate ? ` (${e.eventDate})` : ""}`].filter(Boolean).join("\n\n"),
          sourceKind: "committee",
          sourceId: e.id,
          ownerPositionId: e.ownerPositionId,
          dueDate: a.due ?? null,
          status: a.done ? "done" : "open",
          completedAt: a.done ? new Date() : null,
          createdById: userId,
        })
        .returning({ id: tasks.id });
      next.push({ ...a, taskId: n!.id });
      changed = true;
      continue;
    }
    const set: Partial<Task> = {};
    if (t.title !== a.title) set.title = a.title.slice(0, 500);
    if ((t.dueDate ?? null) !== (a.due ?? null)) set.dueDate = a.due ?? null;
    if (a.done && t.status !== "done") Object.assign(set, { status: "done", completedAt: new Date() });
    if (!a.done && (t.status === "done" || t.status === "cancelled")) Object.assign(set, { status: "open", completedAt: null });
    if (Object.keys(set).length) await db.update(tasks).set({ ...set, updatedAt: new Date() }).where(eq(tasks.id, t.id));
    next.push(a);
  }
  const kept = next.map((a) => a.taskId!).filter(Boolean);
  await db
    .update(tasks)
    .set({ status: "cancelled", updatedAt: new Date() })
    .where(and(eq(tasks.sourceKind, "committee"), eq(tasks.sourceId, e.id), inArray(tasks.status, ["open", "in_progress"]), kept.length ? notInArray(tasks.id, kept) : sql`true`));
  if (changed) await db.update(registerEntries).set({ data: { ...e.data, actions: next } }).where(eq(registerEntries.id, e.id));
}

/** Změna stavu úkolu → bod zápisu splněn / nesplněn. */
export async function onCommitteeTaskStatus(db: Db, task: Pick<Task, "id" | "sourceKind" | "sourceId" | "status">): Promise<void> {
  if (task.sourceKind !== "committee" || !task.sourceId) return;
  const [e] = await db.select().from(registerEntries).where(eq(registerEntries.id, task.sourceId));
  if (!e) return;
  const actions = (Array.isArray(e.data?.actions) ? e.data.actions : []) as MeetingAction[];
  const done = task.status === "done";
  if (!actions.some((a) => a.taskId === task.id && a.done !== done)) return;
  await db
    .update(registerEntries)
    .set({ data: { ...e.data, actions: actions.map((a) => (a.taskId === task.id ? { ...a, done } : a)) }, updatedAt: new Date() })
    .where(eq(registerEntries.id, e.id));
}

/** Smazání jednání → jeho otevřené úkoly se zruší. */
export async function cancelCommitteeTasks(db: Db, entryId: string): Promise<void> {
  await db.update(tasks).set({ status: "cancelled", updatedAt: new Date() }).where(and(eq(tasks.sourceKind, "committee"), eq(tasks.sourceId, entryId), inArray(tasks.status, ["open", "in_progress"])));
}
