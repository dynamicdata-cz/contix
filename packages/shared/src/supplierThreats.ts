import { z } from "zod";

/* ============================================================
 * Dodavatel nebo jeho produkt je aktivně zneužíván (v1.239, ADR-311): produkty dodavatelů proti katalogu
 * CISA KEV a zranitelnostem aktiv dodavatele. Shoda výrobce + produkt = zásah s úkolem, shoda jen výrobce
 * = návrh k potvrzení. Nový produkt vidí jen záznamy KEV z posledních 90 dní před jeho zadáním.
 * ============================================================ */

export const SUPPLIER_THREAT_STATUSES = ["suggested", "open", "in_progress", "not_affected", "resolved"] as const;
export type SupplierThreatStatus = (typeof SUPPLIER_THREAT_STATUSES)[number];
export const SUPPLIER_THREAT_OPEN: readonly SupplierThreatStatus[] = ["open", "in_progress"];
export const SUPPLIER_THREAT_KINDS = ["kev", "asset_vuln", "manual"] as const;
export type SupplierThreatKind = (typeof SUPPLIER_THREAT_KINDS)[number];
export type SupplierThreatMatch = "product" | "vendor" | "asset" | "manual";
/** Záznamy KEV starší než datum zadání produktu minus tolik dní se nehodnotí (žádné stovky starých zásahů). */
export const SUPPLIER_THREAT_LOOKBACK_DAYS = 90;
/** Lhůta úkolu, když KEV termín nestanoví (zranitelnost aktiva, ruční hlášení). */
export const SUPPLIER_THREAT_DUE_DAYS = 14;

const LEGAL = new Set(["inc", "incorporated", "corp", "corporation", "co", "company", "ltd", "limited", "llc", "plc", "gmbh", "ag", "sa", "se", "bv", "nv", "srl", "spa", "sro", "as", "spol", "oy", "ab", "kg", "group", "holding", "holdings"]);

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Výrobce bez diakritiky, interpunkce a právních přípon („Microsoft Corporation“ → „microsoft“). */
export function normalizeVendor(s: string | null | undefined): string {
  let x = fold(s ?? "");
  // české právní formy rozpadlé na písmena („s.r.o.“ → „s r o“)
  for (let prev = ""; prev !== x; ) {
    prev = x;
    x = x.replace(/ (spol s r o|s r o|a s|k s|v o s|z s)$/, "");
  }
  const w = x.split(" ").filter(Boolean);
  while (w.length > 1 && LEGAL.has(w[w.length - 1]!)) w.pop();
  return w.join(" ");
}

/** Produkt bez diakritiky a interpunkce („FortiOS SSL-VPN“ → „fortios ssl vpn“). */
export function normalizeProduct(s: string | null | undefined): string {
  return fold(s ?? "");
}

/** Celá slova `needle` jdou po sobě v `hay` (obě normalizovaná). */
const containsWords = (hay: string, needle: string) => !!needle && (` ${hay} `).includes(` ${needle} `);

export function vendorMatches(a: string, b: string): boolean {
  const x = normalizeVendor(a);
  const y = normalizeVendor(b);
  return !!x && !!y && (x === y || containsWords(x, y) || containsWords(y, x));
}

/** Produkt dodavatele odpovídá produktu v KEV: shoda nebo jeden obsahuje druhý jako celá slova („Exchange“ ~ „Exchange Server“). */
export function productMatches(a: string, b: string): boolean {
  const x = normalizeProduct(a);
  const y = normalizeProduct(b);
  return !!x && !!y && (x === y || containsWords(x, y) || containsWords(y, x));
}

export interface SupplierProductRef {
  id: string;
  supplierId: string;
  vendor: string;
  product: string;
  createdAt: string;
}
export interface KevEntryRef {
  cveId: string;
  vendor: string | null;
  product: string | null;
  dateAdded: string | null;
}
export interface SupplierKevMatch {
  productId: string;
  supplierId: string;
  cveId: string;
  match: "product" | "vendor";
}

