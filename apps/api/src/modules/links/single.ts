/* ============================================================
 * Rychlé vazby po jedné (v1.148 riziko–opatření, v1.151 ostatní dvojice; ADR-238, ADR-241).
 * POST přidá a DELETE odebere jednu vazbu, ostatní vazby záznamu nemění. Druhý záznam musí patřit stejné společnosti
 * (aktivum smí být i sdílené se společností záznamu nebo jinak viditelné uživateli – stejně jako ve výběru aktiv).
 * ============================================================ */
import { and, count, eq } from "drizzle-orm";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { AppEnv } from "../../auth/service";
import type { Db } from "../../db/client";
import { assetCompanies, assets, controls, processes, risks } from "../../db/schema";
import { assetVisible } from "../assets/routes";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function assertUuids(...ids: string[]) {
  if (ids.some((x) => !UUID.test(x))) throw new HTTPException(404, { message: "Záznam nenalezen" });
}

export type LinkKind = "assets" | "processes" | "risks" | "controls";

const TABLE = { processes, risks, controls } as const;
const MSG: Record<LinkKind, string> = { assets: "Aktivum nenalezeno", processes: "Proces nenalezen", risks: "Riziko nenalezeno", controls: "Opatření nenalezeno" };

/** Ověří, že druhý záznam vazby existuje a smí se navázat na záznam společnosti `companyId` (jinak 404). */
export async function assertLinkable(db: Db, c: Context<AppEnv>, kind: LinkKind, otherId: string, companyId: string) {
  assertUuids(otherId);
  if (kind === "assets") {
    const [a] = await db.select({ id: assets.id, companyId: assets.companyId }).from(assets).where(eq(assets.id, otherId));
    if (a && a.companyId === companyId) return;
    if (a) {
      const [x] = await db.select({ n: count() }).from(assetCompanies).where(and(eq(assetCompanies.assetId, a.id), eq(assetCompanies.companyId, companyId)));
      if ((x?.n ?? 0) > 0 || (await assetVisible(db, c, a))) return;
    }
    throw new HTTPException(404, { message: MSG.assets });
  }
  const t = TABLE[kind];
  const [o] = await db.select({ companyId: t.companyId }).from(t).where(eq(t.id, otherId));
  if (!o || o.companyId !== companyId) throw new HTTPException(404, { message: MSG[kind] });
}
