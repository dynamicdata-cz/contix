import {
  REGISTER_KINDS,
  REGISTER_SPEC,
  RegisterInput,
  RegisterPatch,
  registerDataSchema,
  registerDue,
  type Permission,
  type RegisterEntryDto,
  type RegisterKind,
} from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { and, desc, eq, inArray, type SQL } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { currentUser, requireModule, requirePerm } from "../../auth/middleware";
import { audit, type AppEnv } from "../../auth/service";
import { assertScope, inScope, settingsFor, targetCompany } from "../../auth/scope";
import type { Db } from "../../db/client";
import { assets, orgUnits, positions, registerEntries } from "../../db/schema";
import { docxResponse, htmlToDocx } from "../documents/docx";
import { printPage } from "../documents/render";
import { tFor } from "../i18n/service";
import { cancelCommitteeTasks, syncCommitteeTasks } from "./committeeTasks";
import { minutesHtml } from "./minutes";

/* ============================================================
 * Evidence bez vlastního modulu (v1.116, ADR-207): /registers/<cesta druhu>.
 * Každý druh má vlastní router s modulem a oprávněním podle REGISTER_SPEC; údaje druhu jen přes registerDataSchema.
 * ============================================================ */

type Row = typeof registerEntries.$inferSelect;
const today = () => new Date().toISOString().slice(0, 10);

function dto(r: Row, owner: string | null, asset: string | null, day: string): RegisterEntryDto {
  const kind = r.kind as RegisterKind;
  const base = {
    id: r.id,
    companyId: r.companyId,
    kind,
    code: r.code,
    title: r.title,
    eventDate: r.eventDate,
    dueDate: r.dueDate,
    status: r.status,
    ownerPositionId: r.ownerPositionId,
    ownerPositionName: owner,
    assetId: r.assetId,
    assetName: asset,
    data: r.data ?? {},
    updatedAt: r.updatedAt.toISOString(),
  };
  return { ...base, due: registerDue(base, day) };
}

/** Záznamy evidence (pro seznam i povinnosti). */
export async function loadRegister(db: Db, kind: RegisterKind, where?: SQL): Promise<RegisterEntryDto[]> {
  const rows = await db
    .select({ r: registerEntries, owner: positions.name, asset: assets.name })
    .from(registerEntries)
    .leftJoin(positions, eq(positions.id, registerEntries.ownerPositionId))
    .leftJoin(assets, eq(assets.id, registerEntries.assetId))
    .where(and(eq(registerEntries.kind, kind), where))
    .orderBy(desc(registerEntries.eventDate), desc(registerEntries.createdAt));
  const day = today();
  return rows.map((x) => dto(x.r, x.owner, x.asset, day));
}

function cleanData(kind: RegisterKind, data: unknown): Record<string, unknown> {
  const parsed = registerDataSchema(kind).safeParse(data ?? {});
  if (!parsed.success) throw new HTTPException(400, { message: "Neplatné údaje záznamu" });
  return Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined && v !== null && v !== ""));
}

function checkStatus(kind: RegisterKind, status: string | undefined) {
  if (status !== undefined && !REGISTER_SPEC[kind].statuses.includes(status)) throw new HTTPException(400, { message: "Neplatný stav záznamu" });
}

async function checkAsset(db: Db, kind: RegisterKind, assetId: string | null | undefined, companyId: string) {
  if (!assetId) return;
  if (!REGISTER_SPEC[kind].asset) throw new HTTPException(400, { message: "Záznam tohoto druhu nemá aktivum" });
  const [a] = await db.select({ companyId: assets.companyId }).from(assets).where(eq(assets.id, assetId));
  if (!a || a.companyId !== companyId) throw new HTTPException(400, { message: "Aktivum nepatří do společnosti záznamu" });
}

async function checkPosition(db: Db, positionId: string | null | undefined, companyId: string) {
  if (!positionId) return;
  const [p] = await db.select({ companyId: orgUnits.companyId }).from(positions).innerJoin(orgUnits, eq(orgUnits.id, positions.orgUnitId)).where(eq(positions.id, positionId));
  if (!p || p.companyId !== companyId) throw new HTTPException(400, { message: "Funkční místo musí patřit do společnosti záznamu" });
}