/**
 * Shoda produktů dodavatelů s katalogem KEV. Shoda výrobce i produktu = „product“, jen výrobce = „vendor“ (návrh).
 * Záznam KEV přidaný dřív než 90 dní před zadáním produktu se nebere.
 */
export function matchSupplierProducts(products: SupplierProductRef[], kev: KevEntryRef[]): SupplierKevMatch[] {
  const out: SupplierKevMatch[] = [];
  for (const p of products) {
    const from = new Date(new Date(p.createdAt).getTime() - SUPPLIER_THREAT_LOOKBACK_DAYS * 86_400_000).toISOString().slice(0, 10);
    for (const k of kev) {
      if (!k.vendor || !vendorMatches(p.vendor, k.vendor)) continue;
      if (k.dateAdded && k.dateAdded < from) continue;
      out.push({ productId: p.id, supplierId: p.supplierId, cveId: k.cveId, match: k.product && productMatches(p.product, k.product) ? "product" : "vendor" });
    }
  }
  return out;
}

/** Klíč zásahu – jeden zásah na dodavatele, zdroj (produkt / aktivum) a CVE. */
export const supplierThreatKey = (kind: SupplierThreatKind, ref: string | null, cveId: string | null) => `${kind}:${ref ?? "-"}:${cveId ?? "-"}`.slice(0, 200);

/* ---------- API ---------- */

export const SupplierProductInput = z.object({
  vendor: z.string().trim().min(1).max(200),
  product: z.string().trim().min(1).max(200),
  version: z.string().trim().max(100).nullable().optional(),
  assetId: z.string().uuid().nullable().optional(),
});
export type SupplierProductInput = z.input<typeof SupplierProductInput>;

export const SupplierThreatPatch = z
  .object({
    status: z.enum(["open", "in_progress", "not_affected", "resolved"]),
    reason: z.string().trim().max(2000).nullable().optional(),
  })
  .refine((v) => v.status !== "not_affected" || (v.reason ?? "").length >= 5, { message: "U „netýká se“ uveďte zdůvodnění.", path: ["reason"] });
export type SupplierThreatPatch = z.input<typeof SupplierThreatPatch>;

export const SupplierThreatReportInput = z.object({
  title: z.string().trim().min(3).max(300),
  detail: z.string().trim().max(5000).nullable().optional(),
  reportedOn: z.string().date().nullable().optional(),
});
export type SupplierThreatReportInput = z.input<typeof SupplierThreatReportInput>;

export interface SupplierProductDto {
  id: string;
  vendor: string;
  product: string;
  version: string | null;
  assetId: string | null;
  assetName: string | null;
  source: "manual" | "asset";
  createdAt: string;
}

export interface SupplierThreatDto {
  id: string;
  kind: SupplierThreatKind;
  match: SupplierThreatMatch;
  status: SupplierThreatStatus;
  cveId: string | null;
  title: string;
  detail: string | null;
  ransomware: boolean;
  kevDateAdded: string | null;
  dueDate: string | null;
  productLabel: string | null;
  assetName: string | null;
  reason: string | null;
  taskId: string | null;
  taskCode: string | null;
  taskStatus: string | null;
  foundAt: string;
  decidedAt: string | null;
}

export interface SupplierProductSuggestion {
  vendor: string;
  product: string;
  assetId: string;
  assetName: string;
}

export interface SupplierThreatsDto {
  products: SupplierProductDto[];
  threats: SupplierThreatDto[];
  suggestions: SupplierProductSuggestion[];
  canEdit: boolean;
}

export interface SupplierThreatSummary {
  /** Otevřené zásahy (open / in_progress) podle dodavatele. */
  bySupplier: Record<string, number>;
  suppliers: number;
  open: number;
  /** Návrhy k potvrzení (shoda jen výrobce). */
  suggested: number;
}

export interface SupplierThreatCheckResult {
  created: number;
  suggested: number;
  resolved: number;
  tasks: number;
}
