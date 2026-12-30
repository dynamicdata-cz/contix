import {
  bundleChangeDraft,
  evaluateHardening,
  HARDENING_EXCEPTION_MAX_DAYS,
  groupHardeningFindings,
  hardeningFixMetrics,
  HARDENING_BY_ID,
  HARDENING_FIX_SLA_DAYS,
  HARDENING_WEIGHT,
  splitByGarant,
  type HardeningBundle,
  type HardeningBundleExceptionResult,
  type HardeningBundleFindingRow,
  type HardeningBundlesDto,
  type HardeningBundleTasksResult,
  type HardeningSeverity,
} from "@contix/shared";
import { and, arrayOverlaps, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import type { Db } from "../../db/client";
import { assets, changeAssets, changes, controls, exceptionControls, hardeningBundles, hostFindings, hostInventories, tasks, users } from "../../db/schema";
import { closeHostFindingTasks, hostFindingTitle } from "./findings";
import { orgSnapshot } from "../org/hierarchy";
import { technicalAssignee } from "../sectests/tasks";
import { normalizeInventory } from "./service";

/* ============================================================
 * Balíčky oprav hardeningu (v1.238, ADR-310): seskupení stejné nesplněné kontroly napříč servery,
 * jeden úkol na technického garanta, automatické uzavření po ověření agentem a metriky opravy.
 * ============================================================ */

export const BUNDLE_TASK_SOURCE = "hardening_bundle" as const;
const OPEN_TASK = ["open", "in_progress"];
const RESOLVED = ["fixed", "accepted", "dismissed"];
const sevOf = (s: string): HardeningSeverity => (s === "high" ? "high" : s === "medium" ? "medium" : "low");
const addDays = (d: Date, n: number) => {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

/** Nálezy, které patří do otevřeného balíčku (automatické úkoly k jednotlivým nálezům je přeskočí). */
export async function bundledFindingIds(db: Db, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = await db
    .select({ ids: hardeningBundles.findingIds })
    .from(hardeningBundles)
    .where(and(isNull(hardeningBundles.closedAt), arrayOverlaps(hardeningBundles.findingIds, ids)));
  const want = new Set(ids);
  return new Set(rows.flatMap((r) => r.ids).filter((x) => want.has(x)));
}

/** Uzavře balíčky, kde jsou všechny nálezy opravené (nebo přijaté / zamítnuté); úkol balíčku se uzavře jako splněný. */
export async function closeFinishedBundles(db: Db, companyId: string | null, now = new Date()): Promise<number> {
  const open = await db
    .select()
    .from(hardeningBundles)
    .where(and(isNull(hardeningBundles.closedAt), companyId ? eq(hardeningBundles.companyId, companyId) : undefined));
  if (!open.length) return 0;
  const all = [...new Set(open.flatMap((b) => b.findingIds))];
  const st = all.length ? await db.select({ id: hostFindings.id, status: hostFindings.status }).from(hostFindings).where(inArray(hostFindings.id, all)) : [];
  const statusOf = new Map(st.map((r) => [r.id, r.status]));
  let closed = 0;
  for (const b of open) {
    // smazaný nález (server odebrán) se počítá jako vyřešený
    const done = b.findingIds.every((id) => !statusOf.has(id) || RESOLVED.includes(statusOf.get(id)!));
    if (!done) continue;
    const fixed = b.findingIds.filter((id) => statusOf.get(id) === "fixed").length;
    await db.update(hardeningBundles).set({ closedAt: now, updatedAt: now }).where(eq(hardeningBundles.id, b.id));
    if (b.taskId)
      await db
        .update(tasks)
        .set({ status: "done", completedAt: now, completionNote: `Balíček oprav uzavřen ${now.toISOString().slice(0, 10)}: agent ověřil opravu na ${fixed} z ${b.findingIds.length} serverů, ostatní nálezy jsou přijaté nebo zamítnuté.`, updatedAt: now })
        .where(and(eq(tasks.id, b.taskId), inArray(tasks.status, OPEN_TASK)));
    closed++;
  }
  return closed;
}

/** Otevřené nálezy hardeningu v rozsahu → řádky pro seskupení (garant, odhad nárůstu skóre). */
async function findingRows(db: Db, where: SQL | undefined): Promise<HardeningBundleFindingRow[]> {
  const rows = await db
    .select({
      f: hostFindings,
      hostname: hostInventories.hostname,
      data: hostInventories.data,
      assetName: assets.name,
      ownerUserId: assets.ownerUserId,
      technicalOwnerUserId: assets.technicalOwnerUserId,
      technicalDeputyUserId: assets.technicalDeputyUserId,
    })
    .from(hostFindings)
    .innerJoin(hostInventories, eq(hostInventories.id, hostFindings.inventoryId))
    .leftJoin(assets, eq(assets.id, hostFindings.assetId))
    .where(and(eq(hostFindings.code, "hardening"), inArray(hostFindings.status, ["open", "in_progress"]), where))
    .limit(20000);
  if (!rows.length) return [];
  const snap = await orgSnapshot(db);
  const bundled = await bundledFindingIds(db, rows.map((r) => r.f.id));
  const bundleOf = new Map<string, string>();
  if (bundled.size) {
    const bs = await db.select({ id: hardeningBundles.id, ids: hardeningBundles.findingIds }).from(hardeningBundles).where(isNull(hardeningBundles.closedAt));
    for (const b of bs) for (const id of b.ids) if (bundled.has(id)) bundleOf.set(id, b.id);
  }
  // maximum vah serveru – jednou na inventář
  const maxW = new Map<string, number | null>();
  for (const r of rows) {
    if (maxW.has(r.f.inventoryId)) continue;
    const inv = normalizeInventory(r.data);
    if (!inv) {
      maxW.set(r.f.inventoryId, null);
      continue;
    }
    const res = evaluateHardening(inv).results.filter((x) => x.status !== "na");
    maxW.set(r.f.inventoryId, res.length ? res.reduce((s, x) => s + HARDENING_WEIGHT[x.sev], 0) : null);
  }
  const garantIds = new Set<string>();
  const out = rows.map((r) => {
    const who = technicalAssignee(snap, r.f.assetId ? r : null, r.f.companyId);
    if (who.userId) garantIds.add(who.userId);
    return {
      findingId: r.f.id,
      companyId: r.f.companyId,
      checkId: r.f.subject ?? "",
      severity: sevOf(r.f.severity),
      inventoryId: r.f.inventoryId,
      hostname: r.hostname,
      assetId: r.f.assetId,
      assetName: r.assetName,
      firstSeenAt: r.f.firstSeenAt.toISOString(),
      hostMaxWeight: maxW.get(r.f.inventoryId) ?? null,
      garantUserId: who.userId,
      garantName: null as string | null,
      bundleId: bundleOf.get(r.f.id) ?? null,
    };
  });
  if (garantIds.size) {
    const names = new Map((await db.select({ id: users.id, name: users.displayName }).from(users).where(inArray(users.id, [...garantIds]))).map((u) => [u.id, u.name]));
    for (const o of out) o.garantName = o.garantUserId ? (names.get(o.garantUserId) ?? null) : null;
  }
  return out.filter((o) => o.checkId);
}

/** Přehled balíčků a metrik pro stránku Hardening. */
export async function hardeningBundlesView(db: Db, where: { findings: SQL | undefined; bundles: SQL | undefined }, now = new Date()): Promise<HardeningBundlesDto> {
  const bundles = groupHardeningFindings(await findingRows(db, where.findings), now);
  // úkoly otevřených i nedávno uzavřených balíčků
  const bs = await db
    .select({ b: hardeningBundles, seq: tasks.seq, status: tasks.status, dueDate: tasks.dueDate, assignee: users.displayName })
    .from(hardeningBundles)
    .leftJoin(tasks, eq(tasks.id, hardeningBundles.taskId))
    .leftJoin(users, eq(users.id, tasks.assigneeUserId))
    .where(and(isNull(hardeningBundles.closedAt), where.bundles));
  const allIds = [...new Set(bs.flatMap((x) => x.b.findingIds))];
  const fixedSet = new Set(allIds.length ? (await db.select({ id: hostFindings.id }).from(hostFindings).where(and(inArray(hostFindings.id, allIds), inArray(hostFindings.status, RESOLVED)))).map((r) => r.id) : []);
  const byKey = new Map<string, HardeningBundle>(bundles.map((b) => [`${b.companyId}\u0000${b.checkId}`, b]));
  const changeIds = [...new Set(bs.map((x) => x.b.changeId).filter((x): x is string => !!x))];
  const chg = new Map(changeIds.length ? (await db.select({ id: changes.id, code: changes.code, title: changes.title, status: changes.status }).from(changes).where(inArray(changes.id, changeIds))).map((c) => [c.id, c]) : []);
  for (const x of bs) {
    const b = byKey.get(`${x.b.companyId}\u0000${x.b.checkId}`);
    if (!b) continue;
    if (!b.change && x.b.changeId && chg.has(x.b.changeId)) b.change = chg.get(x.b.changeId)!;
    b.tasks.push({ bundleId: x.b.id, taskId: x.b.taskId, taskCode: x.seq != null ? `#${x.seq}` : null, taskStatus: x.status, assigneeName: x.assignee, dueDate: x.dueDate, hosts: x.b.findingIds.length, fixed: x.b.findingIds.filter((id) => fixedSet.has(id)).length });
  }
  const since = new Date(now.getTime() - 400 * 86_400_000);
  const fx = await db
    .select({ severity: hostFindings.severity, status: hostFindings.status, firstSeenAt: hostFindings.firstSeenAt, fixedAt: hostFindings.fixedAt })
    .from(hostFindings)
    .where(and(eq(hostFindings.code, "hardening"), where.findings, sql`(${hostFindings.status} in ('open','in_progress') or ${hostFindings.fixedAt} >= ${since.toISOString()})`));
  const metrics = hardeningFixMetrics(
    fx.map((r) => ({ severity: sevOf(r.severity), status: r.status, firstSeenAt: r.firstSeenAt.toISOString(), fixedAt: r.fixedAt?.toISOString() ?? null })),
    now,
  );
  return { bundles, metrics };
}

/** Úkoly k balíčku: jeden úkol na technického garanta; dřívější úkoly k jednotlivým nálezům se sloučí. */
export async function createBundleTasks(db: Db, input: { companyId: string; checkId: string; dueDate?: string | null }, userId: string, now = new Date()): Promise<HardeningBundleTasksResult & { taskIds: string[] } | null> {
  const rows = (await findingRows(db, eq(hostFindings.companyId, input.companyId))).filter((r) => r.checkId === input.checkId && !r.bundleId);
  if (!rows.length) return null;
  const ch = HARDENING_BY_ID.get(input.checkId);
  const sev = ch?.sev ?? rows[0]!.severity;
  const title = ch?.title.cs ?? input.checkId;
  const snap = await orgSnapshot(db);
  const res = { created: 0, hosts: rows.length, unassigned: 0, merged: 0, taskIds: [] as string[] };
  for (const g of splitByGarant(rows)) {
    const ownerPositionId = g.garantUserId ? (technicalAssignee(snap, { ownerUserId: null, technicalOwnerUserId: g.garantUserId, technicalDeputyUserId: null }, input.companyId).positionId ?? null) : null;
    const hostLines = g.hosts.map((h) => `- ${h.hostname}${h.assetName ? ` (aktivum ${h.assetName})` : ""} – /discovery/hosts/${h.inventoryId}?tab=hardening&check=${encodeURIComponent(input.checkId)}`);
    const description = [
      `Stejná nesplněná kontrola hardeningu na ${g.hosts.length} ${g.hosts.length === 1 ? "serveru" : "serverech"}: ${title}.`,
      ch?.why.cs ?? "",
      ch?.fix.cs ? `Náprava: ${ch.fix.cs}` : "",
      "Servery:",
      ...hostLines,
      "Postup: změnu nejdřív proveďte a ověřte na jednom méně kritickém serveru, potom na ostatních. Opravu provádí správce nebo nástroj pro správu konfigurace; CONTIX ani agent nic nemění.",
      "Úkol se uzavře sám, až agent CONTIX při dalším hlášení ověří opravu na všech serverech balíčku.",
    ]
      .filter(Boolean)
      .join("\n");
    const [b] = await db.insert(hardeningBundles).values({ companyId: input.companyId, checkId: input.checkId, findingIds: g.hosts.map((h) => h.findingId), garantUserId: g.garantUserId, createdById: userId }).returning({ id: hardeningBundles.id });
    const [t] = await db
      .insert(tasks)
      .values({
        companyId: input.companyId,
        title: `Balíček oprav hardeningu: ${title} – ${g.hosts.length} ${g.hosts.length === 1 ? "server" : g.hosts.length < 5 ? "servery" : "serverů"}`.slice(0, 500),
        description: description.slice(0, 10000),
        sourceKind: BUNDLE_TASK_SOURCE,
        sourceId: b!.id,
        ownerPositionId,
        assigneeUserId: g.garantUserId,
        dueDate: input.dueDate ?? addDays(now, HARDENING_FIX_SLA_DAYS[sev]),
        priority: sev,
        status: "open",
        createdById: userId,
      })
      .returning({ id: tasks.id });
    await db.update(hardeningBundles).set({ taskId: t!.id }).where(eq(hardeningBundles.id, b!.id));
    res.created++;
    res.taskIds.push(t!.id);
    if (!g.garantUserId) res.unassigned += g.hosts.length;
  }
  // dřívější úkoly k jednotlivým nálezům nahradí balíček
  const merged = await db
    .update(tasks)
    .set({ status: "cancelled", completedAt: now, completionNote: `Sloučeno do balíčku oprav hardeningu „${title}“ (${now.toISOString().slice(0, 10)}).`, updatedAt: now })
    .where(and(eq(tasks.sourceKind, "host_finding"), inArray(tasks.sourceId, rows.map((r) => r.findingId)), inArray(tasks.status, OPEN_TASK)))
    .returning({ id: tasks.id });
  res.merged = merged.length;
  return res;
}

/* ---------- změna v ISMS z balíčku a výjimka s kompenzací (v1.240, ADR-312) ---------- */

/** Standardní změna v ISMS ze všech otevřených balíčků kontroly; vrátí existující, pokud už založená je. */
export async function createBundleChange(db: Db, input: { companyId: string; checkId: string; plannedAt?: string | null }, userId: string): Promise<{ changeId: string; existing: boolean } | null> {
  const open = await db
    .select({ b: hardeningBundles, ownerPositionId: tasks.ownerPositionId, dueDate: tasks.dueDate })
    .from(hardeningBundles)
    .leftJoin(tasks, eq(tasks.id, hardeningBundles.taskId))
    .where(and(eq(hardeningBundles.companyId, input.companyId), eq(hardeningBundles.checkId, input.checkId), isNull(hardeningBundles.closedAt)));
  if (!open.length) return null;
  const linked = open.find((x) => x.b.changeId);
  if (linked) return { changeId: linked.b.changeId!, existing: true };
  const ids = [...new Set(open.flatMap((x) => x.b.findingIds))];
  const hosts = await db
    .select({ hostname: hostInventories.hostname, assetId: hostFindings.assetId, assetName: assets.name, severity: hostFindings.severity })
    .from(hostFindings)
    .innerJoin(hostInventories, eq(hostInventories.id, hostFindings.inventoryId))
    .leftJoin(assets, eq(assets.id, hostFindings.assetId))
    .where(inArray(hostFindings.id, ids));
  const ch = HARDENING_BY_ID.get(input.checkId);
  const draft = bundleChangeDraft({ checkId: input.checkId, title: ch?.title.cs ?? input.checkId, severity: ch?.sev ?? sevOf(hosts[0]?.severity ?? "medium"), hosts });
  const due = open.map((x) => x.dueDate).filter((d): d is string => !!d).sort()[0] ?? null;
  const [row] = await db
    .insert(changes)
    .values({
      companyId: input.companyId,
      title: draft.title,
      description: draft.description,
      changeType: "technical",
      status: "proposed",
      ownerPositionId: open.find((x) => x.ownerPositionId)?.ownerPositionId ?? null,
      requestedBy: "Balíček oprav hardeningu (CONTIX)",
      plannedAt: input.plannedAt ?? due,
      affectsSecurity: true,
      riskAssessment: draft.riskAssessment,
      measures: draft.measures,
      rollbackPlan: draft.rollbackPlan,
      createdById: userId,
    })
    .returning({ id: changes.id });
  const assetIds = [...new Set(hosts.map((h) => h.assetId).filter((x): x is string => !!x))];
  if (assetIds.length) await db.insert(changeAssets).values(assetIds.map((targetId) => ({ changeId: row!.id, targetId }))).onConflictDoNothing();
  await db.update(hardeningBundles).set({ changeId: row!.id, updatedAt: new Date() }).where(inArray(hardeningBundles.id, open.map((x) => x.b.id)));
  return { changeId: row!.id, existing: false };
}

export class BundleInputError extends Error {}

/** Výjimka pro vybrané servery balíčku: nález přijat s důvodem a termínem, kompenzační opatření, úkoly k nálezům zrušeny. */
export async function createBundleException(
  db: Db,
  input: { companyId: string; checkId: string; findingIds: string[]; reason: string; until: string; compensatingNote?: string | null; controlIds?: string[] },
  userId: string,
  now = new Date(),
): Promise<HardeningBundleExceptionResult> {
  const today = now.toISOString().slice(0, 10);
  const max = new Date(now.getTime() + HARDENING_EXCEPTION_MAX_DAYS * 86_400_000).toISOString().slice(0, 10);
  if (input.until <= today || input.until > max) throw new BundleInputError("Výjimka musí mít termín v budoucnosti, nejdéle za rok.");
  const ids = [...new Set(input.findingIds)];
  const rows = await db
    .select({ id: hostFindings.id, code: hostFindings.code, subject: hostFindings.subject, hostname: hostInventories.hostname })
    .from(hostFindings)
    .innerJoin(hostInventories, eq(hostInventories.id, hostFindings.inventoryId))
    .where(and(inArray(hostFindings.id, ids), eq(hostFindings.companyId, input.companyId), eq(hostFindings.code, "hardening"), eq(hostFindings.subject, input.checkId), inArray(hostFindings.status, ["open", "in_progress"])));
  if (rows.length !== ids.length) throw new BundleInputError("Nález nepatří do balíčku nebo už není otevřený.");
  const ctlIds = [...new Set(input.controlIds ?? [])];
  if (ctlIds.length) {
    const ok = await db.select({ id: controls.id }).from(controls).where(and(inArray(controls.id, ctlIds), eq(controls.companyId, input.companyId)));
    if (ok.length !== ctlIds.length) throw new BundleInputError("Kompenzační opatření nepatří do společnosti.");
  }
  const note = [input.reason, input.compensatingNote ? `Kompenzační opatření: ${input.compensatingNote}` : null].filter(Boolean).join("\n").slice(0, 4000);
  await db.update(hostFindings).set({ status: "accepted", note, acceptedById: userId, acceptedAt: now, acceptedUntil: input.until, fixedAt: null, updatedAt: now }).where(inArray(hostFindings.id, ids));
  await closeHostFindingTasks(db, ids, "cancelled", `Výjimka do ${input.until}: ${input.reason}`.slice(0, 4000), now);
  if (ctlIds.length)
    await db.insert(exceptionControls).values(
      rows.flatMap((r) => ctlIds.map((controlId) => ({ companyId: input.companyId, kind: "host_finding", recordId: r.id, title: `${hostFindingTitle(r.code, r.subject)} – ${r.hostname}`.slice(0, 500), controlId, note: input.compensatingNote ?? null, createdById: userId }))),
    );
  const bundlesClosed = await closeFinishedBundles(db, input.companyId, now);
  return { accepted: ids.length, bundlesClosed };
}
