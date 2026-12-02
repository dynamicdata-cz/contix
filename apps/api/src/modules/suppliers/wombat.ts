import { WOMBAT_CHECKS, WOMBAT_SYNC_HOURS, WombatReport, type WombatCheckDto, type WombatSourceDto, type WombatSourceInput, type WombatState } from "@contix/shared";
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { decrypt, encrypt } from "../../auth/crypto";
import { appSecret, type Config } from "../../config";
import type { Db } from "../../db/client";
import { companies, controlRequirements, controls, evidence, evidenceControls, evidenceFiles, evidenceRequirements, suppliers, type WombatSourceStored } from "../../db/schema";
import type { FetchLike } from "../discovery/connectors/wazuh";

/* ============================================================
 * Důkazy přístupů dodavatele z Wombatu (v1.140, ADR-230).
 * Stažení jen GET s tokenem (šifrovaně uložený), přesměrování se nesleduje (token nesmí odejít jinam).
 * Nový důkaz (záznam + surový JSON, otisk SHA-256) jen když se obsah změnil; připojí se k požadavkům
 * vyhl. 410 / ISO 27001 podle mapy ID kontrol a k opatřením, která je pokrývají. Stav kontroly z Wombatu
 * je podklad – hodnocení dodavatele zůstává na člověku. Upozornění: nový otisk manifestu (příloha smlouvy)
 * a kontroly „nedoloženo“ (Moje práce).
 * ============================================================ */

const MAX_BYTES = 20_000_000;
const TIMEOUT_MS = 30_000;
type Supplier = typeof suppliers.$inferSelect;

const day = (d: Date) => d.toISOString().slice(0, 10);

export function wombatDto(s: Pick<Supplier, "wombatSource" | "wombatState">): WombatSourceDto | null {
  const src = s.wombatSource;
  if (!src?.url) return null;
  const st = s.wombatState ?? {};
  return {
    url: src.url,
    hasToken: !!src.tokenEnc,
    verifyTls: src.verifyTls,
    hasCa: !!src.caPem,
    autoSync: src.autoSync,
    days: src.days,
    state: st,
    manifestPending: !!st.manifest?.otisk && st.manifestAck !== st.manifest.otisk,
    undocumented: (st.checks ?? []).filter((c) => c.stav === "nedoloženo").map((c) => c.id),
  };
}

/** Uloží zdroj; token: neuvedeno = ponechat, prázdný = odebrat. Změna adresy starý token zahodí, pokud není zadán nový. */
export async function saveWombatSource(db: Db, config: Config, s: Supplier, v: WombatSourceInput) {
  const cur = s.wombatSource;
  const url = v.url.trim().replace(/\/+$/, "");
  const sameUrl = cur?.url === url;
  const tokenEnc = v.token === undefined ? (sameUrl ? (cur?.tokenEnc ?? null) : null) : v.token ? encrypt(v.token, appSecret(config)) : null;
  const caPem = v.caPem === undefined ? (cur?.caPem ?? null) : v.caPem || null;
  const next: WombatSourceStored = { url, tokenEnc, verifyTls: v.verifyTls ?? true, caPem, autoSync: v.autoSync ?? true, days: v.days ?? 30 };
  // jiná adresa = jiný zákazník/instalace: stav i potvrzený manifest se začnou znovu
  await db.update(suppliers).set({ wombatSource: next, ...(sameUrl ? {} : { wombatState: {} }), updatedAt: new Date() }).where(eq(suppliers.id, s.id));
}

export async function removeWombatSource(db: Db, s: Supplier) {
  await db.update(suppliers).set({ wombatSource: null, wombatState: {}, updatedAt: new Date() }).where(eq(suppliers.id, s.id));
}

/** Potvrzení, že otisk manifestu odpovídá příloze smlouvy. */
export async function ackWombatManifest(db: Db, s: Supplier, userName: string, now = new Date()) {
  const st = s.wombatState ?? {};
  if (!st.manifest?.otisk) throw new Error("Wombat neposlal manifest – není co potvrdit");
  await db
    .update(suppliers)
    .set({ wombatState: { ...st, manifestAck: st.manifest.otisk, manifestAckAt: now.toISOString(), manifestAckBy: userName, manifestPrev: null } })
    .where(eq(suppliers.id, s.id));
}

