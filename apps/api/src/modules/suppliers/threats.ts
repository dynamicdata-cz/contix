import {
  matchSupplierProducts,
  normalizeProduct,
  normalizeVendor,
  SUPPLIER_THREAT_DUE_DAYS,
  SUPPLIER_THREAT_OPEN,
  supplierThreatKey,
  SupplierProductInput,
  SupplierThreatPatch,
  SupplierThreatReportInput,
  type SupplierThreatCheckResult,
  type SupplierThreatDto,
  type SupplierThreatsDto,
  type SupplierThreatStatus,
  type SupplierThreatSummary,
} from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { currentUser, hasPerm, requireModule, requirePerm } from "../../auth/middleware";
import { scopeOf, visibleIds } from "../../auth/scope";
import { audit, type AppEnv } from "../../auth/service";
import type { Db } from "../../db/client";
import { assets, assetVulnerabilities, positions, supplierAssets, supplierProducts, suppliers, supplierThreatHits, tasks, vulnIntel } from "../../db/schema";

/* ============================================================
 * Dodavatel nebo jeho produkt je aktivně zneužíván (v1.239, ADR-311).
 * Zdroje: katalog CISA KEV (výrobce + produkt), zranitelnosti v KEV na aktivech dodavatele, ruční hlášení.
 * Zásah se shodou produktu nebo aktiva dostane úkol vlastníkovi dodavatele; shoda jen výrobce je návrh.
 * ============================================================ */

type Ctx = Context<AppEnv>;
const OPEN_TASK = ["open", "in_progress"];
const day = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => day(new Date(d.getTime() + n * 86_400_000));

/** Vedoucí funkční místo útvaru, který dodavatele vlastní (řešitel úkolu); jinak bez řešitele. */
async function ownerPosition(db: Db, ownerUnitId: string | null): Promise<string | null> {
  if (!ownerUnitId) return null;
  const [p] = await db
    .select({ id: positions.id })
    .from(positions)
    .where(and(eq(positions.orgUnitId, ownerUnitId), eq(positions.isManager, true)))
    .orderBy(asc(positions.name))
    .limit(1);
  return p?.id ?? null;
}

type SupplierRow = typeof suppliers.$inferSelect;
type HitRow = typeof supplierThreatHits.$inferSelect;

/** Úkol k zásahu (jen otevřený zásah bez úkolu). */
async function taskForHit(db: Db, s: SupplierRow, h: HitRow, userId: string | null, now: Date): Promise<string> {
  const ownerPositionId = await ownerPosition(db, s.ownerUnitId);
  const due = h.dueDate && h.dueDate > day(now) ? h.dueDate : addDays(now, SUPPLIER_THREAT_DUE_DAYS);
  const [t] = await db
    .insert(tasks)
    .values({
      companyId: s.companyId,
      title: `Dodavatel ${s.name}: ${h.title}`.slice(0, 500),
      description: [
        h.detail,
        "Ověřte u dodavatele, zda je produkt nebo služba zasažená, jaký je plán nápravy a zda se to netýká vašich dat a přístupů. Výsledek zapište do záložky Produkty a hrozby u dodavatele (vyřešeno / netýká se se zdůvodněním).",
        `/suppliers/${s.id}?tab=threats`,
      ]
        .filter(Boolean)
        .join("\n\n")
        .slice(0, 10000),
      sourceKind: "supplier",
      sourceId: s.id,
      ownerPositionId,
      dueDate: due,
      priority: h.ransomware || s.significant ? "high" : "medium",
      status: "open",
      createdById: userId,
    })
    .returning({ id: tasks.id });
  await db.update(supplierThreatHits).set({ taskId: t!.id, updatedAt: now }).where(eq(supplierThreatHits.id, h.id));
  return t!.id;
}

async function closeHitTask(db: Db, h: Pick<HitRow, "taskId">, status: SupplierThreatStatus, reason: string | null, now: Date) {
  if (!h.taskId) return;
  await db
    .update(tasks)
    .set({ status: status === "resolved" ? "done" : "cancelled", completedAt: now, completionNote: (status === "resolved" ? "Zásah u dodavatele vyřešen." : `Netýká se: ${reason ?? ""}`).slice(0, 4000), updatedAt: now })
    .where(and(eq(tasks.id, h.taskId), inArray(tasks.status, OPEN_TASK)));
}

