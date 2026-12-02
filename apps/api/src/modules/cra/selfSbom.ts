import { CONTIX_VERSION, ROOT_COMPANY_ID, parseSbom, type CraSelfMonitorDto } from "@contix/shared";
import { eq } from "drizzle-orm";
import { settingsFor } from "../../auth/scope";
import type { Db } from "../../db/client";
import { appSettings, craComponents, craProducts } from "../../db/schema";
import { findBunLock, sbomFromDisk } from "../../lib/sbom";
import { getOsvSettings, matchProducts } from "./osv";

/* ============================================================
 * CONTIX hlídá sám sebe (v1.133, ADR-222): v kořenové společnosti se založí produkt „CONTIX“ (jen sledování
 * zranitelností, bez povinností podle CRA) se SBOM aktuální verze z bun.lock. Při každé nové verzi se SBOM
 * obnoví a spáruje; denní aktualizace databáze OSV pak hlídá nové zranitelnosti a alerty vytvoří ADR-221.
 * Smazání produktu = vypnutí. Zapnuto ve výchozím stavu.
 * ============================================================ */

const KEY = "cra.selfMonitor";
interface Stored {
  enabled?: boolean;
  productId?: string | null;
  version?: string | null;
  lastAt?: string | null;
  components?: number;
  error?: string | null;
}

async function read(db: Db): Promise<Stored> {
  const [r] = await db.select().from(appSettings).where(eq(appSettings.key, KEY));
  return (r?.value as Stored) ?? {};
}
async function write(db: Db, v: Stored) {
  await db
    .insert(appSettings)
    .values({ key: KEY, value: v })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: v, updatedAt: new Date() } });
}

export async function selfMonitorDto(db: Db): Promise<CraSelfMonitorDto> {
  const s = await read(db);
  const osv = await getOsvSettings(db);
  return {
    enabled: s.enabled !== false,
    productId: s.productId ?? null,
    version: s.version ?? null,
    lastAt: s.lastAt ?? null,
    components: s.components ?? 0,
    error: s.error ?? null,
    osvNpm: osv.ecosystems.includes("npm"),
  };
}

export async function setSelfMonitor(db: Db, enabled: boolean) {
  const s = await read(db);
  await write(db, { ...s, enabled });
  if (enabled) return ensureSelfProduct(db, { force: true });
  return null;
}

/** Smazaný produkt CONTIX = uživatel o sledování nestojí → vypnout (jinak by ho plánovač založil znovu). */
export async function onProductDeleted(db: Db, productId: string) {
  const s = await read(db);
  if (s.productId === productId) await write(db, { ...s, enabled: false, productId: null });
}

/** Lockfile pro testy; v provozu bun.lock z kořene aplikace. */
let lockOverride: string | null = null;
export const setSelfLockForTests = (p: string | null) => void (lockOverride = p);

/**
 * Založí / obnoví produkt CONTIX. Bez `force` jen při změně verze nebo chybějícím produktu.
 * Vrací id produktu, nebo null (vypnuto, modul CRA vypnutý, chyba).
 */
export async function ensureSelfProduct(db: Db, opts: { force?: boolean } = {}): Promise<string | null> {
  const s = await read(db);
  if (s.enabled === false) return null;
  const root = await settingsFor(db, null, ROOT_COMPANY_ID).catch(() => null);
  if (!root || !(root.enabledModules as string[]).includes("cra")) return null;
  let [p] = s.productId ? await db.select().from(craProducts).where(eq(craProducts.id, s.productId)) : [];
  if (p && !opts.force && s.version === CONTIX_VERSION && p.version === CONTIX_VERSION) return p.id;
  try {
    const lock = lockOverride ?? findBunLock();
    if (!lock) throw new Error("bun.lock nenalezen – SBOM CONTIXu nelze sestavit");
    const parsed = parseSbom(JSON.stringify(sbomFromDisk(lock)));
    if (!p) {
      [p] = await db
        .insert(craProducts)
        .values({
          companyId: ROOT_COMPANY_ID,
          code: "CONTIX",
          name: "CONTIX",
          version: CONTIX_VERSION,
          productType: "software",
          role: "distributor",
          status: "on_market",
          oss: true,
          monitorOnly: true,
          category: "default",
          description: "Tato instance CONTIXu – sledování zranitelností jeho komponent (SBOM z bun.lock). Nejde o produkt uváděný na trh, povinnosti podle CRA se neuplatní.",
          manufacturerName: "DynamicData (CONTIX, open source)",
        })
        .returning();
    }
    await db.transaction(async (tx) => {
      await tx.delete(craComponents).where(eq(craComponents.productId, p!.id));
      for (let i = 0; i < parsed.components.length; i += 500)
        await tx.insert(craComponents).values(parsed.components.slice(i, i + 500).map((x) => ({ ...x, name: x.name.slice(0, 300), productId: p!.id })));
      await tx.update(craProducts).set({ version: CONTIX_VERSION, updatedAt: new Date() }).where(eq(craProducts.id, p!.id));
    });
    await matchProducts(db, [p!.id]);
    await write(db, { ...s, enabled: true, productId: p!.id, version: CONTIX_VERSION, lastAt: new Date().toISOString(), components: parsed.components.length, error: null });
    return p!.id;
  } catch (e) {
    await write(db, { ...s, productId: p?.id ?? s.productId ?? null, lastAt: new Date().toISOString(), error: (e as Error).message.slice(0, 500) });
    return null;
  }
}
