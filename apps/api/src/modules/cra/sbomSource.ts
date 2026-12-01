import { parseSbom, type SbomSourceDto, type SbomSourceInput, type SbomSourceState } from "@contix/shared";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { decrypt, encrypt } from "../../auth/crypto";
import { appSecret, type Config } from "../../config";
import type { Db } from "../../db/client";
import { craComponents, craProducts, type SbomSourceStored } from "../../db/schema";
import type { FetchLike } from "../discovery/connectors/wazuh";
import { matchProducts } from "./osv";

/* ============================================================
 * Zdroj SBOM z adresy (v1.130, ADR-220): CONTIX si SBOM produktu stahuje sám – např. z Wombatu
 * (/api/system/sbom) nebo z buildu výrobce. Jen čtení (GET), token jen šifrovaně, přesměrování se nesleduje
 * (token nesmí odejít jinam). Komponenty se nahradí, jen když se SBOM změnil; ručně nahraný SBOM se bez
 * výslovného nahrazení nepřepíše (jako u Harboru, ADR-201).
 * ============================================================ */

/** Nejvýš 10 MB (stejně jako ruční nahrání SBOM). */
const MAX_BYTES = 10_000_000;
const TIMEOUT_MS = 30_000;
/** Plánovač: stažení jednou za den. */
export const SBOM_SOURCE_HOURS = 24;

type Product = typeof craProducts.$inferSelect;

export function sbomSourceDto(p: Pick<Product, "sbomSource" | "sbomSourceState">): SbomSourceDto | null {
  const s = p.sbomSource;
  if (!s?.url) return null;
  return { url: s.url, hasToken: !!s.tokenEnc, verifyTls: s.verifyTls, hasCa: !!s.caPem, autoSync: s.autoSync, state: p.sbomSourceState ?? {} };
}

/** Uloží zdroj; token: neuvedeno = ponechat, prázdný = odebrat; CA obdobně. Změna adresy starý token zahodí, pokud není zadán nový. */
export async function saveSbomSource(db: Db, config: Config, p: Product, v: SbomSourceInput) {
  const cur = p.sbomSource;
  const url = v.url.trim();
  const sameUrl = cur?.url === url;
  const tokenEnc = v.token === undefined ? (sameUrl ? (cur?.tokenEnc ?? null) : null) : v.token ? encrypt(v.token, appSecret(config)) : null;
  const caPem = v.caPem === undefined ? (cur?.caPem ?? null) : v.caPem || null;
  const next: SbomSourceStored = { url, tokenEnc, verifyTls: v.verifyTls ?? true, caPem, autoSync: v.autoSync ?? true };
  await db.update(craProducts).set({ sbomSource: next, ...(sameUrl ? {} : { sbomSourceState: p.sbomSourceState?.fromSource ? { fromSource: true } : {} }), updatedAt: new Date() }).where(eq(craProducts.id, p.id));
}

export async function removeSbomSource(db: Db, p: Product) {
  await db.update(craProducts).set({ sbomSource: null, sbomSourceState: {}, updatedAt: new Date() }).where(eq(craProducts.id, p.id));
}

/** Otisk seznamu komponent – nezávisí na pořadí ani na čase vytvoření SBOM. */
export function componentsDigest(list: { name: string; version?: string | null; purl?: string | null }[]) {
  const keys = list.map((c) => `${c.purl ?? ""}|${c.name}|${c.version ?? ""}`).sort();
  return createHash("sha256").update(keys.join("\n")).digest("hex");
}

/** Verze produktu, jak ji uvádí SBOM (pro přehled; do produktu se nezapisuje). */
function sbomVersionOf(doc: unknown): string | null {
  const o = doc as { metadata?: { component?: { version?: unknown } }; name?: unknown } | null;
  const v = o?.metadata?.component?.version ?? null;
  return typeof v === "string" ? v.slice(0, 100) : null;
}

async function download(s: SbomSourceStored, config: Config, fetchImpl: FetchLike): Promise<string> {
  const headers: Record<string, string> = { accept: "application/vnd.cyclonedx+json, application/spdx+json, application/json" };
  if (s.tokenEnc) headers.authorization = `Bearer ${decrypt(s.tokenEnc, appSecret(config))}`;
  const tls = s.caPem ? { ca: s.caPem, rejectUnauthorized: s.verifyTls } : s.verifyTls ? undefined : { rejectUnauthorized: false };
  let res: Response;
  try {
    res = await fetchImpl(s.url, { method: "GET", headers, redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS), ...(tls ? { tls } : {}) } as never);
  } catch (e) {
    const m = (e as Error).message ?? "";
    if (/certificate|self.signed|CERT_|unable to verify/i.test(m)) throw new Error("Certifikát serveru nelze ověřit – vložte certifikační autoritu serveru, nebo (jen v labu) vypněte ověřování TLS");
    if (/timeout|timed out|abort/i.test(m)) throw new Error("Server neodpověděl včas");
    throw new Error(`Spojení se nezdařilo: ${m.slice(0, 200)}`);
  }
  if (res.status >= 300 && res.status < 400) throw new Error(`Server přesměrovává (HTTP ${res.status}) – zadejte přímou adresu SBOM`);
  if (res.status === 401 || res.status === 403) throw new Error(`Server odmítl přístup (HTTP ${res.status}) – zkontrolujte token`);
  if (res.status === 404) throw new Error("SBOM na adrese nenalezen (HTTP 404)");
  if (!res.ok) throw new Error(`Server vrátil HTTP ${res.status}`);
  if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) throw new Error("SBOM je větší než 10 MB");
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new Error("SBOM je větší než 10 MB");
  return text;
}