async function download(src: WombatSourceStored, config: Config, fetchImpl: FetchLike, now: Date): Promise<string> {
  const od = day(new Date(now.getTime() - (src.days - 1) * 86_400_000));
  const url = `${src.url}/api/contix/dukazy?od=${od}&do=${day(now)}`;
  const headers: Record<string, string> = { accept: "application/json" };
  if (src.tokenEnc) headers.authorization = `Bearer ${decrypt(src.tokenEnc, appSecret(config))}`;
  const tls = src.caPem ? { ca: src.caPem, rejectUnauthorized: src.verifyTls } : src.verifyTls ? undefined : { rejectUnauthorized: false };
  let res: Response;
  try {
    res = await fetchImpl(url, { method: "GET", headers, redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS), ...(tls ? { tls } : {}) } as never);
  } catch (e) {
    const m = (e as Error).message ?? "";
    if (/certificate|self.signed|CERT_|unable to verify/i.test(m)) throw new Error("Certifikát Wombatu nelze ověřit – vložte certifikační autoritu serveru, nebo (jen v labu) vypněte ověřování TLS");
    if (/timeout|timed out|abort/i.test(m)) throw new Error("Wombat neodpověděl včas");
    throw new Error(`Spojení s Wombatem se nezdařilo: ${m.slice(0, 200)}`);
  }
  if (res.status >= 300 && res.status < 400) throw new Error(`Wombat přesměrovává (HTTP ${res.status}) – zadejte přímou adresu Wombatu`);
  if (res.status === 401 || res.status === 403) throw new Error(`Wombat odmítl token (HTTP ${res.status}) – token je neplatný nebo zneplatněný, vystavte nový u zákazníka ve Wombatu`);
  if (res.status === 404) throw new Error("Na adrese není rozhraní pro CONTIX (HTTP 404) – je Wombat ve verzi 0.16.0 nebo novější?");
  if (!res.ok) throw new Error(`Wombat vrátil HTTP ${res.status}`);
  if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) throw new Error("Odpověď je větší než 20 MB – zkraťte období");
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new Error("Odpověď je větší než 20 MB – zkraťte období");
  return text;
}

/** Otisk obsahu bez data vygenerování a období (klouzavé okno) – nový důkaz jen při skutečné změně. */
const contentDigest = (r: WombatReport) => createHash("sha256").update(JSON.stringify({ m: r.manifest, s: r.souhrn, k: r.kontroly.map((k) => [k.id, k.stav, k.dukazy.length]) })).digest("hex");

