import { FindingPlanTasksInput, HardeningBundleChangeInput, HardeningBundleExceptionInput, HardeningBundleTasksInput, HostAssetInput, HostFindingPatch, HostInventoryInput, SecTestTasksInput } from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { currentUser, requireModule, requirePerm } from "../../auth/middleware";
import { assertScope, hasPermIn, inScope } from "../../auth/scope";
import { audit, type AppEnv } from "../../auth/service";
import type { Db } from "../../db/client";
import { assets, connections, hardeningBundles, hostFindings, hostInventories } from "../../db/schema";
import { recomputeHealth } from "../vulnerabilities/service";
import { closeHostFindingTasks, createHostFindingTasks, hostFindingTitle } from "./findings";
import { attachHostToAsset, collectorByToken, hostDetail, hostDto, hostSummaries, ingestInventory } from "./service";
import type { Config } from "../../config";
import type { FetchLike } from "../discovery/connectors/wazuh";
import { getAiSettings } from "../ai/service";
import { tFor } from "../i18n/service";
import { AiUnavailable } from "../sectests/ai";
import { adviceView, buildHardeningAdvice, createAdviceTasks, lastHardeningAdvice, parseProfile } from "./hardeningAdvice";
import { BundleInputError, closeFinishedBundles, createBundleChange, createBundleException, createBundleTasks, hardeningBundlesView } from "./bundles";

/* ============================================================
 * Sběrač ze serverů (v1.51, ADR-148): veřejný příjem inventáře s tokenem připojení a čtení inventářů.
 * ============================================================ */

const MAX_BYTES = 4 * 1024 * 1024;

/** POST /api/public/hosts/inventory – Authorization: Bearer ctxh_… (token připojení, ne uživatele). */
export function publicHostRoutes(db: Db) {
  return new Hono().post("/inventory", async (c) => {
    const m = (c.req.header("authorization") ?? "").match(/^Bearer\s+(\S+)$/i);
    const conn = m ? await collectorByToken(db, m[1]!) : null;
    if (!conn) {
      c.header("www-authenticate", 'Bearer realm="contix"');
      throw new HTTPException(401, { message: "Neplatný nebo vypnutý token sběrače" });
    }
    if (Number(c.req.header("content-length") ?? 0) > MAX_BYTES) throw new HTTPException(413, { message: "Inventář je větší než 4 MB" });
    const text = await c.req.text();
    if (text.length > MAX_BYTES) throw new HTTPException(413, { message: "Inventář je větší než 4 MB" });
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      throw new HTTPException(400, { message: "Inventář není platný JSON" });
    }
    const p = HostInventoryInput.safeParse(body);
    if (!p.success) throw new HTTPException(400, { message: `Neplatný inventář: ${p.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}` });
    const r = await ingestInventory(db, conn, p.data);
    await audit(db, { action: "collector.inventory", entityType: "connection", entityId: conn.id, details: { host: p.data.host.hostname, assetId: r.assetId, findings: r.findings } });
    return c.json(r);
  });
}

