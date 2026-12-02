import { SEVERITY_LEVEL } from "@contix/shared";
import { and, eq, gt, inArray, like, notInArray, sql } from "drizzle-orm";
import type { Db } from "../../db/client";
import { alertSuggestions, appSettings, craFindings, craProducts, craReports, vulnIntel } from "../../db/schema";

/* ============================================================
 * Alert z kontroly SBOM (v1.132, ADR-221).
 * Nový nález zranitelnosti komponenty produktu (OSV, CSAF, Harbor …) → alert SOC se zdrojem „sbom“
 * (jeden na nález, skupina `sbom:<id nálezu>`, nikdy znovu). Upozornění odešle běžný notifikátor nových alertů.
 * Aktivně zneužívaná zranitelnost (KEV) u produktu, kde je společnost výrobcem → hlášení podle čl. 14 CRA
 * (druh „vulnerability“, lhůty hlídá stávající povinnost cra_report).
 * Nález, který produkt už neovlivňuje (zmizel ze SBOM, VEX „nezasaženo“ / „opraveno“) → otevřený alert se zavře.
 * Při prvním běhu se uloží výchozí okamžik – starší nálezy alerty nevytvoří (žádná lavina po aktualizaci).
 * ============================================================ */

const SINCE_KEY = "cra.sbomAlerts.since";
const PREFIX = "sbom:";
const ACTIVE = ["under_investigation", "affected"];

async function since(db: Db, now: Date): Promise<Date> {
  const [r] = await db.select().from(appSettings).where(eq(appSettings.key, SINCE_KEY));
  const v = (r?.value as { at?: string } | undefined)?.at;
  if (v) return new Date(v);
  await db.insert(appSettings).values({ key: SINCE_KEY, value: { at: now.toISOString() } }).onConflictDoNothing();
  return now;
}

/** Úroveň alertu z KEV a textu závažnosti OSV (CVSS vektor nebo slovní stupeň). */
export function sbomAlertLevel(severity: string | null, kev: boolean): number {
  if (kev) return SEVERITY_LEVEL.critical;
  const s = (severity ?? "").toUpperCase();
  if (/CRITICAL/.test(s)) return SEVERITY_LEVEL.critical;
  if (/\bHIGH\b/.test(s)) return SEVERITY_LEVEL.high;
  if (/MODERATE|MEDIUM/.test(s)) return SEVERITY_LEVEL.medium;
  if (/\bLOW\b/.test(s)) return SEVERITY_LEVEL.low;
  // CVSS vektor: síťový útok s vysokým dopadem → vysoká, jinak střední
  if (/AV:N/.test(s) && /\b[CIA]:H\b/.test(s)) return SEVERITY_LEVEL.high;
  return SEVERITY_LEVEL.medium;
}

export const cvesOf = (vulnId: string, aliases: string[]) => [...new Set([vulnId, ...aliases].filter((x) => /^CVE-\d{4}-\d+$/i.test(x)).map((x) => x.toUpperCase()))];

export interface SbomAlertResult {
  created: number;
  closed: number;
  reports: number;
}

