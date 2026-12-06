import { TSCOPIX_DEFAULT_CATALOG, TscopixVektorDefInput, type TscopixStep, type TscopixVektorDefDto } from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { createHash } from "node:crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { currentUser, requirePerm } from "../../auth/middleware";
import { hasPermIn, targetCompany } from "../../auth/scope";
import { audit, type AppEnv } from "../../auth/service";
import type { Db } from "../../db/client";
import { connections, tscopixVektors, users } from "../../db/schema";

/* ============================================================
 * Katalog vektorů TscopiX (v1.157, ADR-247): CONTIX je autoritativní zdroj definic vektorů.
 * Katalog patří společnosti; připojení (sonda) může spouštět všechny zapnuté vektory, nebo jen vybrané.
 * Sonda si katalog stahuje `GET /api/v1/sondy/vektory` (ETag = catalogVersion, 304 beze změny).
 * `invasive` u kroku je autoritativní – na něm stojí guardrail TscopiX (invazivní krok jen po schválení v CONTIXu).
 * ============================================================ */

type Row = typeof tscopixVektors.$inferSelect;
type ConnRow = typeof connections.$inferSelect;
type ConnCfg = { vektorIds?: string[] | null; sonda?: { tools?: string[] | null } };

/** Výchozí katalog se společnosti založí při prvním použití (stejné vektory jako vzorové configs TscopiX). */
export async function ensureCatalog(db: Db, companyId: string) {
  const [one] = await db.select({ id: tscopixVektors.id }).from(tscopixVektors).where(eq(tscopixVektors.companyId, companyId)).limit(1);
  if (one) return;
  const ins = await db
    .insert(tscopixVektors)
    .values(TSCOPIX_DEFAULT_CATALOG.map((v) => ({ companyId, vektorId: v.id, name: v.name, version: v.version, description: v.description, steps: v.steps })))
    .onConflictDoNothing()
    .returning({ id: tscopixVektors.id });
  if (ins.length) await audit(db, { action: "sectest.tscopix_catalog_seeded", entityType: "company", entityId: companyId, details: { vektors: TSCOPIX_DEFAULT_CATALOG.map((v) => v.id) } });
}

export async function catalogRows(db: Db, companyId: string): Promise<Row[]> {
  await ensureCatalog(db, companyId);
  return db.select().from(tscopixVektors).where(eq(tscopixVektors.companyId, companyId)).orderBy(asc(tscopixVektors.vektorId));
}

/** Definice ve tvaru, který očekává TscopiX (`vektor.Validate`). */
export const wireVektor = (r: Row) => ({
  id: r.vektorId,
  name: r.name,
  version: r.version,
  ...(r.description ? { description: r.description } : {}),
  steps: r.steps.map((s) => ({ tool: s.tool, params: s.params ?? {}, invasive: !!s.invasive })),
});

/**
 * Katalog pro sondu: zapnuté vektory společnosti, omezené výběrem připojení (`vektorIds`) a nástroji,
 * které sonda hlásí v heartbeatu (`tools`; nehlásí-li je, bez filtru).
 */
export function catalogForConn(conn: ConnRow, rows: Row[]) {
  const c = (conn.config ?? {}) as ConnCfg;
  const allow = c.vektorIds ? new Set(c.vektorIds) : null;
  const tools = c.sonda?.tools?.length ? new Set(c.sonda.tools) : null;
  const vektory = rows.filter((r) => r.enabled && (!allow || allow.has(r.vektorId)) && (!tools || r.steps.every((s) => tools.has(s.tool)))).map(wireVektor);
  return { catalogVersion: catalogVersion(vektory), vektory };
}

/** Verze katalogu = otisk obsahu (stejný obsah = stejná verze, i po restartu); TscopiX ji bere jako neprůhledný ETag. */
export const catalogVersion = (vektory: ReturnType<typeof wireVektor>[]) => `c-${createHash("sha256").update(JSON.stringify(vektory)).digest("hex").slice(0, 16)}`;

/** 1.0 → 1.1, 2 → 2.1, 1.0-beta → 1.0-beta.1 */
export function bumpVersion(v: string) {
  const m = v.match(/^(\d+)\.(\d+)$/);
  if (m) return `${m[1]}.${Number(m[2]) + 1}`;
  return /^\d+$/.test(v) ? `${v}.1` : `${v || "1.0"}.1`;
}

const sameSteps = (a: TscopixStep[] | Row["steps"], b: TscopixStep[] | Row["steps"]) => JSON.stringify(a.map(wireStep)) === JSON.stringify(b.map(wireStep));
const wireStep = (s: { tool: string; params?: Record<string, string>; invasive?: boolean }) => ({ tool: s.tool, params: Object.fromEntries(Object.entries(s.params ?? {}).sort()), invasive: !!s.invasive });

async function dtos(db: Db, rows: Row[]): Promise<TscopixVektorDefDto[]> {
  const ids = [...new Set(rows.map((r) => r.updatedById).filter((x): x is string => !!x))];
  const names = ids.length ? await db.select({ id: users.id, name: users.displayName }).from(users).where(inArray(users.id, ids)) : [];
  return rows.map((r) => ({
    id: r.id,
    vektorId: r.vektorId,
    companyId: r.companyId,
    name: r.name,
    version: r.version,
    description: r.description,
    enabled: r.enabled,
    steps: r.steps.map(wireStep) as TscopixStep[],
    invasive: r.steps.some((s) => s.invasive),
    updatedAt: r.updatedAt.toISOString(),
    updatedBy: names.find((n) => n.id === r.updatedById)?.name ?? null,
  }));
}

