import {
  RACI_OPTIONAL_LOWER,
  RACI_ROLES,
  RACI_SECURITY_ROLE,
  RACI_CATEGORIES,
  RACI_DEFAULT_CATEGORY,
  RaciTemplateInput,
  RiskRaciInput,
  raciForCategory,
  type RaciEntries,
  type RaciHolder,
  type RaciRole,
  type RaciTemplateDto,
  type RiskRaciDto,
} from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { and, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { currentUser, requireModule, requirePerm } from "../../auth/middleware";
import { assertScope, hasPermIn, settingsFor, targetCompany } from "../../auth/scope";
import { audit, type AppEnv } from "../../auth/service";
import type { Db } from "../../db/client";
import { orgUnits, positionHolders, positions, riskCatalog, riskRaci, riskRaciTemplates, risks, users } from "../../db/schema";

/* ============================================================
 * RACI rizik (v1.246, ADR-318): šablona podle kategorie hrozby, předvyplnění rizika ze šablony, úprava
 * u rizika (právě jedno A), držitelé rolí z funkčních míst. Vlastník rizika je vždy R.
 * ============================================================ */

type Ctx = Context<AppEnv>;

/** Držitelé rolí RACI ve společnosti (funkční místa podle bezpečnostních rolí; vrcholné vedení = vedoucí nejvyššího útvaru). */
export async function raciHolders(db: Db, companyId: string): Promise<Record<RaciRole, RaciHolder[]>> {
  const rows = await db
    .select({ id: positions.id, name: positions.name, roles: positions.securityRoles, isManager: positions.isManager, top: isNull(orgUnits.parentId) })
    .from(positions)
    .innerJoin(orgUnits, eq(orgUnits.id, positions.orgUnitId))
    .where(eq(orgUnits.companyId, companyId));
  const ids = rows.map((r) => r.id);
  const hs = ids.length ? await db.select({ p: positionHolders.positionId, n: users.displayName }).from(positionHolders).innerJoin(users, eq(users.id, positionHolders.userId)).where(inArray(positionHolders.positionId, ids)) : [];
  const usersOf = (id: string) => hs.filter((h) => h.p === id).map((h) => h.n);
  const out = Object.fromEntries(RACI_ROLES.map((r) => [r, [] as RaciHolder[]])) as Record<RaciRole, RaciHolder[]>;
  for (const p of rows) {
    const h = { positionId: p.id, name: p.name, users: usersOf(p.id) };
    if (p.isManager && p.top) out.top_management.push(h);
    for (const [role, sec] of Object.entries(RACI_SECURITY_ROLE)) if (p.roles.includes(sec)) out[role as RaciRole].push(h);
  }
  return out;
}

async function customTemplates(db: Db, companyId: string): Promise<Record<string, RaciEntries>> {
  const rows = await db.select().from(riskRaciTemplates).where(eq(riskRaciTemplates.companyId, companyId));
  return Object.fromEntries(rows.map((r) => [r.category, r.entries as RaciEntries]));
}

export function riskRaciRoutes(db: Db) {
  async function riskOf(c: Ctx, id: string) {
    const [r] = await db
      .select({ id: risks.id, companyId: risks.companyId, ownerPositionId: risks.ownerPositionId, category: riskCatalog.category, ownerName: positions.name })
      .from(risks)
      .leftJoin(riskCatalog, eq(riskCatalog.id, risks.threatId))
      .leftJoin(positions, eq(positions.id, risks.ownerPositionId))
      .where(eq(risks.id, id));
    assertScope(c, r?.companyId, "Riziko nenalezeno");
    return r!;
  }
  async function canEdit(c: Ctx, r: { companyId: string; ownerPositionId: string | null }) {
    if (hasPermIn(c, "risks:write", r.companyId)) return true;
    if (!r.ownerPositionId) return false;
    const [h] = await db.select({ n: count() }).from(positionHolders).where(and(eq(positionHolders.positionId, r.ownerPositionId), eq(positionHolders.userId, currentUser(c).id)));
    return h!.n > 0;
  }
  async function dto(c: Ctx, id: string): Promise<RiskRaciDto> {
    const r = await riskOf(c, id);
    const [own] = await db.select().from(riskRaci).where(eq(riskRaci.riskId, id));
    const custom = own ? null : await customTemplates(db, r.companyId);
    const category = r.category && (RACI_CATEGORIES.includes(r.category) || custom?.[r.category]) ? r.category : RACI_DEFAULT_CATEGORY;
    const entries = (own?.entries as RaciEntries | undefined) ?? raciForCategory(category, custom ?? {});
    const holders = await raciHolders(db, r.companyId);
    const regime = (await settingsFor(db, c, r.companyId)).regime ?? "higher";
    return {
      riskId: id,
      category,
      fromTemplate: !own,
      owner: r.ownerPositionId ? { positionId: r.ownerPositionId, name: r.ownerName ?? "" } : null,
      regime,
      rows: RACI_ROLES.map((role) => {
        const letter = entries[role] ?? null;
        const optional = regime === "lower" && RACI_OPTIONAL_LOWER.includes(role);
        return { role, letter, holders: holders[role], optional, missing: !!letter && !holders[role].length && !optional };
      }),
    };
  }

  return new Hono<AppEnv>()
    .use("*", requireModule(db, "risks"))
    .get("/raci/template", requirePerm("risks:read"), zValidator("query", z.object({ companyId: z.string().uuid().optional() })), async (c) => {
      const companyId = targetCompany(c, c.req.valid("query").companyId ?? undefined, "risks:read");
      const custom = await customTemplates(db, companyId);
      const counts = await db
        .select({ category: sql<string>`coalesce(${riskCatalog.category}, '')`, n: count() })
        .from(risks)
        .leftJoin(riskCatalog, eq(riskCatalog.id, risks.threatId))
        .where(eq(risks.companyId, companyId))
        .groupBy(sql`1`);
      const known = new Set([...RACI_CATEGORIES, RACI_DEFAULT_CATEGORY]);
      const nOf = (cat: string) => (cat === RACI_DEFAULT_CATEGORY ? counts.filter((x) => !known.has(x.category)).reduce((s, x) => s + x.n, 0) : (counts.find((x) => x.category === cat)?.n ?? 0));
      const out: RaciTemplateDto = {
        companyId,
        regime: (await settingsFor(db, c, companyId)).regime ?? "higher",
        categories: [...RACI_CATEGORIES, RACI_DEFAULT_CATEGORY].map((category) => ({ category, entries: raciForCategory(category, custom), custom: !!custom[category], risks: nOf(category) })),
        holders: await raciHolders(db, companyId),
      };
      return c.json(out);
    })
    .put("/raci/template", requirePerm("risks:write"), zValidator("json", RaciTemplateInput), async (c) => {
      const input = c.req.valid("json");
      const companyId = targetCompany(c, input.companyId, "risks:write");
      if (![...RACI_CATEGORIES, RACI_DEFAULT_CATEGORY].includes(input.category)) throw new HTTPException(400, { message: "Neznámá kategorie hrozby." });
      await db
        .insert(riskRaciTemplates)
        .values({ companyId, category: input.category, entries: input.entries, updatedById: currentUser(c).id })
        .onConflictDoUpdate({ target: [riskRaciTemplates.companyId, riskRaciTemplates.category], set: { entries: input.entries, updatedById: currentUser(c).id, updatedAt: new Date() } });
      await audit(db, { c, user: currentUser(c), action: "risk.raci_template_updated", details: { companyId, category: input.category, entries: input.entries } });
      return c.json({ ok: true });
    })
    .delete("/raci/template/:category", requirePerm("risks:write"), zValidator("query", z.object({ companyId: z.string().uuid().optional() })), async (c) => {
      const companyId = targetCompany(c, c.req.valid("query").companyId ?? undefined, "risks:write");
      const category = decodeURIComponent(c.req.param("category"));
      await db.delete(riskRaciTemplates).where(and(eq(riskRaciTemplates.companyId, companyId), eq(riskRaciTemplates.category, category)));
      await audit(db, { c, user: currentUser(c), action: "risk.raci_template_reset", details: { companyId, category } });
      return c.json({ ok: true });
    })
    .get("/:id/raci", requirePerm("risks:read"), async (c) => c.json(await dto(c, c.req.param("id"))))
    .put("/:id/raci", requirePerm("risks:read"), zValidator("json", RiskRaciInput), async (c) => {
      const id = c.req.param("id");
      const r = await riskOf(c, id);
      if (!(await canEdit(c, r))) throw new HTTPException(403, { message: "Riziko může upravovat jen vlastník nebo správce rizik" });
      const entries = c.req.valid("json").entries;
      await db
        .insert(riskRaci)
        .values({ riskId: id, entries, updatedById: currentUser(c).id })
        .onConflictDoUpdate({ target: riskRaci.riskId, set: { entries, updatedById: currentUser(c).id, updatedAt: new Date() } });
      await audit(db, { c, user: currentUser(c), action: "risk.raci_updated", entityType: "risk", entityId: id, details: { entries } });
      return c.json(await dto(c, id));
    })
    .delete("/:id/raci", requirePerm("risks:read"), async (c) => {
      const id = c.req.param("id");
      const r = await riskOf(c, id);
      if (!(await canEdit(c, r))) throw new HTTPException(403, { message: "Riziko může upravovat jen vlastník nebo správce rizik" });
      await db.delete(riskRaci).where(eq(riskRaci.riskId, id));
      await audit(db, { c, user: currentUser(c), action: "risk.raci_reset", entityType: "risk", entityId: id });
      return c.json(await dto(c, id));
    });
}