function kindRoutes(db: Db, kind: RegisterKind) {
  const spec = REGISTER_SPEC[kind];
  const read = spec.read as Permission;
  const write = spec.write as Permission;
  const one = async (c: Context<AppEnv>, id: string) => {
    const [r] = await db.select().from(registerEntries).where(and(eq(registerEntries.id, id), eq(registerEntries.kind, kind)));
    if (!r) throw new HTTPException(404, { message: "Záznam nenalezen" });
    assertScope(c, r.companyId, "Záznam nenalezen");
    return r;
  };
  const detail = async (id: string) => (await loadRegister(db, kind, eq(registerEntries.id, id)))[0]!;
  const minutes = async (c: Context<AppEnv>, id: string) => {
    if (kind !== "committee_meeting") throw new HTTPException(404, { message: "Záznam nenalezen" });
    const cur = await one(c, id);
    const t = await tFor(db, c);
    const org = (await settingsFor(db, null, cur.companyId)).organizationName;
    const m = minutesHtml(await detail(id), t, org);
    return { ...m, org, html: printPage(m.title, m.body, t.locale) };
  };
  return new Hono<AppEnv>()
    .use("*", requireModule(db, spec.module))
    /** Záznam o průběhu jednání Výboru – tisk a Word (v1.120). */
    .get("/:id/minutes.html", requirePerm(read), async (c) => c.html((await minutes(c, c.req.param("id"))).html, 200, { "cache-control": "private, no-store" }))
    .get("/:id/minutes.docx", requirePerm(read), async (c) => {
      const id = c.req.param("id");
      const m = await minutes(c, id);
      await audit(db, { c, user: currentUser(c), action: "register.minutes_exported", entityType: `register_${kind}`, entityId: id, details: { format: "docx" } });
      return docxResponse(await htmlToDocx(m.html, { title: m.title, headerLine: m.org }), `${m.title}.docx`);
    })
    .get("/", requirePerm(read), async (c) => c.json(await loadRegister(db, kind, inScope(c, registerEntries.companyId))))
    .post("/", requirePerm(write), zValidator("json", RegisterInput), async (c) => {
      const { companyId: requested, data, ...input } = c.req.valid("json");
      const companyId = targetCompany(c, requested, write);
      checkStatus(kind, input.status);
      await checkAsset(db, kind, input.assetId, companyId);
      await checkPosition(db, input.ownerPositionId, companyId);
      const [r] = await db
        .insert(registerEntries)
        .values({ ...input, kind, companyId, data: cleanData(kind, data), createdById: currentUser(c).id })
        .returning();
      if (kind === "committee_meeting") await syncCommitteeTasks(db, r!.id, currentUser(c).id);
      await audit(db, { c, user: currentUser(c), action: "register.created", entityType: `register_${kind}`, entityId: r!.id, details: { title: r!.title, status: r!.status } });
      return c.json(await detail(r!.id), 201);
    })
    .patch("/:id", requirePerm(write), zValidator("json", RegisterPatch), async (c) => {
      const id = c.req.param("id");
      const cur = await one(c, id);
      const { data, ...rest } = c.req.valid("json");
      checkStatus(kind, rest.status);
      if (rest.assetId !== undefined) await checkAsset(db, kind, rest.assetId, cur.companyId);
      if (rest.ownerPositionId !== undefined) await checkPosition(db, rest.ownerPositionId, cur.companyId);
      const input = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)) as Partial<Row>;
      if (data !== undefined) input.data = cleanData(kind, data);
      await db.update(registerEntries).set({ ...input, updatedAt: new Date() }).where(eq(registerEntries.id, id));
      if (kind === "committee_meeting") await syncCommitteeTasks(db, id, currentUser(c).id);
      await audit(db, { c, user: currentUser(c), action: "register.updated", entityType: `register_${kind}`, entityId: id, details: input });
      return c.json(await detail(id));
    })
    .delete("/:id", requirePerm(write), async (c) => {
      const id = c.req.param("id");
      const cur = await one(c, id);
      await db.delete(registerEntries).where(eq(registerEntries.id, id));
      if (kind === "committee_meeting") await cancelCommitteeTasks(db, id);
      await audit(db, { c, user: currentUser(c), action: "register.deleted", entityType: `register_${kind}`, entityId: id, details: { title: cur.title } });
      return c.body(null, 204);
    });
}

export function registerRoutes(db: Db) {
  const app = new Hono<AppEnv>();
  for (const kind of REGISTER_KINDS) app.route(`/${REGISTER_SPEC[kind].path}`, kindRoutes(db, kind));
  return app;
}

/** Záznamy všech druhů pro povinnosti (bez kontroly oprávnění – volající filtruje podle druhu povinnosti). */
export async function registerEntriesOf(db: Db, kind: RegisterKind, companyIds: string[]) {
  if (!companyIds.length) return [];
  return loadRegister(db, kind, inArray(registerEntries.companyId, companyIds));
}
