/* ============================================================
 * Rychlé vazby po jedné (v1.148 riziko–opatření, v1.151 ostatní dvojice; ADR-238, ADR-241).
 * POST přidá a DELETE odebere jednu vazbu, ostatní vazby záznamu nemění. Druhý záznam musí patřit stejné společnosti
 * (aktivum smí patřit i nadřazené společnosti skupiny nebo být se společností záznamu sdílené – ADR-085, ADR-242).
 * ============================================================ */
import { and, count, eq, inArray } from "drizzle-orm";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { AppEnv } from "../../auth/service";
import type { Db } from "../../db/client";
import { assetCompanies, assets, controls, processes, risks, suppliers } from "../../db/schema";
import { ancestorsOf } from "@contix/shared";
import { getCompanies } from "../../auth/scope";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function assertUuids(...ids: string[]) {
  if (ids.some((x) => !UUID.test(x))) throw new HTTPException(404, { message: "Záznam nenalezen" });
}

export type LinkKind = "assets" | "processes" | "risks" | "controls" | "suppliers";

const TABLE = { processes, risks, controls, suppliers } as const;
const MSG: Record<LinkKind, string> = { assets: "Aktivum nenalezeno", processes: "Proces nenalezen", risks: "Riziko nenalezeno", controls: "Opatření nenalezeno", suppliers: "Dodavatel nenalezen" };

/** Ověří, že druhý záznam vazby existuje a smí se navázat na záznam společnosti `companyId` (jinak 404). */
export async function assertLinkable(db: Db, c: Context<AppEnv>, kind: LinkKind, otherId: string, companyId: string) {
  assertUuids(otherId);
  if (kind === "assets") {
    const [a] = await db.select({ id: assets.id, companyId: assets.companyId }).from(assets).where(eq(assets.id, otherId));
    if (a && (await assetLinkableTo(db, a, companyId))) return;
    throw new HTTPException(404, { message: MSG.assets });
  }
  const t = TABLE[kind];
  const [o] = await db.select({ companyId: t.companyId }).from(t).where(eq(t.id, otherId));
  if (!o || o.companyId !== companyId) throw new HTTPException(404, { message: MSG[kind] });
}

/** Aktivum smí být navázané na záznam společnosti `companyId`: je její, nadřazené společnosti, nebo je s ní sdílené. */
export async function assetLinkableTo(db: Db, a: { id: string; companyId: string }, companyId: string): Promise<boolean> {
  if (a.companyId === companyId) return true;
  if (ancestorsOf(await getCompanies(db), companyId).includes(a.companyId)) return true;
  const [x] = await db.select({ n: count() }).from(assetCompanies).where(and(eq(assetCompanies.assetId, a.id), eq(assetCompanies.companyId, companyId)));
  return (x?.n ?? 0) > 0;
}

/**
 * Hromadné nastavení vazeb (POST/PATCH se seznamem, v1.152, ADR-242): stejné pravidlo jako `assertLinkable`,
 * ale jedním dotazem na druh. Bez seznamu (undefined) se nic neověřuje – vazby se nemění.
 */
export async function assertLinkableAll(db: Db, _c: Context<AppEnv>, kind: LinkKind, ids: string[] | undefined, companyId: string) {
  const uniq = [...new Set(ids ?? [])];
  if (!uniq.length) return;
  assertUuids(...uniq);
  if (kind === "assets") {
    const rows = await db.select({ id: assets.id, companyId: assets.companyId }).from(assets).where(inArray(assets.id, uniq));
    if (rows.length !== uniq.length) throw new HTTPException(404, { message: MSG.assets });
    const allowed = new Set([companyId, ...ancestorsOf(await getCompanies(db), companyId)]);
    const foreign = rows.filter((r) => !allowed.has(r.companyId));
    if (!foreign.length) return;
    const shared = await db
      .select({ id: assetCompanies.assetId })
      .from(assetCompanies)
      .where(and(eq(assetCompanies.companyId, companyId), inArray(assetCompanies.assetId, foreign.map((r) => r.id))));
    if (new Set(shared.map((x) => x.id)).size !== foreign.length) throw new HTTPException(404, { message: MSG.assets });
    return;
  }
  const t = TABLE[kind];
  const rows = await db.select({ companyId: t.companyId }).from(t).where(inArray(t.id, uniq));
  if (rows.length !== uniq.length || rows.some((r) => r.companyId !== companyId)) throw new HTTPException(404, { message: MSG[kind] });
}