/** Čtení: přehled serverů v rozsahu uživatele, detail podle aktiva. */
export function hostRoutes(db: Db, deps: { config?: Config; fetchImpl?: FetchLike } = {}) {
  const loadHost = async (c: Parameters<typeof assertScope>[0], id: string) => {
    const d = await hostDetail(db, id);
    assertScope(c, d?.companyId, "Server nenalezen");
    return d!;
  };
  return new Hono<AppEnv>()
    .use("*", requireModule(db, "assets"))
    /* ---- AI komentář hardeningu podle role serveru (v1.194, ADR-281) ---- */
    .get("/:id{[0-9a-f-]{36}}/hardening-advice", requirePerm("assets:read"), async (c) => {
      const d = await loadHost(c, c.req.param("id"));
      const t = await tFor(db, c);
      const a = await lastHardeningAdvice(db, d.id, t.locale);
      return c.json({ advice: a ? await adviceView(db, d, a) : null, aiAvailable: (await getAiSettings(db)).enabled });
    })
    .post("/:id{[0-9a-f-]{36}}/hardening-advice", requirePerm("assets:read"), requirePerm("ai:use"), async (c) => {
      const d = await loadHost(c, c.req.param("id"));
      if (!hasPermIn(c, "ai:use", d.companyId) || !deps.config) throw new HTTPException(403, { message: "Nedostatečná oprávnění" });
      const body = (await c.req.json().catch(() => ({}))) as { profile?: unknown };
      try {
        const a = await buildHardeningAdvice(db, deps.config, d, parseProfile(body.profile), await tFor(db, c), deps.fetchImpl);
        await audit(db, { c, user: currentUser(c), action: "host.hardening_advice", entityType: "host", entityId: d.id, details: { hostname: d.hostname, model: a.model, profile: a.profile, steps: a.steps.length, durationMs: a.durationMs } });
        return c.json(await adviceView(db, d, a));
      } catch (e) {
        if (e instanceof AiUnavailable) throw new HTTPException(400, { message: e.message });
        throw new HTTPException(502, { message: `AI: ${(e as Error).message}`.slice(0, 300) });
      }
    })
    .post("/:id{[0-9a-f-]{36}}/hardening-advice/tasks", requirePerm("actions:write"), zValidator("json", FindingPlanTasksInput), async (c) => {
      const d = await loadHost(c, c.req.param("id"));
      if (!hasPermIn(c, "actions:write", d.companyId)) throw new HTTPException(403, { message: "Nedostatečná oprávnění" });
      const t = await tFor(db, c);
      const a = await lastHardeningAdvice(db, d.id, t.locale);
      if (!a) throw new HTTPException(404, { message: "Komentář AI zatím není" });
      const r = await createAdviceTasks(db, d, a, c.req.valid("json").steps, currentUser(c).id, t);
      await audit(db, { c, user: currentUser(c), action: "host.hardening_advice_tasks", entityType: "host", entityId: d.id, details: { created: r.created, skipped: r.skipped, taskIds: r.taskIds } });
      return c.json({ ...r, advice: await adviceView(db, d, (await lastHardeningAdvice(db, d.id, t.locale))!) });
    })
    .get("/", requirePerm("assets:read"), async (c) => c.json(await hostSummaries(db, inScope(c, hostInventories.companyId))))
    .get("/:id{[0-9a-f-]{36}}", requirePerm("assets:read"), async (c) => {
      const d = await hostDetail(db, c.req.param("id"));
      assertScope(c, d?.companyId, "Server nenalezen");
      return c.json(d);
    })
    /* ---- založení / spárování aktiva pro server bez aktiva (agenti CONTIX, ADR-177) ---- */
    .post("/:id{[0-9a-f-]{36}}/asset", requirePerm("assets:write"), zValidator("json", HostAssetInput), async (c) => {
      const [h] = await db.select({ companyId: hostInventories.companyId, hostname: hostInventories.hostname, assetId: hostInventories.assetId }).from(hostInventories).where(eq(hostInventories.id, c.req.param("id")));
      if (!h || !hasPermIn(c, "assets:write", h.companyId)) throw new HTTPException(404, { message: "Server nenalezen" });
      const { assetId } = c.req.valid("json");
      if (assetId) {
        const [a] = await db.select({ companyId: assets.companyId }).from(assets).where(eq(assets.id, assetId));
        if (!a || !hasPermIn(c, "assets:write", a.companyId)) throw new HTTPException(404, { message: "Aktivum nenalezeno" });
      }
      const r = await attachHostToAsset(db, c.req.param("id"), assetId ?? null);
      if ("error" in r) throw new HTTPException(r.error === "ambiguous" ? 409 : 404, { message: r.error === "ambiguous" ? "Server odpovídá více aktivům – vyberte aktivum ručně (Spárovat s aktivem)" : "Server nenalezen" });
      await audit(db, { c, user: currentUser(c), action: r.action === "linked" ? "host.asset_linked" : "host.asset_created", entityType: "asset", entityId: r.assetId, details: { hostname: h.hostname, inventoryId: c.req.param("id"), previous: h.assetId } });
      return c.json(await hostDetail(db, c.req.param("id")));
    })
    /* ---- hromadně: všechny nespárované servery v rozsahu → spárovat (jednoznačná shoda) nebo založit aktivum (v1.88) ---- */
    .post("/attach-unpaired", requirePerm("assets:write"), async (c) => {
      const rows = await db.select({ id: hostInventories.id, companyId: hostInventories.companyId, hostname: hostInventories.hostname }).from(hostInventories).where(isNull(hostInventories.assetId));
      const res = { linked: 0, created: 0, ambiguous: [] as string[] };
      for (const h of rows) {
        if (!hasPermIn(c, "assets:write", h.companyId)) continue;
        const r = await attachHostToAsset(db, h.id, null);
        if ("error" in r) {
          if (r.error === "ambiguous") res.ambiguous.push(h.hostname);
          continue;
        }
        if (r.action === "created") res.created++;
        else res.linked++;
        await audit(db, { c, user: currentUser(c), action: r.action === "created" ? "host.asset_created" : "host.asset_linked", entityType: "asset", entityId: r.assetId, details: { hostname: h.hostname, inventoryId: h.id, bulk: true } });
      }
      return c.json(res);
    })
    .get("/by-asset/:assetId", requirePerm("assets:read"), async (c) => {
      const [a] = await db.select({ companyId: assets.companyId }).from(assets).where(eq(assets.id, c.req.param("assetId")));
      assertScope(c, a?.companyId, "Aktivum nenalezeno");
      const rows = await db
        .select({ h: hostInventories, conn: connections.name, assetName: assets.name })
        .from(hostInventories)
        .innerJoin(connections, eq(connections.id, hostInventories.connectionId))
        .leftJoin(assets, eq(assets.id, hostInventories.assetId))
        .where(and(eq(hostInventories.assetId, c.req.param("assetId"))))
        .orderBy(asc(connections.name), asc(hostInventories.hostname), asc(hostInventories.id));
      return c.json(rows.map(({ h, conn, assetName }) => hostDto(h, conn, assetName)));
    })
    /* ---- balíčky oprav hardeningu a metriky opravy (v1.238, ADR-310) ---- */
    .get("/hardening/bundles", requirePerm("assets:read"), async (c) =>
      c.json(await hardeningBundlesView(db, { findings: inScope(c, hostFindings.companyId), bundles: inScope(c, hardeningBundles.companyId) })),
    )
    .post("/hardening/bundles/tasks", requirePerm("assets:write"), requirePerm("actions:write"), zValidator("json", HardeningBundleTasksInput), async (c) => {
      const i = c.req.valid("json");
      if (!hasPermIn(c, "assets:write", i.companyId) || !hasPermIn(c, "actions:write", i.companyId)) throw new HTTPException(404, { message: "Balíček nenalezen" });
      const r = await createBundleTasks(db, i, currentUser(c).id);
      if (!r) throw new HTTPException(404, { message: "Balíček nenalezen" });
      const { taskIds, ...res } = r;
      await audit(db, { c, user: currentUser(c), action: "host.hardening_bundle_tasks", entityType: "hardening_check", entityId: i.checkId, details: { ...res, companyId: i.companyId, taskIds } });
      return c.json(res, 201);
    })
    /* ---- změna v ISMS z balíčku a výjimka s kompenzací (v1.240, ADR-312) ---- */
    .post("/hardening/bundles/change", requirePerm("assets:read"), requirePerm("isms:write"), zValidator("json", HardeningBundleChangeInput), async (c) => {
      const i = c.req.valid("json");
      if (!hasPermIn(c, "assets:read", i.companyId) || !hasPermIn(c, "isms:write", i.companyId)) throw new HTTPException(404, { message: "Balíček nenalezen" });
      const r = await createBundleChange(db, i, currentUser(c).id);
      if (!r) throw new HTTPException(404, { message: "Balíček nenalezen" });
      if (!r.existing) await audit(db, { c, user: currentUser(c), action: "change.created", entityType: "change", entityId: r.changeId, details: { from: "hardening_bundle", checkId: i.checkId } });
      return c.json(r, r.existing ? 200 : 201);
    })
    .post("/hardening/bundles/exception", requirePerm("assets:write"), zValidator("json", HardeningBundleExceptionInput), async (c) => {
      const i = c.req.valid("json");
      if (!hasPermIn(c, "assets:write", i.companyId)) throw new HTTPException(404, { message: "Balíček nenalezen" });
      try {
        const r = await createBundleException(db, i, currentUser(c).id);
        await audit(db, { c, user: currentUser(c), action: "host.hardening_exception", entityType: "hardening_check", entityId: i.checkId, details: { ...r, companyId: i.companyId, until: i.until, reason: i.reason, findingIds: i.findingIds.slice(0, 50), controlIds: i.controlIds } });
        return c.json(r, 201);
      } catch (e) {
        if (e instanceof BundleInputError) throw new HTTPException(400, { message: e.message });
        throw e;
      }
    })
    /* ---- nálezy serveru: stav, přijetí rizika, úkoly (v1.65, ADR-158) ---- */
    .patch("/findings/:id", requirePerm("assets:write"), zValidator("json", HostFindingPatch), async (c) => {
      const [f] = await db.select().from(hostFindings).where(eq(hostFindings.id, c.req.param("id")));
      if (!f || !hasPermIn(c, "assets:write", f.companyId)) throw new HTTPException(404, { message: "Nález nenalezen" });
      const i = c.req.valid("json");
      const me = currentUser(c);
      await db
        .update(hostFindings)
        .set({
          status: i.status,
          note: i.note ?? f.note,
          fixedAt: i.status === "fixed" ? new Date() : null,
          acceptedById: i.status === "accepted" ? me.id : null,
          acceptedAt: i.status === "accepted" ? new Date() : null,
          acceptedUntil: i.status === "accepted" ? (i.until ?? null) : null,
          updatedAt: new Date(),
        })
        .where(eq(hostFindings.id, f.id));
      if (i.status !== "open") {
        const today = new Date().toISOString().slice(0, 10);
        await closeHostFindingTasks(db, [f.id], i.status === "fixed" ? "done" : "cancelled", (i.status === "fixed" ? `Nález označen jako opravený (${today}); další hlášení sběrače opravu ověří.` : `Nález uzavřen jako „${i.status}“ (${today})${i.note ? `: ${i.note}` : ""}.`).slice(0, 4000));
      }
      if (i.status !== "open") await closeFinishedBundles(db, f.companyId);
      if (f.assetId) await recomputeHealth(db).catch(() => undefined);
      await audit(db, { c, user: me, action: "host.finding_status", entityType: "host_finding", entityId: f.id, details: { from: f.status, to: i.status, title: hostFindingTitle(f.code, f.subject) } });
      return c.json({ ok: true });
    })
    .post("/findings/tasks", requirePerm("assets:write"), requirePerm("actions:write"), zValidator("json", SecTestTasksInput), async (c) => {
      const ids = [...new Set(c.req.valid("json").ids)];
      const rows = await db.select({ id: hostFindings.id, companyId: hostFindings.companyId }).from(hostFindings).where(inArray(hostFindings.id, ids));
      if (rows.length !== ids.length || rows.some((r) => !hasPermIn(c, "assets:write", r.companyId) || !hasPermIn(c, "actions:write", r.companyId))) throw new HTTPException(404, { message: "Nález nenalezen" });
      const { taskIds, ...res } = await createHostFindingTasks(db, ids, currentUser(c).id);
      if (res.created) await audit(db, { c, user: currentUser(c), action: "host.tasks_created", entityType: "host_finding", entityId: ids[0]!, details: { ...res, taskIds: taskIds.slice(0, 50) } });
      return c.json(res);
    });
}