/** Založí alerty k novým nálezům, hlášení CRA ke KEV a zavře alerty nálezů, které produkt už neovlivňují. */
export async function syncSbomAlerts(db: Db, productIds?: string[], now = new Date()): Promise<SbomAlertResult> {
  const from = await since(db, now);
  const inProducts = productIds ? inArray(craFindings.productId, productIds.length ? productIds : ["00000000-0000-0000-0000-000000000000"]) : undefined;
  const out: SbomAlertResult = { created: 0, closed: 0, reports: 0 };

  // ---- nové nálezy bez alertu ----
  const fresh = await db
    .select({ f: craFindings, p: craProducts })
    .from(craFindings)
    .innerJoin(craProducts, eq(craProducts.id, craFindings.productId))
    .where(
      and(
        inProducts,
        gt(craFindings.createdAt, from),
        eq(craFindings.gone, false),
        inArray(craFindings.status, ACTIVE),
        notInArray(craFindings.source, ["manual"]),
        sql`not exists (select 1 from ${alertSuggestions} a where a.group_key = ${PREFIX} || ${craFindings.id}::text)`,
      ),
    );
  if (fresh.length) {
    const cves = [...new Set(fresh.flatMap(({ f }) => cvesOf(f.vulnId, f.aliases)))];
    const kevRows = cves.length ? await db.select({ id: vulnIntel.cveId, name: vulnIntel.kevName }).from(vulnIntel).where(and(inArray(vulnIntel.cveId, cves), eq(vulnIntel.kev, true))) : [];
    const kev = new Map(kevRows.map((k) => [k.id, k.name]));
    for (const { f, p } of fresh) {
      const fc = cvesOf(f.vulnId, f.aliases);
      const kevCves = fc.filter((c) => kev.has(c));
      const level = sbomAlertLevel(f.severity, kevCves.length > 0);
      const vuln = fc.length ? `${f.vulnId}${fc.some((c) => c !== f.vulnId) ? ` (${fc.filter((c) => c !== f.vulnId).join(", ")})` : ""}` : f.vulnId;
      const description = [
        `Produkt: ${p.name}${p.version ? ` ${p.version}` : ""}`,
        `Komponenta: ${f.componentRef}`,
        `Zranitelnost: ${vuln}`,
        f.summary ? `Popis: ${f.summary}` : null,
        f.severity ? `Závažnost: ${f.severity}` : null,
        f.fixedVersion ? `Opraveno ve verzi: ${f.fixedVersion}` : "Opravená verze zatím není známa.",
        kevCves.length ? `Aktivně zneužívaná zranitelnost (CISA KEV): ${kevCves.join(", ")}.` : null,
        "Posuďte dopad a stav VEX v CRA → produkt → Zranitelnosti; neovlivňuje-li produkt, alert se zavře sám.",
      ]
        .filter(Boolean)
        .join("\n");
      const ins = await db
        .insert(alertSuggestions)
        .values({
          companyId: f.companyId,
          source: "sbom",
          groupKey: `${PREFIX}${f.id}`,
          ruleId: "sbom",
          ruleLevel: level,
          title: `SBOM: ${f.vulnId} v ${f.componentRef} (${p.name})`.slice(0, 300),
          description: description.slice(0, 4000),
          firstSeen: now,
          lastSeen: now,
          count: 1,
          sample: { productId: p.id, product: p.name, findingId: f.id, component: f.componentRef, vulnId: f.vulnId, cves: fc, kev: kevCves, fixedVersion: f.fixedVersion, link: `/cra/${p.id}` },
        })
        .returning({ id: alertSuggestions.id });
      if (ins.length) out.created++;

      // ---- KEV u výrobce → hlášení podle čl. 14 CRA ----
      if (kevCves.length && p.role === "manufacturer") {
        const open = await db
          .select({ id: craReports.id })
          .from(craReports)
          .where(and(eq(craReports.productId, p.id), eq(craReports.kind, "vulnerability"), eq(craReports.closed, false), sql`${craReports.cveIds} && ARRAY[${sql.join(kevCves.map((c) => sql`${c}`), sql`, `)}]::text[]`))
          .limit(1);
        if (!open.length) {
          await db.insert(craReports).values({
            companyId: p.companyId,
            productId: p.id,
            kind: "vulnerability",
            title: `Aktivně zneužívaná zranitelnost ${kevCves.join(", ")} v ${p.name}`.slice(0, 300),
            awareAt: now,
            cveIds: kevCves,
            description: `Zjištěno kontrolou SBOM: komponenta ${f.componentRef}, ${f.vulnId}. ${f.summary ?? ""}`.trim().slice(0, 4000),
            severity: f.severity,
            mitigation: f.fixedVersion ? `Aktualizovat komponentu na verzi ${f.fixedVersion} nebo novější.` : null,
          });
          out.reports++;
        }
      }
    }
  }

  // ---- alerty nálezů, které produkt už neovlivňují ----
  const open = await db
    .select({ id: alertSuggestions.id, key: alertSuggestions.groupKey })
    .from(alertSuggestions)
    .where(and(like(alertSuggestions.groupKey, `${PREFIX}%`), inArray(alertSuggestions.status, ["new", "in_progress"])));
  if (open.length) {
    const ids = open.map((o) => o.key.slice(PREFIX.length)).filter((x) => /^[0-9a-f-]{36}$/.test(x));
    const live = ids.length ? await db.select({ id: craFindings.id, gone: craFindings.gone, status: craFindings.status }).from(craFindings).where(inArray(craFindings.id, ids)) : [];
    const ok = new Set(live.filter((x) => !x.gone && ACTIVE.includes(x.status)).map((x) => x.id));
    const close = open.filter((o) => !ok.has(o.key.slice(PREFIX.length))).map((o) => o.id);
    if (close.length) {
      await db
        .update(alertSuggestions)
        .set({ status: "dismissed", verdict: "benign", dismissReason: "Zranitelnost už produkt neovlivňuje (SBOM / VEX).", decidedAt: now, updatedAt: now })
        .where(inArray(alertSuggestions.id, close));
      out.closed = close.length;
    }
  }
  return out;
}