/** Vyhodnocení zásahů (všichni dodavatelé nebo jeden): KEV × produkty, KEV × aktiva dodavatele, uzavření vyřešených zranitelností aktiv. */
export async function processSupplierThreats(db: Db, opts: { supplierId?: string; userId?: string | null; now?: Date } = {}): Promise<SupplierThreatCheckResult> {
  const now = opts.now ?? new Date();
  const res: SupplierThreatCheckResult = { created: 0, suggested: 0, resolved: 0, tasks: 0 };
  const sups = await db
    .select()
    .from(suppliers)
    .where(and(eq(suppliers.status, "active"), opts.supplierId ? eq(suppliers.id, opts.supplierId) : undefined));
  if (!sups.length) return res;
  const supById = new Map(sups.map((s) => [s.id, s]));
  const supIds = sups.map((s) => s.id);
  const [products, kev, existing] = await Promise.all([
    db.select().from(supplierProducts).where(inArray(supplierProducts.supplierId, supIds)),
    db
      .select({ cveId: vulnIntel.cveId, vendor: vulnIntel.kevVendor, product: vulnIntel.kevProduct, dateAdded: vulnIntel.kevDateAdded, name: vulnIntel.kevName, description: vulnIntel.kevDescription, action: vulnIntel.kevAction, ransomware: vulnIntel.kevRansomware, due: vulnIntel.kevDueDate })
      .from(vulnIntel)
      .where(and(eq(vulnIntel.kev, true), isNotNull(vulnIntel.kevVendor))),
    db.select().from(supplierThreatHits).where(inArray(supplierThreatHits.supplierId, supIds)),
  ]);
  const have = new Map(existing.map((h) => [`${h.supplierId}\u0000${h.key}`, h]));
  const kevById = new Map(kev.map((k) => [k.cveId, k]));
  const prodById = new Map(products.map((p) => [p.id, p]));
  const insertHit = async (v: typeof supplierThreatHits.$inferInsert) => {
    const [h] = await db.insert(supplierThreatHits).values(v).onConflictDoNothing().returning();
    if (!h) return;
    if (h.status === "suggested") res.suggested++;
    else {
      res.created++;
      await taskForHit(db, supById.get(h.supplierId)!, h, opts.userId ?? null, now);
      res.tasks++;
    }
  };

  // 1) KEV × produkty dodavatelů
  const matches = matchSupplierProducts(
    products.map((p) => ({ id: p.id, supplierId: p.supplierId, vendor: p.vendor, product: p.product, createdAt: p.createdAt.toISOString() })),
    kev.map((k) => ({ cveId: k.cveId, vendor: k.vendor, product: k.product, dateAdded: k.dateAdded })),
  );
  for (const m of matches) {
    const key = supplierThreatKey("kev", m.productId, m.cveId);
    if (have.has(`${m.supplierId}\u0000${key}`)) continue;
    const k = kevById.get(m.cveId)!;
    const p = prodById.get(m.productId)!;
    const s = supById.get(m.supplierId)!;
    await insertHit({
      companyId: s.companyId,
      supplierId: s.id,
      productId: p.id,
      key,
      kind: "kev",
      match: m.match,
      cveId: m.cveId,
      title: `aktivně zneužívaná zranitelnost ${m.cveId} (${k.vendor ?? ""} ${k.product ?? ""})`.replace(/\s+/g, " ").trim(),
      detail: [k.name, k.description, k.action ? `Doporučená náprava (CISA): ${k.action}` : null, `Produkt u dodavatele: ${p.vendor} ${p.product}${p.version ? ` ${p.version}` : ""}`, m.match === "vendor" ? "Shoda jen podle výrobce – potvrďte, zda se týká produktu dodavatele." : null].filter(Boolean).join("\n"),
      ransomware: k.ransomware,
      kevDateAdded: k.dateAdded,
      dueDate: k.due,
      status: m.match === "product" ? "open" : "suggested",
      foundAt: now,
    });
  }

  // 2) zranitelnosti v KEV na aktivech dodavatele (přímý zásah)
  const links = await db.select().from(supplierAssets).where(inArray(supplierAssets.supplierId, supIds));
  const assetIds = [...new Set(links.map((l) => l.assetId))];
  const openVulnKeys = new Set<string>();
  if (assetIds.length) {
    const vulns = await db
      .select({ assetId: assetVulnerabilities.assetId, cveId: assetVulnerabilities.cveId, assetName: assets.name })
      .from(assetVulnerabilities)
      .innerJoin(assets, eq(assets.id, assetVulnerabilities.assetId))
      .innerJoin(vulnIntel, and(eq(vulnIntel.cveId, assetVulnerabilities.cveId), eq(vulnIntel.kev, true)))
      .where(and(inArray(assetVulnerabilities.assetId, assetIds), eq(assetVulnerabilities.status, "open")));
    for (const l of links)
      for (const v of vulns.filter((x) => x.assetId === l.assetId)) {
        const key = supplierThreatKey("asset_vuln", v.assetId, v.cveId);
        openVulnKeys.add(`${l.supplierId}\u0000${key}`);
        if (have.has(`${l.supplierId}\u0000${key}`)) continue;
        const k = kevById.get(v.cveId);
        const s = supById.get(l.supplierId)!;
        await insertHit({
          companyId: s.companyId,
          supplierId: s.id,
          assetId: v.assetId,
          key,
          kind: "asset_vuln",
          match: "asset",
          cveId: v.cveId,
          title: `aktivně zneužívaná zranitelnost ${v.cveId} na aktivu ${v.assetName}`,
          detail: [k?.name, k?.description, k?.action ? `Doporučená náprava (CISA): ${k.action}` : null, "Aktivum je navázané na dodavatele (dodává nebo spravuje ho)."].filter(Boolean).join("\n"),
          ransomware: k?.ransomware ?? false,
          kevDateAdded: k?.dateAdded ?? null,
          dueDate: k?.due ?? null,
          status: "open",
          foundAt: now,
        });
        have.set(`${l.supplierId}\u0000${key}`, {} as HitRow);
      }
  }
  // zranitelnost aktiva už není otevřená → zásah vyřešen
  for (const h of existing)
    if (h.kind === "asset_vuln" && SUPPLIER_THREAT_OPEN.includes(h.status as SupplierThreatStatus) && !openVulnKeys.has(`${h.supplierId}\u0000${h.key}`)) {
      await db.update(supplierThreatHits).set({ status: "resolved", reason: "Zranitelnost aktiva už není otevřená.", decidedAt: now, updatedAt: now }).where(eq(supplierThreatHits.id, h.id));
      await closeHitTask(db, h, "resolved", null, now);
      res.resolved++;
    }
  return res;
}

