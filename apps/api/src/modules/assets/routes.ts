import {
  AssetDismissInput,
  AssetInput,
  AssetMergeInput,
  AssetLinkInput,
  AssetListQuery,
  AssetPatch,
  AssetShareInput,
  defaultAssetClass,
  effectiveCia,
  scopeInputProblem,
  type LinkedAssetDto,
  DEVICE_CHECK_BY_ID,
  DeviceChecklist,
  DeviceChecklistInput,
  evaluateDeviceChecklist,
} from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { and, asc, count, desc, eq, exists, getTableColumns, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { currentUser, hasPerm, requireModule, requirePerm } from "../../auth/middleware";
import { audit, type AppEnv } from "../../auth/service";
import { assertScope, hasPermIn, inScope, scopeOf, targetCompany, visibleIds } from "../../auth/scope";
import { findDuplicates, mergeAssets } from "./duplicates";
import { dependenciesOf } from "./graph";
import { buildAssetStatus } from "./status";
import { recomputeHealth } from "../vulnerabilities/service";
import { reassignFindingTasks } from "../sectests/tasks";
import type { Db } from "../../db/client";
import { assetCompanies, assetDuplicateDismissals, assetLinks, assetSoftware, assetSources, assets, companies, orgUnits, users, type AssetRow } from "../../db/schema";
import { docxResponse, htmlToDocx } from "../documents/docx";
import { html, printPage } from "../documents/render";
import { loadScopeOverview, scopeHtml } from "./scope";
import { locationPathOf, placePaths } from "../premises/service";
import { canonicalTags } from "../tags/routes";
import { ApiError } from "../../lib/apiError";

/** Aktivum sdílené do některé ze společností (ADR-085) – podmínka pro dotazy nad `assets`. */
export function sharedInto(ids: string[]): SQL {
  if (!ids.length) return sql`false`;
  return sql`exists (select 1 from asset_companies ac where ac.asset_id = ${assets.id} and ac.company_id in (${sql.join(
    ids.map((x) => sql`${x}`),
    sql`, `,
  )}))`;
}
/** Společnosti, se kterými je aktivum sdílené (pole UUID jako text). */
export const sharedWithSql = sql<string[]>`coalesce((select array_agg(ac.company_id::text order by ac.company_id) from asset_companies ac where ac.asset_id = ${assets.id}), '{}')`;

/** Vidí požadavek aktivum? Vlastní společnost v rozsahu (u `group` i nadřazené), nebo sdílené do rozsahu. */
export async function assetVisible(db: Db, c: Context<AppEnv>, a: { id: string; companyId: string }, group = true): Promise<boolean> {
  const own = group ? (await visibleIds(db, c)).includes(a.companyId) : scopeOf(c).ids.includes(a.companyId);
  if (own) return true;
  const ids = scopeOf(c).ids;
  if (!ids.length) return false;
  const [x] = await db.select({ n: count() }).from(assetCompanies).where(and(eq(assetCompanies.assetId, a.id), inArray(assetCompanies.companyId, ids)));
  return (x?.n ?? 0) > 0;
}

export function assetRoutes(db: Db) {
  async function loadAsset(id: string) {
    const [a] = await db.select().from(assets).where(eq(assets.id, id));
    if (!a) throw new HTTPException(404, { message: "Aktivum nenalezeno" });
    return a;
  }
  /** Aktivum v rozsahu požadavku (jinak 404). */
  async function scopedAsset(c: Context<AppEnv>, id: string) {
    const a = await loadAsset(id);
    assertScope(c, a.companyId, "Aktivum nenalezeno");
    return a;
  }

  /** Uživatel je vlastníkem, technickým garantem nebo zástupcem aktiva (v1.60). */
  const isResponsible = (a: Pick<AssetRow, "ownerUserId" | "technicalOwnerUserId" | "technicalDeputyUserId">, userId: string) =>
    a.ownerUserId === userId || a.technicalOwnerUserId === userId || a.technicalDeputyUserId === userId;

  /** assets:write = vše; assets:write_own = jen aktiva, kde je uživatel vlastníkem nebo technickým garantem. */
  function assertCanEdit(c: Context<AppEnv>, a: Pick<AssetRow, "ownerUserId" | "technicalOwnerUserId" | "technicalDeputyUserId">) {
    if (hasPerm(c, "assets:write")) return;
    if (hasPerm(c, "assets:write_own") && isResponsible(a, currentUser(c).id)) return;
    throw new HTTPException(403, { message: "Nemáte oprávnění upravovat toto aktivum" });
  }

  /** Útvar musí patřit společnosti aktiva (v1.74). */
  async function assertUnitOf(unitId: string | null | undefined, companyId: string) {
    if (!unitId) return;
    const [u] = await db.select({ companyId: orgUnits.companyId }).from(orgUnits).where(eq(orgUnits.id, unitId));
    if (!u || u.companyId !== companyId) throw new HTTPException(400, { message: "Útvar nepatří do společnosti aktiva" });
  }

  /** Útvar podle textu (import, starší formuláře): jen jednoznačná shoda názvu ve společnosti, jinak nic. */
  async function unitByName(name: string, companyId: string): Promise<string | undefined> {
    const rows = await db.select({ id: orgUnits.id }).from(orgUnits).where(and(eq(orgUnits.companyId, companyId), sql`lower(trim(${orgUnits.name})) = ${name.trim().toLowerCase()}`)).limit(2);
    return rows.length === 1 ? rows[0]!.id : undefined;
  }

  /** Přehled stanoveného rozsahu pro tisk / Word za společnosti v rozsahu požadavku. */
  async function scopeDocument(c: Context<AppEnv>) {
    const ids = scopeOf(c).ids;
    const names = ids.length ? (await db.select({ name: companies.name }).from(companies).where(inArray(companies.id, ids))).map((x) => x.name).sort((a, b) => a.localeCompare(b, "cs")) : [];
    return scopeHtml(await loadScopeOverview(db, ids), names, html.esc);
  }

  /** Stanovený rozsah (§ 12): kontrola vstupu a razítko posouzení při změně stavu nebo důvodu. */
  function scopeFields(
    c: Context<AppEnv>,
    assetClass: AssetRow["assetClass"],
    input: { scopeState?: AssetRow["scopeState"]; scopeReason?: string | null },
    prev?: Pick<AssetRow, "scopeState" | "scopeReason">,
  ): Partial<Pick<AssetRow, "scopeState" | "scopeReason" | "scopeReviewedAt" | "scopeReviewedById">> {
    if (input.scopeState === undefined && input.scopeReason === undefined) return {};
    const state = input.scopeState ?? prev?.scopeState ?? "unassessed";
    const reason = state === "excluded" ? (input.scopeReason !== undefined ? input.scopeReason : (prev?.scopeReason ?? null))?.trim() || null : null;
    const problem = scopeInputProblem(assetClass, state, reason);
    if (problem) throw new HTTPException(400, { message: problem });
    const changed = !prev || prev.scopeState !== state || (prev.scopeReason ?? null) !== reason;
    return { scopeState: state, scopeReason: reason, ...(changed ? { scopeReviewedAt: new Date(), scopeReviewedById: currentUser(c).id } : {}) };
  }

  const linkedCols = {
    id: assets.id,
    name: assets.name,
    assetType: assets.assetType,
    assetClass: assets.assetClass,
    criticality: assets.criticality,
    confidentiality: assets.confidentiality,
    integrity: assets.integrity,
    availability: assets.availability,
    note: assetLinks.note,
  };

  return (
    new Hono<AppEnv>()
      .use("*", requireModule(db, "assets"))
      .get("/", requirePerm("assets:read"), zValidator("query", AssetListQuery), async (c) => {
        const q = c.req.valid("query");
        const where: SQL[] = [];
        // withGroup: i aktiva nadřazených společností (sdílené služby holdingu) – pro výběr vazeb
        if (c.req.query("withGroup") === "1") where.push(or(inArray(assets.companyId, await visibleIds(db, c)), sharedInto(scopeOf(c).ids))!);
        // sdílená aktiva holdingu (ADR-085) patří do seznamu i společnostem, se kterými jsou sdílená
        else if (q.shared === "exclude") where.push(inScope(c, assets.companyId));
        else where.push(or(inScope(c, assets.companyId), sharedInto(scopeOf(c).ids))!);
        if (q.assetType) where.push(eq(assets.assetType, q.assetType));
        if (q.assetClass) where.push(eq(assets.assetClass, q.assetClass));
        if (q.criticality) where.push(eq(assets.criticality, q.criticality));
        if (q.ownerUserId) where.push(eq(assets.ownerUserId, q.ownerUserId));
        if (q.responsibleUserId)
          where.push(or(eq(assets.ownerUserId, q.responsibleUserId), eq(assets.technicalOwnerUserId, q.responsibleUserId), eq(assets.technicalDeputyUserId, q.responsibleUserId))!);
        if (q.health) where.push(eq(assets.healthStatus, q.health));
        if (q.scope) where.push(and(eq(assets.assetClass, "primary"), eq(assets.scopeState, q.scope))!);
        // útvar včetně podřízených (v1.74, ADR-167)
        if (q.ownerUnitId)
          where.push(
            sql`${assets.ownerUnitId} in (with recursive sub(id) as (select ${q.ownerUnitId}::uuid union select u.id from org_units u join sub on u.parent_id = sub.id) select id from sub)`,
          );
        if (q.tag) where.push(sql`exists (select 1 from unnest(${assets.tags}) t where lower(t) = ${q.tag.toLowerCase()})`);
        if (q.source)
          where.push(
            exists(
              db
                .select({ one: sql`1` })
                .from(assetSources)
                .where(and(eq(assetSources.assetId, assets.id), eq(assetSources.sourceType, q.source))),
            ),
          );
        if (q.q) {
          const like = `%${q.q}%`;
          where.push(
            or(
              ilike(assets.name, like),
              ilike(assets.hostname, like),
              ilike(assets.serialNumber, like),
              sql`array_to_string(${assets.ipAddresses}, ' ') ilike ${like}`,
              // jméno vlastníka – osoba i starší volný text (v1.165)
              ilike(assets.ownerName, like),
              sql`exists (select 1 from users ou where ou.id = ${assets.ownerUserId} and ou.display_name ilike ${like})`,
            )!,
          );
        }
        const cond = where.length ? and(...where) : undefined;
        const [items, [total]] = await Promise.all([
          db
            .select({ ...getTableColumns(assets), ownerDisplayName: users.displayName, ownerUnitName: orgUnits.name, sharedWith: sharedWithSql })
            .from(assets)
            .leftJoin(users, eq(users.id, assets.ownerUserId))
            .leftJoin(orgUnits, eq(orgUnits.id, assets.ownerUnitId))
            .where(cond)
            .orderBy(
              ...(q.sort === "risk"
                ? [
                    sql`case ${assets.healthStatus} when 'red' then 3 when 'orange' then 2 when 'green' then 1 else 0 end desc`,
                    desc(assets.vulnCritical),
                    desc(assets.vulnHigh),
                    asc(assets.name),
                  ]
                : [asc(assets.name)]),
            )
            .limit(q.limit)
            .offset(q.offset),
          db.select({ n: count() }).from(assets).where(cond),
        ]);
        // umístění v lokalitě / racku (v1.115)
        const paths = await placePaths(db, items);
        return c.json({ items: items.map((i) => ({ ...i, placePath: paths.get(i.id) ?? null })), total: total?.n ?? 0, limit: q.limit, offset: q.offset });
      })

      .get("/stats", requirePerm("assets:read"), async (c) => {
        const [byType, byCriticality, bySource, byClass, [noOwner]] = await Promise.all([
          db.select({ key: assets.assetType, n: count() }).from(assets).where(inScope(c, assets.companyId)).groupBy(assets.assetType),
          db.select({ key: assets.criticality, n: count() }).from(assets).where(inScope(c, assets.companyId)).groupBy(assets.criticality),
          db
            .select({ key: assetSources.sourceType, n: count() })
            .from(assetSources)
            .innerJoin(assets, eq(assets.id, assetSources.assetId))
            .where(inScope(c, assets.companyId))
            .groupBy(assetSources.sourceType),
          db.select({ key: assets.assetClass, n: count() }).from(assets).where(inScope(c, assets.companyId)).groupBy(assets.assetClass),
          db
            .select({ n: count() })
            .from(assets)
            .where(and(inScope(c, assets.companyId), sql`${assets.ownerUserId} is null and ${assets.ownerName} is null`)),
        ]);
        return c.json({ byType, byCriticality, bySource, byClass, withoutOwner: noOwner?.n ?? 0 });
      })

      /* ---------- stanovený rozsah (§ 12 zákona, v1.138, ADR-227) ---------- */
      .get("/scope", requirePerm("assets:read"), async (c) => c.json(await loadScopeOverview(db, scopeOf(c).ids)))
      .get("/scope/print.html", requirePerm("assets:read"), async (c) => {
        const r = await scopeDocument(c);
        return c.html(printPage(r.title, r.body), 200, { "cache-control": "private, no-store" });
      })
      .get("/scope/print.docx", requirePerm("assets:read"), async (c) => {
        const r = await scopeDocument(c);
        return docxResponse(await htmlToDocx(r.body, { title: r.title }), `${r.title}.docx`);
      })

      /* ---------- duplicity (v0.20) ---------- */
      .get("/duplicates", requirePerm("assets:read"), async (c) => c.json(await findDuplicates(db, scopeOf(c).ids)))
      .post("/duplicates/dismiss", requirePerm("assets:write"), zValidator("json", AssetDismissInput), async (c) => {
        const { a, b } = c.req.valid("json");
        const [x, y] = await Promise.all([scopedAsset(c, a), scopedAsset(c, b)]);
        if (x.companyId !== y.companyId || a === b) throw new HTTPException(400, { message: "Neplatná dvojice" });
        const [lo, hi] = a < b ? [a, b] : [b, a];
        await db.insert(assetDuplicateDismissals).values({ companyId: x.companyId, assetA: lo, assetB: hi, dismissedById: currentUser(c).id }).onConflictDoNothing();
        await audit(db, { c, user: currentUser(c), action: "asset.duplicate_dismissed", entityType: "asset", entityId: a, details: { other: b, names: [x.name, y.name] } });
        return c.body(null, 204);
      })
      .post("/merge", requirePerm("assets:delete"), zValidator("json", AssetMergeInput), async (c) => {
        const { keepId, removeId, fillEmpty } = c.req.valid("json");
        if (keepId === removeId) throw new HTTPException(400, { message: "Vyberte dvě různá aktiva" });
        const [keep, remove] = await Promise.all([scopedAsset(c, keepId), scopedAsset(c, removeId)]);
        if (keep.companyId !== remove.companyId) throw new HTTPException(400, { message: "Sloučit lze jen aktiva téže společnosti" });
        if (!hasPermIn(c, "assets:write", keep.companyId) || !hasPermIn(c, "assets:delete", keep.companyId)) throw new HTTPException(403, { message: "Nedostatečná oprávnění" });
        const r = await mergeAssets(db, keep, remove, fillEmpty ?? true);
        await recomputeHealth(db);
        await audit(db, { c, user: currentUser(c), action: "asset.merged", entityType: "asset", entityId: keep.id, details: { removedId: remove.id, removedName: remove.name, keptName: keep.name, ...r } });
        return c.json({ keepId: keep.id, ...r });
      })

      /* ---------- vazby primární ↔ podpůrná ---------- */
      .post("/links", zValidator("json", AssetLinkInput), async (c) => {
        const { primaryId, supportingId, note } = c.req.valid("json");
        if (primaryId === supportingId) throw new HTTPException(400, { message: "Aktivum nemůže podporovat samo sebe" });
        const [p, s] = await Promise.all([loadAsset(primaryId), loadAsset(supportingId)]);
        const vis = await visibleIds(db, c);
        if (!vis.includes(p.companyId) || !vis.includes(s.companyId)) throw new HTTPException(404, { message: "Aktivum nenalezeno" });
        if (p.assetClass !== "primary") throw new ApiError(400, "err.assets.notPrimary", { name: String(p.name) });
        if (s.assetClass !== "supporting") throw new ApiError(400, "err.assets.notSupporting", { name: String(s.name) });
        try {
          assertCanEdit(c, p);
        } catch {
          assertCanEdit(c, s);
        }
        await db
          .insert(assetLinks)
          .values({ primaryId, supportingId, note: note ?? null })
          .onConflictDoUpdate({ target: [assetLinks.primaryId, assetLinks.supportingId], set: { note: note ?? null } });
        await recomputeHealth(db);
        await audit(db, { c, user: currentUser(c), action: "asset.linked", entityType: "asset", entityId: primaryId, details: { supportingId } });
        return c.json({ ok: true }, 201);
      })

      .delete(
        "/links",
        zValidator("query", z.object({ primaryId: z.string().uuid(), supportingId: z.string().uuid() })),
        async (c) => {
          const { primaryId, supportingId } = c.req.valid("query");
          const [p, s] = await Promise.all([loadAsset(primaryId), loadAsset(supportingId)]);
          try {
            assertCanEdit(c, p);
          } catch {
            assertCanEdit(c, s);
          }
          await db.delete(assetLinks).where(and(eq(assetLinks.primaryId, primaryId), eq(assetLinks.supportingId, supportingId)));
          await recomputeHealth(db);
          await audit(db, { c, user: currentUser(c), action: "asset.unlinked", entityType: "asset", entityId: primaryId, details: { supportingId } });
          return c.body(null, 204);
        },
      )

      /** Lokality pro nabídku umístění (v1.76): dosavadní umístění aktiv a místa z map a půdorysů. */
      .get("/locations", requirePerm("assets:read"), async (c) => {
        const [used, maps] = await Promise.all([
          db.selectDistinct({ l: assets.location }).from(assets).where(and(inScope(c, assets.companyId), sql`coalesce(${assets.location}, '') <> ''`)).limit(500),
          db.execute(sql`select distinct concat_ws(' › ', nullif(site, ''), nullif(building, ''), nullif(floor, '')) as l from site_maps where company_id in ${sql`(${sql.join(scopeOf(c).ids.map((i) => sql`${i}::uuid`), sql`, `)})`}`).catch(() => []),
        ]);
        const all = new Set<string>([...used.map((x) => x.l!), ...(maps as unknown as { l: string }[]).map((x) => x.l).filter(Boolean)]);
        return c.json([...all].sort((a, b) => a.localeCompare(b, "cs")));
      })

      /** Souhrn stavu aktiva pro panel na kartě (v1.188, ADR-275). */
      .get("/:id/status", requirePerm("assets:read"), async (c) => {
        const asset = await loadAsset(c.req.param("id"));
        if (!(await assetVisible(db, c, asset))) throw new HTTPException(404, { message: "Aktivum nenalezeno" });
        return c.json(await buildAssetStatus(db, c, asset));
      })

      .get("/:id", requirePerm("assets:read"), async (c) => {
        const id = c.req.param("id");
        const asset = await loadAsset(id);
        if (!(await assetVisible(db, c, asset))) throw new HTTPException(404, { message: "Aktivum nenalezeno" });
        const sharedWith = (await db.select({ id: assetCompanies.companyId }).from(assetCompanies).where(eq(assetCompanies.assetId, id))).map((x) => x.id).sort();
        // sdílené aktivum upravuje jen vlastní společnost (ADR-085)
        const ownerInScope = scopeOf(c).ids.includes(asset.companyId);
        const owner = alias(users, "owner");
        const [sources, software, supports, supportedBy, [ownerRow]] = await Promise.all([
          db
            .select({ sourceType: assetSources.sourceType, sourceRef: assetSources.sourceRef, lastSyncedAt: assetSources.lastSyncedAt })
            .from(assetSources)
            .where(eq(assetSources.assetId, id))
            .orderBy(desc(assetSources.lastSyncedAt)),
          db
            .select({ name: assetSoftware.name, version: assetSoftware.version, vendor: assetSoftware.vendor })
            .from(assetSoftware)
            .where(eq(assetSoftware.assetId, id))
            .orderBy(asc(assetSoftware.name))
            .limit(1000),
          // primární aktiva, která toto (podpůrné) aktivum podporuje
          db
            .select(linkedCols)
            .from(assetLinks)
            .innerJoin(assets, eq(assets.id, assetLinks.primaryId))
            .where(eq(assetLinks.supportingId, id))
            .orderBy(asc(assets.name)),
          // podpůrná aktiva tohoto (primárního) aktiva
          db
            .select(linkedCols)
            .from(assetLinks)
            .innerJoin(assets, eq(assets.id, assetLinks.supportingId))
            .where(eq(assetLinks.primaryId, id))
            .orderBy(asc(assets.name)),
          asset.ownerUserId
            ? db
                .select({ id: owner.id, displayName: owner.displayName, email: owner.email })
                .from(owner)
                .where(eq(owner.id, asset.ownerUserId))
            : Promise.resolve([]),
        ]);
        const techIds = [asset.technicalOwnerUserId, asset.technicalDeputyUserId].filter((x): x is string => !!x);
        const techRows = techIds.length ? await db.select({ id: users.id, displayName: users.displayName, email: users.email }).from(users).where(inArray(users.id, techIds)) : [];
        const techUser = (id: string | null) => techRows.find((u) => u.id === id) ?? null;
        const [unit] = asset.ownerUnitId ? await db.select({ id: orgUnits.id, name: orgUnits.name }).from(orgUnits).where(eq(orgUnits.id, asset.ownerUnitId)) : [];
        return c.json({
          ...asset,
          ownerUnitName: unit?.name ?? null,
          owner: ownerRow ?? null,
          technicalOwner: techUser(asset.technicalOwnerUserId),
          technicalDeputy: techUser(asset.technicalDeputyUserId),
          sources,
          software,
          supports: supports as LinkedAssetDto[],
          supportedBy: supportedBy as LinkedAssetDto[],
          ...(await dependenciesOf(db, id)),
          locationPath: await locationPathOf(db, asset.companyId, id),
          effectiveCia: effectiveCia(asset, supports),
          sharedWith,
          ownedHere: ownerInScope,
          canEdit: ownerInScope && (hasPerm(c, "assets:write") || (hasPerm(c, "assets:write_own") && isResponsible(asset, currentUser(c).id))),
          canShare: ownerInScope && hasPermIn(c, "assets:write", asset.companyId),
        });
      })

      /** Sdílení aktiva s dalšími společnostmi holdingu (ADR-085) – nastavuje vlastní společnost aktiva. */
      .put("/:id/companies", requirePerm("assets:write"), zValidator("json", AssetShareInput), async (c) => {
        const a = await scopedAsset(c, c.req.param("id"));
        if (!hasPermIn(c, "assets:write", a.companyId)) throw new HTTPException(403, { message: "Nedostatečná oprávnění" });
        const ids = [...new Set(c.req.valid("json").companyIds)].filter((x) => x !== a.companyId);
        const accessible = scopeOf(c).accessible;
        if (ids.some((x) => !accessible.includes(x))) throw new HTTPException(400, { message: "Aktivum lze sdílet jen se společnostmi skupiny, ke kterým máte přístup." });
        const before = (await db.select({ id: assetCompanies.companyId }).from(assetCompanies).where(eq(assetCompanies.assetId, a.id))).map((x) => x.id);
        await db.transaction(async (tx) => {
          await tx.delete(assetCompanies).where(eq(assetCompanies.assetId, a.id));
          if (ids.length) await tx.insert(assetCompanies).values(ids.map((companyId) => ({ assetId: a.id, companyId })));
        });
        await audit(db, { c, user: currentUser(c), action: "asset.shared", entityType: "asset", entityId: a.id, details: { name: a.name, before, after: ids } });
        return c.json({ sharedWith: ids.sort() });
      })

      .post("/", requirePerm("assets:write", "assets:write_own"), zValidator("json", AssetInput), async (c) => {
        const { companyId: requested, ...input } = c.req.valid("json");
        const me = currentUser(c);
        const companyId = targetCompany(c, requested);
        // vlastník aktiva smí zakládat jen aktiva, kde je sám vlastníkem
        const ownerUserId = hasPerm(c, "assets:write") ? input.ownerUserId : me.id;
        await assertUnitOf(input.ownerUnitId, companyId);
        if (input.ownerUnitId === undefined && input.ownerName) input.ownerUnitId = await unitByName(input.ownerName, companyId);
        input.tags = await canonicalTags(db, input.tags ?? []);
        const assetClass = input.assetClass ?? defaultAssetClass(input.assetType);
        const scope = scopeFields(c, assetClass, input);
        const created = await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(assets)
            .values({ ...input, ...scope, ...(input.techCategory !== "ot" ? { otLayer: null } : {}), companyId, ownerUserId, assetClass })
            .returning();
          await tx.insert(assetSources).values({ assetId: row!.id, sourceType: "manual", sourceRef: row!.id });
          return row!;
        });
        await recomputeHealth(db);
        await audit(db, { c, user: me, action: "asset.created", entityType: "asset", entityId: created.id, details: { name: created.name } });
        return c.json(created, 201);
      })

      /** Kontrolní seznam zařízení bez agenta (v1.209, ADR-285) – ukládá se do atributů, potvrzení nese datum a autora. */
      .put("/:id/device-checklist", zValidator("json", DeviceChecklistInput), async (c) => {
        const existing = await scopedAsset(c, c.req.param("id"));
        assertCanEdit(c, existing);
        const me = currentUser(c);
        const input = c.req.valid("json");
        const unknown = Object.keys(input.items).filter((k) => !DEVICE_CHECK_BY_ID.has(k));
        if (unknown.length) throw new HTTPException(400, { message: "Neznámá položka kontrolního seznamu" });
        const attrs = (existing.attributes ?? {}) as Record<string, unknown>;
        const prev = DeviceChecklist.safeParse(attrs.deviceChecklist);
        const items = { ...(prev.success && prev.data.profile === input.profile ? prev.data.items : {}) };
        const at = new Date().toISOString();
        for (const [k, v] of Object.entries(input.items)) {
          if (v === null) delete items[k];
          else items[k] = { state: v.state, at, by: me.displayName || me.email || null, note: v.note ?? null };
        }
        const deviceChecklist: DeviceChecklist = { profile: input.profile, items };
        await db.update(assets).set({ attributes: { ...attrs, deviceChecklist }, updatedAt: new Date() }).where(eq(assets.id, existing.id));
        await recomputeHealth(db);
        await audit(db, { c, user: me, action: "asset.device_checklist", entityType: "asset", entityId: existing.id, details: { profile: input.profile, changed: Object.keys(input.items) } });
        return c.json({ deviceChecklist, summary: evaluateDeviceChecklist(deviceChecklist) });
      })

      .patch("/:id", zValidator("json", AssetPatch), async (c) => {
        const existing = await scopedAsset(c, c.req.param("id"));
        assertCanEdit(c, existing);
        const patch = c.req.valid("json");
        if (
          !hasPerm(c, "assets:write") &&
          ((patch.ownerUserId !== undefined && patch.ownerUserId !== existing.ownerUserId) ||
            (patch.technicalOwnerUserId !== undefined && patch.technicalOwnerUserId !== existing.technicalOwnerUserId) ||
            (patch.technicalDeputyUserId !== undefined && patch.technicalDeputyUserId !== existing.technicalDeputyUserId))
        )
          throw new HTTPException(403, { message: "Vlastníka může měnit jen správce aktiv" });
        if (patch.assetClass && patch.assetClass !== existing.assetClass) {
          const [n] = await db
            .select({ n: count() })
            .from(assetLinks)
            .where(or(eq(assetLinks.primaryId, existing.id), eq(assetLinks.supportingId, existing.id)));
          if (n!.n > 0) throw new HTTPException(409, { message: "Třídu nelze změnit, dokud má aktivum vazby. Nejdřív je odeberte." });
        }
        if (!Object.keys(patch).length) return c.json(existing);
        await assertUnitOf(patch.ownerUnitId, existing.companyId);
        if (patch.ownerUnitId === undefined && patch.ownerName && !existing.ownerUnitId) patch.ownerUnitId = await unitByName(patch.ownerName, existing.companyId);
        if (patch.tags) patch.tags = await canonicalTags(db, patch.tags);
        const nextClass = patch.assetClass ?? existing.assetClass;
        // podpůrné aktivum nemá vlastní posouzení rozsahu – při změně třídy na podpůrné se vrátí na „neposouzeno“
        const scope =
          nextClass === "supporting" && existing.scopeState !== "unassessed" && patch.scopeState === undefined
            ? { scopeState: "unassessed" as const, scopeReason: null }
            : scopeFields(c, nextClass, patch, existing);
        const [row] = await db
          .update(assets)
          // vrstva OT (v1.215) jen u kategorie OT
          .set({ ...patch, ...scope, ...((patch.techCategory !== undefined ? patch.techCategory : existing.techCategory) !== "ot" ? { otLayer: null } : {}) })
          .where(eq(assets.id, existing.id))
          .returning();
        // úkoly z nálezů bezpečnostních testů se přesunou na nového garanta / vlastníka (v1.62)
        if (patch.ownerUserId !== undefined || patch.technicalOwnerUserId !== undefined || patch.technicalDeputyUserId !== undefined) await reassignFindingTasks(db, { assetId: existing.id });
        await recomputeHealth(db);
        const [fresh] = await db.select().from(assets).where(eq(assets.id, existing.id));
        await audit(db, { c, user: currentUser(c), action: "asset.updated", entityType: "asset", entityId: existing.id, details: patch });
        return c.json(fresh ?? row);
      })

      .delete("/:id", requirePerm("assets:delete"), async (c) => {
        await scopedAsset(c, c.req.param("id"));
        const [row] = await db
          .delete(assets)
          .where(eq(assets.id, c.req.param("id")))
          .returning({ id: assets.id, name: assets.name });
        if (!row) throw new HTTPException(404, { message: "Aktivum nenalezeno" });
        await audit(db, { c, user: currentUser(c), action: "asset.deleted", entityType: "asset", entityId: row.id, details: { name: row.name } });
        return c.body(null, 204);
      })
  );
}
