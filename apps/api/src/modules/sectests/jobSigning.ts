import type { SondaSigningDto, SondaSigningKeyDto } from "@contix/shared";
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { decrypt, encrypt } from "../../auth/crypto";
import type { Db } from "../../db/client";
import { appSettings, users } from "../../db/schema";

/* ============================================================
 * Podpis úloh pro sondu TscopiX (v1.243, ADR-315).
 * CONTIX podepíše Ed25519 přesné bajty těla `GET /api/v1/sondy/jobs/next`; sonda s veřejným klíčem v konfiguraci
 * nepodepsanou úlohu odmítne. Klíč je jeden pro celou instanci, soukromá část jen šifrovaně (jako tajemství
 * připojení), nikdy do odpovědi, chyby ani auditu. Výměna: nový klíč podepisuje hned, starý se vyřadí
 * (soukromá část se smaže) a jeho veřejná část zůstane vidět, dokud ji správce neodebere – sondy mohou mít
 * v konfiguraci oba (podle `X-Contix-Key-Id`).
 * ============================================================ */

const KEY = "sectest.jobSigning";

interface StoredKey {
  kid: string;
  /** SPKI DER v base64. */
  spki: string;
  privateKeyEnc: string | null;
  createdAt: string;
  createdById: string | null;
  retiredAt: string | null;
}
interface Stored {
  keys: StoredKey[];
}

async function load(db: Db): Promise<Stored> {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, KEY));
  const v = (row?.value as Partial<Stored> | undefined) ?? {};
  return { keys: Array.isArray(v.keys) ? v.keys : [] };
}
async function save(db: Db, s: Stored) {
  await db
    .insert(appSettings)
    .values({ key: KEY, value: s })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: s, updatedAt: new Date() } });
}

/** Veřejný klíč Ed25519 = posledních 32 bajtů SPKI DER. */
const rawOf = (spki: string) => Buffer.from(spki, "base64").subarray(-32);
const kidOf = (spki: string) => `ctx-${createHash("sha256").update(rawOf(spki)).digest("hex").slice(0, 16)}`;
const pemOf = (spki: string) => `-----BEGIN PUBLIC KEY-----\n${spki.match(/.{1,64}/g)!.join("\n")}\n-----END PUBLIC KEY-----\n`;

export async function signingDto(db: Db): Promise<SondaSigningDto> {
  const s = await load(db);
  const ids = [...new Set(s.keys.map((k) => k.createdById).filter((x): x is string => !!x))];
  const names = new Map(ids.length ? (await db.select({ id: users.id, n: users.displayName }).from(users).where(inArray(users.id, ids))).map((u) => [u.id, u.n]) : []);
  const keys: SondaSigningKeyDto[] = s.keys
    .map((k) => ({ kid: k.kid, publicKey: rawOf(k.spki).toString("base64"), publicKeyPem: pemOf(k.spki), createdAt: k.createdAt, createdByName: k.createdById ? (names.get(k.createdById) ?? null) : null, retiredAt: k.retiredAt, active: !k.retiredAt && !!k.privateKeyEnc }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { active: keys.find((k) => k.active) ?? null, keys };
}

/** Nový klíč (aktivní hned); dosavadní aktivní se vyřadí a jeho soukromá část smaže. */
export async function rotateSigningKey(db: Db, secret: string, userId: string | null): Promise<{ kid: string; retired: string | null }> {
  const s = await load(db);
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const spki = publicKey.export({ format: "der", type: "spki" }).toString("base64");
  const pkcs8 = privateKey.export({ format: "der", type: "pkcs8" }).toString("base64");
  const now = new Date().toISOString();
  const prev = s.keys.find((k) => !k.retiredAt);
  const keys = s.keys.map((k) => (k.retiredAt ? k : { ...k, retiredAt: now, privateKeyEnc: null }));
  const kid = kidOf(spki);
  keys.push({ kid, spki, privateKeyEnc: encrypt(pkcs8, secret), createdAt: now, createdById: userId, retiredAt: null });
  await save(db, { keys });
  return { kid, retired: prev?.kid ?? null };
}

/** Vypnutí podepisování: aktivní klíč se vyřadí (soukromá část smaže). */
export async function retireSigningKey(db: Db): Promise<string | null> {
  const s = await load(db);
  const prev = s.keys.find((k) => !k.retiredAt);
  if (!prev) return null;
  const now = new Date().toISOString();
  await save(db, { keys: s.keys.map((k) => (k.retiredAt ? k : { ...k, retiredAt: now, privateKeyEnc: null })) });
  return prev.kid;
}

/** Odebrání vyřazeného klíče ze seznamu (aktivní odebrat nejde). */
export async function removeSigningKey(db: Db, kid: string): Promise<"removed" | "active" | "missing"> {
  const s = await load(db);
  const k = s.keys.find((x) => x.kid === kid);
  if (!k) return "missing";
  if (!k.retiredAt) return "active";
  await save(db, { keys: s.keys.filter((x) => x.kid !== kid) });
  return "removed";
}

/** Podpis přesných bajtů těla aktivním klíčem; null = podepisování vypnuté. */
export async function signJobBody(db: Db, secret: string, body: string): Promise<{ kid: string; signature: string } | null> {
  const k = (await load(db)).keys.find((x) => !x.retiredAt && x.privateKeyEnc);
  if (!k) return null;
  const key = createPrivateKey({ key: Buffer.from(decrypt(k.privateKeyEnc!, secret), "base64"), format: "der", type: "pkcs8" });
  return { kid: k.kid, signature: sign(null, Buffer.from(body, "utf8"), key).toString("base64") };
}

/** Pro testy a kontrolu: ověření podpisu veřejným klíčem (raw base64). */
export function verifyJobBody(publicKeyB64: string, body: string, signature: string): boolean {
  const der = Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(publicKeyB64, "base64")]);
  const key = createPublicKey({ key: der, format: "der", type: "spki" });
  return verify(null, Buffer.from(body, "utf8"), key, Buffer.from(signature, "base64"));
}