function hitDto(h: HitRow, extra: { productLabel: string | null; assetName: string | null; taskCode: string | null; taskStatus: string | null }): SupplierThreatDto {
  return {
    id: h.id,
    kind: h.kind as SupplierThreatDto["kind"],
    match: h.match as SupplierThreatDto["match"],
    status: h.status as SupplierThreatStatus,
    cveId: h.cveId,
    title: h.title,
    detail: h.detail,
    ransomware: h.ransomware,
    kevDateAdded: h.kevDateAdded,
    dueDate: h.dueDate,
    reason: h.reason,
    taskId: h.taskId,
    foundAt: h.foundAt.toISOString(),
    decidedAt: h.decidedAt?.toISOString() ?? null,
    ...extra,
  };
}

const STATUS_ORDER: Record<string, number> = { open: 0, in_progress: 1, suggested: 2, not_affected: 3, resolved: 4 };

export function supplierThreatRoutes(db: Db) {
  /** Dodavatel viditelný uživateli (čtení) – vrátí řádek. */
  async function readable(c: Ctx, id: string) {
    const [s] = await db.select().from(suppliers).where(eq(suppliers.id, id));
    if (!s || !(await visibleIds(db, c)).includes(s.companyId)) throw new HTTPException(404, { message: "Dodavatel nenalezen" });
    return s;
  }
  /** Dodavatel v rozsahu pro zápis. */
  async function writable(c: Ctx, id: string) {
    const s = await readable(c, id);
    if (!hasPerm(c, "suppliers:write") || !scopeOf(c).ids.includes(s.companyId)) throw new HTTPException(404, { message: "Dodavatel nenalezen" });
    return s;
  }

  async function view(c: Ctx, s: SupplierRow): Promise<SupplierThreatsDto> {
    const [prods, hits, linked] = await Promise.all([
      db.select({ p: supplierProducts, assetName: assets.name }).from(supplierProducts).leftJoin(assets, eq(assets.id, supplierProducts.assetId)).where(eq(supplierProducts.supplierId, s.id)).orderBy(asc(supplierProducts.vendor), asc(supplierProducts.product)),
      db
        .select({ h: supplierThreatHits, pv: supplierProducts.vendor, pp: supplierProducts.product, assetName: assets.name, seq: tasks.seq, taskStatus: tasks.status })
        .from(supplierThreatHits)
        .leftJoin(supplierProducts, eq(supplierProducts.id, supplierThreatHits.productId))
        .leftJoin(assets, eq(assets.id, supplierThreatHits.assetId))
        .leftJoin(tasks, eq(tasks.id, supplierThreatHits.taskId))
        .where(eq(supplierThreatHits.supplierId, s.id))
        .orderBy(desc(supplierThreatHits.foundAt)),
      db.select({ id: assets.id, name: assets.name, manufacturer: assets.manufacturer, model: assets.model }).from(supplierAssets).innerJoin(assets, eq(assets.id, supplierAssets.assetId)).where(eq(supplierAssets.supplierId, s.id)),
    ]);
    const known = new Set(prods.map(({ p }) => `${normalizeVendor(p.vendor)}\u0000${normalizeProduct(p.product)}`));
    const seen = new Set<string>();
    const suggestions = linked
      .filter((a) => a.manufacturer?.trim() && a.model?.trim())
      .map((a) => ({ vendor: a.manufacturer!.trim(), product: a.model!.trim(), assetId: a.id, assetName: a.name }))
      .filter((x) => {
        const k = `${normalizeVendor(x.vendor)}\u0000${normalizeProduct(x.product)}`;
        if (known.has(k) || seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    const threats = hits
      .map(({ h, pv, pp, assetName, seq, taskStatus }) => hitDto(h, { productLabel: pv ? `${pv} ${pp}` : null, assetName, taskCode: seq != null ? `#${seq}` : null, taskStatus }))
      .sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) || b.foundAt.localeCompare(a.foundAt));
    return {
      products: prods.map(({ p, assetName }) => ({ id: p.id, vendor: p.vendor, product: p.product, version: p.version, assetId: p.assetId, assetName, source: p.source as "manual" | "asset", createdAt: p.createdAt.toISOString() })),
      threats,
      suggestions,
      canEdit: hasPerm(c, "suppliers:write") && scopeOf(c).ids.includes(s.companyId),
    };
  }

  return new Hono<AppEnv>()
    .use("*", requireModule(db, "suppliers"))
    .get("/summary", requirePerm("suppliers:read"), async (c) => {
      const ids = await visibleIds(db, c);
      const rows = ids.length
        ? await db
            .select({ supplierId: supplierThreatHits.supplierId, status: supplierThreatHits.status })
            .from(supplierThreatHits)
            .innerJoin(suppliers, eq(suppliers.id, supplierThreatHits.supplierId))
            .where(and(inArray(supplierThreatHits.companyId, ids), eq(suppliers.status, "active"), inArray(supplierThreatHits.status, ["open", "in_progress", "suggested"])))
        : [];
      const bySupplier: Record<string, number> = {};
      let open = 0,
        suggested = 0;
      for (const r of rows) {
        if (r.status === "suggested") suggested++;
        else {
          open++;
          bySupplier[r.supplierId] = (bySupplier[r.supplierId] ?? 0) + 1;
        }
      }
      const out: SupplierThreatSummary = { bySupplier, suppliers: Object.keys(bySupplier).length, open, suggested };
      return c.json(out);
    })
    .get("/supplier/:id", requirePerm("suppliers:read"), async (c) => c.json(await view(c, await readable(c, c.req.param("id")))))
    .post("/supplier/:id/products", requirePerm("suppliers:write"), zValidator("json", SupplierProductInput), async (c) => {
      const s = await writable(c, c.req.param("id"));
      const i = c.req.valid("json");
      if (i.assetId) {
        const [l] = await db.select().from(supplierAssets).where(and(eq(supplierAssets.supplierId, s.id), eq(supplierAssets.assetId, i.assetId)));
        if (!l) throw new HTTPException(400, { message: "Aktivum není navázané na dodavatele." });
      }
      const [p] = await db.insert(supplierProducts).values({ companyId: s.companyId, supplierId: s.id, vendor: i.vendor, product: i.product, version: i.version ?? null, assetId: i.assetId ?? null, source: i.assetId ? "asset" : "manual", createdById: currentUser(c).id }).returning();
      const r = await processSupplierThreats(db, { supplierId: s.id, userId: currentUser(c).id });
      await audit(db, { c, user: currentUser(c), action: "supplier.product_added", entityType: "supplier", entityId: s.id, details: { vendor: p!.vendor, product: p!.product, ...r } });
      return c.json({ ...(await view(c, s)), check: r }, 201);
    })
    .delete("/products/:productId", requirePerm("suppliers:write"), async (c) => {
      const [p] = await db.select().from(supplierProducts).where(eq(supplierProducts.id, c.req.param("productId")));
      if (!p) throw new HTTPException(404, { message: "Produkt nenalezen" });
      const s = await writable(c, p.supplierId);
      await db.delete(supplierProducts).where(eq(supplierProducts.id, p.id));
      await audit(db, { c, user: currentUser(c), action: "supplier.product_removed", entityType: "supplier", entityId: s.id, details: { vendor: p.vendor, product: p.product } });
      return c.json(await view(c, s));
    })
    .post("/supplier/:id/check", requirePerm("suppliers:write"), async (c) => {
      const s = await writable(c, c.req.param("id"));
      const r = await processSupplierThreats(db, { supplierId: s.id, userId: currentUser(c).id });
      return c.json({ ...(await view(c, s)), check: r });
    })
    .post("/supplier/:id/reports", requirePerm("suppliers:write"), zValidator("json", SupplierThreatReportInput), async (c) => {
      const s = await writable(c, c.req.param("id"));
      const i = c.req.valid("json");
      const now = new Date();
      const [h] = await db
        .insert(supplierThreatHits)
        .values({ companyId: s.companyId, supplierId: s.id, key: supplierThreatKey("manual", crypto.randomUUID(), null), kind: "manual", match: "manual", title: `hlášený incident: ${i.title}`.slice(0, 500), detail: [i.reportedOn ? `Dodavatel oznámil ${i.reportedOn}.` : null, i.detail].filter(Boolean).join("\n") || null, status: "open", foundAt: now })
        .returning();
      await taskForHit(db, s, h!, currentUser(c).id, now);
      await audit(db, { c, user: currentUser(c), action: "supplier.threat_reported", entityType: "supplier", entityId: s.id, details: { title: i.title } });
      return c.json(await view(c, s), 201);
    })
    .patch("/hits/:hitId", requirePerm("suppliers:write"), zValidator("json", SupplierThreatPatch), async (c) => {
      const [h] = await db.select().from(supplierThreatHits).where(eq(supplierThreatHits.id, c.req.param("hitId")));
      if (!h) throw new HTTPException(404, { message: "Zásah nenalezen" });
      const s = await writable(c, h.supplierId);
      const i = c.req.valid("json");
      const now = new Date();
      const me = currentUser(c);
      const final = i.status === "not_affected" || i.status === "resolved";
      await db
        .update(supplierThreatHits)
        .set({ status: i.status, reason: i.reason ?? h.reason, decidedById: final ? me.id : h.decidedById, decidedAt: final ? now : null, updatedAt: now })
        .where(eq(supplierThreatHits.id, h.id));
      // potvrzený návrh nebo znovu otevřený zásah bez úkolu → úkol
      if (!final && !h.taskId) await taskForHit(db, s, { ...h, status: i.status }, me.id, now);
      if (final) await closeHitTask(db, h, i.status, i.reason ?? null, now);
      await audit(db, { c, user: me, action: "supplier.threat_status", entityType: "supplier", entityId: s.id, details: { hit: h.id, cve: h.cveId, from: h.status, to: i.status, reason: i.reason ?? null } });
      return c.json(await view(c, s));
    });
}