/** Stáhne důkazy z Wombatu; při změně obsahu založí důkaz a připojí ho k požadavkům a opatřením. */
export async function syncWombat(db: Db, config: Config, supplierId: string, fetchImpl: FetchLike = fetch as FetchLike, now = new Date(), userId: string | null = null) {
  const [s] = await db.select().from(suppliers).where(eq(suppliers.id, supplierId));
  if (!s?.wombatSource?.url) throw new Error("Dodavatel nemá nastavené napojení na Wombat");
  const prev: WombatState = s.wombatState ?? {};
  const saveState = (st: WombatState) => db.update(suppliers).set({ wombatState: st }).where(eq(suppliers.id, s.id));
  try {
    const text = await download(s.wombatSource, config, fetchImpl, now);
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new Error("Odpověď Wombatu není JSON");
    }
    const parsed = WombatReport.safeParse(raw);
    if (!parsed.success) throw new Error((raw as { format?: unknown })?.format !== undefined && (raw as { format?: unknown }).format !== "wombat-contix-v1" ? "Nepodporovaný formát odpovědi Wombatu (očekáván wombat-contix-v1)" : "Odpověď Wombatu nemá očekávaný tvar (wombat-contix-v1)");
    const r = parsed.data;
    const checks: WombatCheckDto[] = r.kontroly.map((k) => ({ id: k.id, nazev: k.nazev ?? null, ramec: k.ramec ?? null, odkaz: k.odkaz ?? null, stav: k.stav, dukazu: k.dukazy.length, requirementIds: WOMBAT_CHECKS[k.id]?.requirementIds ?? [] }));

    // upozornění: IČO zákazníka ve Wombatu × IČO společnosti dodavatele v CONTIXu, neznámé kontroly
    const warnings: string[] = [];
    const [co] = await db.select({ ico: companies.ico }).from(companies).where(eq(companies.id, s.companyId));
    const ico = (r.zakaznik?.ico ?? "").replace(/\s/g, "");
    if (ico && co?.ico && ico !== co.ico.replace(/\s/g, "")) warnings.push(`IČO zákazníka ve Wombatu (${ico}) neodpovídá IČO společnosti v CONTIXu (${co.ico}) – token je možná od jiného zákazníka.`);
    const unknown = checks.filter((c) => !c.requirementIds.length).map((c) => c.id);
    if (unknown.length) warnings.push(`Kontroly bez mapování na požadavky: ${unknown.join(", ")}.`);

    const otisk = r.manifest?.otisk ?? null;
    const prevOtisk = prev.manifest?.otisk ?? null;
    const digest = contentDigest(r);
    let evidenceId = prev.evidenceId ?? null;
    let evidenceAt = prev.evidenceAt ?? null;
    const created = digest !== prev.digest || !evidenceId;
    if (created) {
      evidenceId = await storeEvidence(db, s, r, checks, text, now, userId);
      evidenceAt = now.toISOString();
    }
    const st: WombatState = {
      ...prev,
      syncedAt: now.toISOString(),
      status: "ok",
      error: null,
      period: { od: r.obdobi.od, do: r.obdobi.do },
      generatedAt: r.vygenerovano ?? null,
      source: { produkt: r.zdroj?.produkt ?? null, verze: r.zdroj?.verze ?? null },
      customer: { nazev: r.zakaznik?.nazev ?? null, ico: r.zakaznik?.ico ?? null },
      supplierName: r.dodavatel?.nazev ?? null,
      manifest: r.manifest
        ? { verze: r.manifest.verze ?? null, otisk: r.manifest.otisk, platnostOd: r.manifest.platnostOd ?? null, platnostDo: r.manifest.platnostDo ?? null, schvalil: r.manifest.schvaleni?.jmeno ?? null, schvalenoCas: r.manifest.schvaleni?.cas ?? null }
        : null,
      manifestPrev: otisk && prevOtisk && otisk !== prevOtisk ? prevOtisk : (prev.manifestPrev ?? null),
      summary: r.souhrn,
      sessions: r.relace.length,
      checks,
      digest,
      evidenceId,
      evidenceAt,
      warnings,
    };
    await saveState(st);
    return { status: "ok" as const, created, evidenceId, checks: checks.length, manifestChanged: !!(otisk && prevOtisk && otisk !== prevOtisk), undocumented: checks.filter((c) => c.stav === "nedoloženo").map((c) => c.id) };
  } catch (e) {
    await saveState({ ...prev, syncedAt: now.toISOString(), status: "error", error: (e as Error).message.slice(0, 500) });
    throw e;
  }
}

/** Důkaz: záznam s popisem a souborem JSON; vazby na požadavky (doloženo / částečně) a jejich opatření ve společnosti. */
async function storeEvidence(db: Db, s: Supplier, r: WombatReport, checks: WombatCheckDto[], text: string, now: Date, userId: string | null) {
  const sm = r.souhrn ?? {};
  const reqIds = [...new Set(checks.filter((c) => c.stav === "doloženo" || c.stav === "částečně").flatMap((c) => c.requirementIds))];
  const lines = [
    `Přístupy dodavatele ${s.name} k zákazníkovi ${r.zakaznik?.nazev ?? ""} podle Wombatu${r.zdroj?.verze ? ` ${r.zdroj.verze}` : ""} za období ${r.obdobi.od} – ${r.obdobi.do}.`,
    r.manifest ? `Manifest ${r.manifest.verze ?? ""}, otisk SHA-256 ${r.manifest.otisk}${r.manifest.platnostDo ? `, platný do ${r.manifest.platnostDo}` : ""}.` : "Bez manifestu (příloha smlouvy chybí).",
    `Relace: ${sm.relaci ?? 0} (zamítnuto ${sm.zamitnuto ?? 0}), techniků ${sm.technici?.length ?? 0}, hodin celkem ${sm.hodinCelkem ?? 0}; připojení ${sm.pripojeni ?? 0}, z toho uloženým účtem ${sm.pripojeniUlozenymUctem ?? 0}.`,
    `Rotace hesel: provedeno ${sm.rotaceHesel?.provedeno ?? 0}, selhalo ${sm.rotaceHesel?.selhalo ?? 0}; stopa: ověřeno ${sm.stopa?.overeno ?? 0}, neplatných ${sm.stopa?.neplatnych ?? 0}.`,
    "Kontroly (podklad z Wombatu, ne konečné hodnocení): " + checks.map((c) => `${c.id} ${c.stav}`).join(", ") + ".",
  ];
  const buf = Buffer.from(text, "utf8");
  return db.transaction(async (tx) => {
    const [ev] = await tx
      .insert(evidence)
      .values({
        companyId: s.companyId,
        title: `Přístupy dodavatele ${s.name} (Wombat) ${r.obdobi.od} – ${r.obdobi.do}`.slice(0, 300),
        description: lines.join("\n"),
        kind: "record",
        collectedAt: day(now),
        periodFrom: /^\d{4}-\d{2}-\d{2}/.test(r.obdobi.od) ? r.obdobi.od.slice(0, 10) : null,
        periodTo: /^\d{4}-\d{2}-\d{2}/.test(r.obdobi.do) ? r.obdobi.do.slice(0, 10) : null,
        createdById: userId,
      })
      .returning({ id: evidence.id });
    await tx.insert(evidenceFiles).values({
      evidenceId: ev!.id,
      filename: `wombat-${(r.zakaznik?.slug ?? "zakaznik").replace(/[^a-z0-9-]/gi, "").slice(0, 60) || "zakaznik"}-${day(now)}.json`,
      mime: "application/json",
      size: buf.length,
      sha256: createHash("sha256").update(buf).digest("hex"),
      content: buf,
      uploadedById: userId,
    });
    if (reqIds.length) {
      await tx.insert(evidenceRequirements).values(reqIds.map((requirementId) => ({ evidenceId: ev!.id, requirementId }))).onConflictDoNothing();
      const ctl = await tx
        .selectDistinct({ id: controls.id })
        .from(controlRequirements)
        .innerJoin(controls, eq(controls.id, controlRequirements.controlId))
        .where(and(eq(controls.companyId, s.companyId), inArray(controlRequirements.requirementId, reqIds)));
      if (ctl.length) await tx.insert(evidenceControls).values(ctl.map((x) => ({ evidenceId: ev!.id, controlId: x.id }))).onConflictDoNothing();
    }
    return ev!.id;
  });
}