/** Správa katalogu (Bezpečnostní testy → TscopiX → Katalog vektorů). Čtení `sectests:read`, změny `admin:settings`. */
export function tscopixCatalogRoutes(db: Db) {
  const rowOf = async (c: Parameters<typeof currentUser>[0], id: string) => {
    const [r] = await db.select().from(tscopixVektors).where(eq(tscopixVektors.id, id));
    if (!r || !hasPermIn(c, "admin:settings", r.companyId)) throw new HTTPException(404, { message: "Vektor nenalezen" });
    return r;
  };
  return new Hono<AppEnv>()
    .get("/", requirePerm("sectests:read"), async (c) => {
      const companyId = targetCompany(c, c.req.query("companyId") || null);
      return c.json(await dtos(db, await catalogRows(db, companyId)));
    })
    /** Doplní do katalogu společnosti vzorové vektory, které v něm chybějí (v1.158) – existující nemění. */
    .post("/defaults", requirePerm("admin:settings"), async (c) => {
      const companyId = targetCompany(c, c.req.query("companyId") || null);
      if (!hasPermIn(c, "admin:settings", companyId)) throw new HTTPException(404, { message: "Společnost nenalezena" });
      await ensureCatalog(db, companyId);
      const user = currentUser(c);
      const added = await db
        .insert(tscopixVektors)
        .values(TSCOPIX_DEFAULT_CATALOG.map((v) => ({ companyId, vektorId: v.id, name: v.name, version: v.version, description: v.description, steps: v.steps, updatedById: user.id })))
        .onConflictDoNothing()
        .returning({ vektorId: tscopixVektors.vektorId });
      if (added.length) await audit(db, { c, user, action: "sectest.tscopix_catalog_defaults_added", entityType: "company", entityId: companyId, details: { vektors: added.map((a) => a.vektorId) } });
      return c.json({ added: added.map((a) => a.vektorId) });
    })
    .post("/", requirePerm("admin:settings"), zValidator("json", TscopixVektorDefInput), async (c) => {
      const companyId = targetCompany(c, c.req.query("companyId") || null);
      if (!hasPermIn(c, "admin:settings", companyId)) throw new HTTPException(404, { message: "Společnost nenalezena" });
      await ensureCatalog(db, companyId);
      const i = c.req.valid("json");
      const [dup] = await db.select({ id: tscopixVektors.id }).from(tscopixVektors).where(and(eq(tscopixVektors.companyId, companyId), eq(tscopixVektors.vektorId, i.id)));
      if (dup) throw new HTTPException(409, { message: `Vektor ${i.id} už v katalogu je` });
      const user = currentUser(c);
      const [r] = await db
        .insert(tscopixVektors)
        .values({ companyId, vektorId: i.id, name: i.name, version: i.version || "1.0", description: i.description, enabled: i.enabled, steps: i.steps, updatedById: user.id })
        .returning();
      await audit(db, { c, user, action: "sectest.tscopix_vektor_created", entityType: "tscopix_vektor", entityId: r!.id, details: { vektor: i.id, version: r!.version, steps: i.steps.map((s) => `${s.tool}${s.invasive ? " (invazivní)" : ""}`) } });
      return c.json((await dtos(db, [r!]))[0], 201);
    })
    .put("/:id", requirePerm("admin:settings"), zValidator("json", TscopixVektorDefInput), async (c) => {
      const cur = await rowOf(c, c.req.param("id"));
      const i = c.req.valid("json");
      if (i.id !== cur.vektorId) throw new HTTPException(400, { message: "ID vektoru nelze změnit – sondy a běhy se na něj odkazují; založte nový vektor" });
      const changed = !sameSteps(cur.steps, i.steps);
      // změna kroků bez ruční změny verze → verze se zvýší, ať sonda i audit vidí novou definici
      const version = i.version && i.version !== cur.version ? i.version : changed ? bumpVersion(cur.version) : cur.version;
      const user = currentUser(c);
      const [r] = await db
        .update(tscopixVektors)
        .set({ name: i.name, version, description: i.description, enabled: i.enabled, steps: i.steps, updatedById: user.id, updatedAt: new Date() })
        .where(eq(tscopixVektors.id, cur.id))
        .returning();
      const invasiveChange = cur.steps.some((s) => s.invasive) !== i.steps.some((s) => s.invasive);
      await audit(db, {
        c,
        user,
        action: "sectest.tscopix_vektor_updated",
        entityType: "tscopix_vektor",
        entityId: cur.id,
        details: { vektor: cur.vektorId, version: `${cur.version} → ${version}`, stepsChanged: changed, invasiveChanged: invasiveChange || undefined, enabled: i.enabled !== cur.enabled ? i.enabled : undefined },
      });
      return c.json((await dtos(db, [r!]))[0]);
    })
    .delete("/:id", requirePerm("admin:settings"), async (c) => {
      const cur = await rowOf(c, c.req.param("id"));
      await db.delete(tscopixVektors).where(eq(tscopixVektors.id, cur.id));
      await audit(db, { c, user: currentUser(c), action: "sectest.tscopix_vektor_deleted", entityType: "tscopix_vektor", entityId: cur.id, details: { vektor: cur.vektorId, version: cur.version } });
      return c.json({ ok: true });
    });
}