/** Stáhne SBOM produktu z adresy; komponenty nahradí jen při změně (a ruční SBOM jen s `replace`). */
export async function syncSbomSource(db: Db, config: Config, productId: string, fetchImpl: FetchLike = fetch as FetchLike, now = new Date(), opts: { replace?: boolean } = {}) {
  const [p] = await db.select().from(craProducts).where(eq(craProducts.id, productId));
  if (!p?.sbomSource?.url) throw new Error("Produkt nemá nastavený zdroj SBOM");
  const prev: SbomSourceState = p.sbomSourceState ?? {};
  const saveState = (state: SbomSourceState) => db.update(craProducts).set({ sbomSourceState: state }).where(eq(craProducts.id, p.id));
  try {
    const text = await download(p.sbomSource, config, fetchImpl);
    let parsed: ReturnType<typeof parseSbom>;
    let doc: unknown = null;
    try {
      doc = JSON.parse(text);
      parsed = parseSbom(text);
    } catch {
      throw new Error("Odpověď není SBOM (CycloneDX nebo SPDX JSON)");
    }
    if (parsed.format !== "cyclonedx" && parsed.format !== "spdx") throw new Error("Odpověď není SBOM (CycloneDX nebo SPDX JSON)");
    if (!parsed.components.length) throw new Error("SBOM neobsahuje žádné komponenty");
    const digest = componentsDigest(parsed.components);
    const base = { syncedAt: now.toISOString(), error: null, components: parsed.components.length, digest, sbomVersion: sbomVersionOf(doc) };
    const [cnt] = await db.select({ n: sql<number>`count(*)::int` }).from(craComponents).where(eq(craComponents.productId, p.id));
    const hasComponents = (cnt?.n ?? 0) > 0;
    if (hasComponents && !prev.fromSource && !opts.replace) {
      const state: SbomSourceState = { ...base, status: "manual", fromSource: false };
      await saveState(state);
      return { ...state, imported: false };
    }
    if (hasComponents && prev.fromSource && prev.digest === digest && !opts.replace) {
      const state: SbomSourceState = { ...base, status: "unchanged", fromSource: true };
      await saveState(state);
      return { ...state, imported: false };
    }
    await db.transaction(async (tx) => {
      await tx.delete(craComponents).where(eq(craComponents.productId, p.id));
      for (let i = 0; i < parsed.components.length; i += 500) await tx.insert(craComponents).values(parsed.components.slice(i, i + 500).map((x) => ({ ...x, name: x.name.slice(0, 300), productId: p.id })));
      // komponenty už nejsou z Harboru (ruční SBOM i SBOM z adresy mají přednost, ADR-201)
      if (p.harborState?.sbomFromHarbor) await tx.update(craProducts).set({ harborState: { ...p.harborState, sbomFromHarbor: false } }).where(eq(craProducts.id, p.id));
    });
    const m = await matchProducts(db, [p.id]);
    const state: SbomSourceState = { ...base, status: "imported", fromSource: true };
    await saveState(state);
    return { ...state, imported: true, matches: m.matches };
  } catch (e) {
    await saveState({ ...prev, syncedAt: now.toISOString(), status: "error", error: (e as Error).message.slice(0, 500) });
    throw e;
  }
}

/** Plánovač: produkty se zdrojem SBOM a automatickým stahováním, od posledního stažení uplynulo 24 h. */
export async function autoSbomSourceSync(db: Db, config: Config, fetchImpl?: FetchLike, now = new Date()) {
  const list = await db
    .select({ id: craProducts.id, s: craProducts.sbomSource, st: craProducts.sbomSourceState })
    .from(craProducts)
    .where(and(isNotNull(craProducts.sbomSource), sql`(${craProducts.sbomSource}->>'autoSync')::boolean is not false`));
  let n = 0;
  for (const p of list) {
    if (!p.s?.url) continue;
    const last = p.st?.syncedAt ? Date.parse(p.st.syncedAt) : 0;
    if (now.getTime() - last < SBOM_SOURCE_HOURS * 3_600_000) continue;
    await syncSbomSource(db, config, p.id, fetchImpl, now).catch(() => undefined);
    n++;
  }
  return n;
}