/** Plánovač: dodavatelé s Wombatem a automatickým stahováním, od posledního stažení uplynulo 24 h. */
export async function autoWombatSync(db: Db, config: Config, fetchImpl?: FetchLike, now = new Date()) {
  const list = await db
    .select({ id: suppliers.id, s: suppliers.wombatSource, st: suppliers.wombatState })
    .from(suppliers)
    .where(and(isNotNull(suppliers.wombatSource), eq(suppliers.status, "active"), sql`(${suppliers.wombatSource}->>'autoSync')::boolean is not false`));
  let n = 0;
  for (const x of list) {
    if (!x.s?.url) continue;
    const last = x.st?.syncedAt ? Date.parse(x.st.syncedAt) : 0;
    if (now.getTime() - last < WOMBAT_SYNC_HOURS * 3_600_000) continue;
    await syncWombat(db, config, x.id, fetchImpl, now).catch(() => undefined);
    n++;
  }
  return n;
}

/** Upozornění do Moje práce: nový / změněný manifest k potvrzení, kontroly „nedoloženo“, nefunkční napojení. */
export async function wombatObligationItems(db: Db, companyIds: string[]) {
  if (!companyIds.length) return [];
  const rows = await db
    .select({ id: suppliers.id, name: suppliers.name, companyId: suppliers.companyId, src: suppliers.wombatSource, st: suppliers.wombatState })
    .from(suppliers)
    .where(and(inArray(suppliers.companyId, companyIds), isNotNull(suppliers.wombatSource), eq(suppliers.status, "active")));
  const out: { key: string; supplierId: string; name: string; companyId: string; kind: "manifest" | "undocumented" | "error"; ids?: string[]; due: string; error?: string }[] = [];
  for (const r of rows) {
    const d = wombatDto({ wombatSource: r.src, wombatState: r.st });
    if (!d) continue;
    const due = (r.st.syncedAt ?? new Date().toISOString()).slice(0, 10);
    if (d.manifestPending) out.push({ key: `supplier_access:${r.id}:manifest:${r.st.manifest!.otisk.slice(0, 16)}`, supplierId: r.id, name: r.name, companyId: r.companyId, kind: "manifest", due });
    if (d.undocumented.length) out.push({ key: `supplier_access:${r.id}:undocumented`, supplierId: r.id, name: r.name, companyId: r.companyId, kind: "undocumented", ids: d.undocumented, due });
    if (r.st.status === "error") out.push({ key: `supplier_access:${r.id}:error`, supplierId: r.id, name: r.name, companyId: r.companyId, kind: "error", due, error: r.st.error ?? "" });
  }
  return out;
}
