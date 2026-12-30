import {
  evaluateHardening,
  groupHardeningFindings,
  hardeningFixMetrics,
  HARDENING_BY_ID,
  HARDENING_FIX_SLA_DAYS,
  HARDENING_WEIGHT,
  splitByGarant,
  type HardeningBundle,
  type HardeningBundleFindingRow,
  type HardeningBundlesDto,
  type HardeningBundleTasksResult,
  type HardeningSeverity,
} from "@contix/shared";
import { and, arrayOverlaps, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import type { Db } from "../../db/client";
import { assets, hardeningBundles, hostFindings, hostInventories, tasks, users } from "../../db/schema";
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
  for (const x of bs) {
    const b = byKey.get(`${x.b.companyId}\u0000${x.b.checkId}`);
    if (!b) continue;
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
