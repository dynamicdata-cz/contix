/* ============================================================
 * DORA – balíček xBRL-CSV registru informací pro podání (ČNB SDAT, ESA), taxonomie EBA 4.0, modul DORA 1.1.0 (ADR-232).
 * Kódy číselníků, kontrola před exportem (povinná pole a podmínky podle validačních pravidel EBA, číselníky, klíče
 * a vazby mezi šablonami z tc:keys taxonomie) a sestavení souborů balíčku. Nic se neodesílá.
 * ============================================================ */
import { DORA_XBRL_MODULE, DORA_XBRL_SETS, DORA_XBRL_TABLES, type DoraXbrlColumn } from "./doraTaxonomy";

export { DORA_XBRL_MODULE, DORA_XBRL_TABLES, DORA_LICENSED_ACTIVITIES } from "./doraTaxonomy";

/** Kódy šablon v pořadí taxonomie (b_01.01 … b_99.01). */
export const DORA_XBRL_CODES = Object.keys(DORA_XBRL_TABLES).sort();
/** Sloupce šablony v pořadí taxonomie. */
export const doraXbrlColumns = (code: string): string[] => Object.keys(DORA_XBRL_TABLES[code]?.columns ?? {}).sort();

/* ---------------- kódy číselníků (členy domén EBA) ---------------- */

/** Typ subjektu (B_01.01.0040 / B_01.02.0040) podle čísla možnosti CONTIX 1–24; 23–24 jen v B_01.02. */
export const DORA_ENTITY_TYPE_CODES = ["x12", "x300", "x301", "x302", "x599", "x303", "x310", "x304", "x643", "x305", "x306", "x307", "x639", "x308", "x309", "x320", "x311", "x312", "x313", "x314", "x315", "x316", "x317", "x318"].map((x) => `eba_CT:${x}`);
/** Postavení ve skupině (B_01.02.0050) podle čísla možnosti 1–5. */
export const DORA_HIERARCHY_CODES = ["x53", "x551", "x56", "x21", "x210"].map((x) => `eba_RP:${x}`);
export const DORA_CODES = {
  arrangement: { standalone: "eba_CO:x1", overarching: "eba_CO:x2", subsequent: "eba_CO:x3" },
  termination: { expiry: "eba_CO:x4", breach: "eba_CO:x5", impediment: "eba_CO:x6", data_weakness: "eba_CO:x7", authority: "eba_CO:x8", other: "eba_CO:x9" },
  sensitivity: { low: "eba_ZZ:x791", medium: "eba_ZZ:x792", high: "eba_ZZ:x793" },
  reliance: { not_significant: "eba_ZZ:x794", low: "eba_ZZ:x795", material: "eba_ZZ:x796", full: "eba_ZZ:x797" },
  substitutability: { not_substitutable: "eba_ZZ:x959", highly_complex: "eba_ZZ:x960", medium: "eba_ZZ:x961", easy: "eba_ZZ:x962" },
  nonSubst: { no_alternatives: "eba_ZZ:x963", migration: "eba_ZZ:x964", both: "eba_ZZ:x965" },
  reintegration: { easy: "eba_ZZ:x798", difficult: "eba_ZZ:x966", highly_complex: "eba_ZZ:x967" },
  impact: { low: "eba_ZZ:x791", medium: "eba_ZZ:x792", high: "eba_ZZ:x793", not_assessed: "eba_ZZ:x799" },
  assessed: { yes: "eba_BT:x28", no: "eba_BT:x29", not_assessed: "eba_BT:x21" },
  personType: { legal: "eba_CT:x212", individual: "eba_CT:x213" },
  branch: { yes: "eba_ZZ:x838", no: "eba_ZZ:x839" },
} as const;
export const doraYesNo = (v: boolean | null | undefined) => (v == null ? "" : v ? "eba_BT:x28" : "eba_BT:x29");
/** Země (ISO 3166-1) jako člen domény GA; „nepoužije se“ jen tam, kde to číselník sloupce dovoluje. */
export const doraCountry = (v: string | null | undefined) => (v ? `eba_GA:${v.toUpperCase()}` : "");
export const DORA_COUNTRY_NA = "eba_GA:qx2007";
export const doraCurrency = (v: string | null | undefined) => (v ? `eba_CU:${v.toUpperCase()}` : "");

/** Druhy identifikačního kódu poskytovatele (doména qCO). */
export const DORA_CODE_TYPES = ["LEI", "EUID", "CRN", "VAT", "NAT", "PASSPORT"] as const;
export type DoraCodeType = (typeof DORA_CODE_TYPES)[number];
const CODE_TYPE_MEMBER: Record<DoraCodeType, string> = { LEI: "eba_qCO:qx2000", NAT: "eba_qCO:qx2001", EUID: "eba_qCO:qx2002", CRN: "eba_qCO:qx2003", VAT: "eba_qCO:qx2004", PASSPORT: "eba_qCO:qx2005" };
/** Druh kódu z volného zápisu (i starší „CZ_CRN“, „IE_VAT“); neznámý → null. */
export function doraCodeType(v: string | null | undefined): DoraCodeType | null {
  const s = (v ?? "").trim().toUpperCase();
  if (!s) return null;
  const tail = s.includes("_") ? s.slice(s.lastIndexOf("_") + 1) : s;
  if ((DORA_CODE_TYPES as readonly string[]).includes(tail)) return tail as DoraCodeType;
  if (tail === "ICO" || tail === "IČO") return "CRN";
  if (tail === "DIC" || tail === "DIČ") return "VAT";
  return null;
}
export const doraCodeTypeMember = (v: string | null | undefined) => {
  const t = doraCodeType(v);
  return t ? CODE_TYPE_MEMBER[t] : "";
};

/** Výchozí popisy stupnic (B_99.01) – vlastní metodika CONTIX, anglicky (jazyk podání). */
export const DORA_B9901_TEXTS: Record<string, string> = {
  c0010: "Single arrangement not linked to any other contractual arrangement",
  c0020: "Framework arrangement under which subsequent or associated arrangements are concluded",
  c0030: "Arrangement concluded under or associated with an overarching arrangement",
  c0040: "Data whose disclosure or loss has limited impact (public or internal information)",
  c0050: "Data whose disclosure or loss has noticeable impact on clients or the entity (confidential information)",
  c0060: "Data whose disclosure or loss has severe impact (personal, payment or strictly confidential data)",
  c0070: "Discontinuation causes limited disruption, workarounds are available",
  c0080: "Discontinuation causes significant disruption of the function within the recovery time objective",
  c0090: "Discontinuation causes severe disruption of a critical or important function",
  c0100: "No alternative provider or in-house solution exists",
  c0110: "Substitution is possible only with major effort, cost or time",
  c0120: "Substitution is possible with moderate effort within the notice period",
  c0130: "Equivalent alternatives exist and migration is straightforward",
  c0140: "The service can be reintegrated in-house without significant effort",
  c0150: "Reintegration requires significant resources or time",
  c0160: "Reintegration is practically impossible within a reasonable time",
  c0170: "Discontinuation of the ICT service has limited impact",
  c0180: "Discontinuation of the ICT service has significant impact",
  c0190: "Discontinuation of the ICT service has severe impact on the supported function",
};

/* ---------------- kontrola před exportem ---------------- */

export type DoraXbrlRule = "required" | "allowed" | "format" | "primary" | "reference" | "condition" | "currency";
export interface DoraXbrlIssue {
  /** Šablona B_xx.xx, řádek (od 1, bez hlavičky), sloupec c00xx. */
  table: string;
  row: number | null;
  column: string | null;
  rule: DoraXbrlRule;
  /** error = balíček se nevydá; warning = pravidlo EBA je v taxonomii vypnuté nebo jen upozornění. */
  severity: "error" | "warning";
  value?: string;
  /** Název vazby z taxonomie (např. „R7 - LEI of the entity …“). */
  ref?: string;
}

/** Povinná pole podle validačních pravidel EBA (e236xx/v88xx) – sloupce, které nesmí být prázdné, je-li řádek vykázán. */
const REQUIRED: Record<string, string[]> = {
  "b_01.01": ["c0010", "c0020", "c0030", "c0040", "c0050", "c0060"],
  "b_01.02": ["c0010", "c0020", "c0030", "c0040", "c0050", "c0060", "c0070", "c0080", "c0090"],
  "b_01.03": ["c0010", "c0020", "c0030", "c0040"],
  "b_02.01": ["c0010", "c0020", "c0040", "c0050"],
  "b_02.02": ["c0010", "c0020", "c0030", "c0040", "c0050", "c0060", "c0070", "c0080", "c0130", "c0150", "c0160"],
  "b_02.03": ["c0010", "c0020", "c0030"],
  "b_03.01": ["c0010", "c0020", "c0030"],
  "b_03.02": ["c0010", "c0020", "c0030"],
  "b_03.03": ["c0010", "c0020", "c0031"],
  "b_04.01": ["c0010", "c0020", "c0030"],
  "b_05.01": ["c0010", "c0020", "c0050", "c0060", "c0070", "c0080", "c0110", "c0120"],
  "b_05.02": ["c0010", "c0020", "c0030", "c0040", "c0050"],
  "b_06.01": ["c0010", "c0020", "c0030", "c0040", "c0050", "c0070", "c0080", "c0090", "c0100"],
  "b_07.01": ["c0010", "c0020", "c0030", "c0040", "c0050", "c0070", "c0080", "c0090", "c0100", "c0110"],
  "b_99.01": [],
};
/** Pravidla, která EBA v taxonomii 4.0 vypnula (dora-ignore-val) – jen upozornění. */
const SOFT = new Set(["b_07.01:c0050", "b_07.01:c0070", "b_07.01:c0080", "b_07.01:c0090", "b_07.01:c0100", "b_07.01:c0110"]);

const LEI_RE = /^[A-Z0-9]{18}[0-9]{2}$/;
const FORMAT: Record<string, RegExp> = {
  d: /^\d{4}-\d{2}-\d{2}$/,
  i: /^-?\d+$/,
  m: /^-?\d+(\.\d+)?$/,
  t: /^(true|false)$/,
};
const allowedOf = (c: DoraXbrlColumn): readonly string[] | null => (c.set == null ? null : typeof c.set === "string" ? (DORA_XBRL_SETS[c.set] ?? null) : c.set);
const label = (code: string) => code.toUpperCase();

/**
 * Kontrola tabulek před sestavením balíčku. `tables` = kód šablony → [hlavička, ...řádky] (hodnoty už v kódech taxonomie).
 * Kontroluje: sloupce taxonomie, povinná pole, číselníky, formát (datum, celé číslo, částka, true/false), primární klíč
 * (jedinečnost), vazby mezi šablonami (tc:keys reference), podmínky EBA a měnu částek (= základní měna balíčku).
 */
export function validateDoraTables(tables: Record<string, string[][]>, opts: { baseCurrency: string }): DoraXbrlIssue[] {
  const issues: DoraXbrlIssue[] = [];
  const rows = (code: string) => {
    const t = tables[code];
    if (!t?.length) return [] as Record<string, string>[];
    const [h, ...rs] = t;
    return rs.map((r) => Object.fromEntries(h!.map((c, i) => [c, r[i] ?? ""])));
  };
  const byTemplate = new Map(Object.entries(DORA_XBRL_TABLES).map(([code, t]) => [t.template, code]));
  for (const code of DORA_XBRL_CODES) {
    const spec = DORA_XBRL_TABLES[code]!;
    const t = tables[code];
    const tl = label(code);
    if (!t) continue;
    const header = t[0] ?? [];
    for (const c of header) if (!spec.columns[c]) issues.push({ table: tl, row: null, column: c, rule: "format", severity: "error" });
    const data = rows(code);
    const seen = new Set<string>();
    data.forEach((r, i) => {
      const row = i + 1;
      for (const c of REQUIRED[code] ?? [])
        if (!r[c]) issues.push({ table: tl, row, column: c, rule: "required", severity: SOFT.has(`${code}:${c}`) ? "warning" : "error" });
      for (const [c, col] of Object.entries(spec.columns)) {
        const v = r[c] ?? "";
        if (!v) continue;
        const allowed = allowedOf(col);
        if (allowed && !allowed.includes(v)) issues.push({ table: tl, row, column: c, rule: "allowed", severity: "error", value: v });
        else if (FORMAT[col.type] && !FORMAT[col.type]!.test(v)) issues.push({ table: tl, row, column: c, rule: "format", severity: "error", value: v });
      }
      if (spec.primary.length) {
        const k = spec.primary.map((c) => r[c] ?? "").join("\u0001");
        if (seen.has(k)) issues.push({ table: tl, row, column: spec.primary.join("+"), rule: "primary", severity: "error", value: spec.primary.map((c) => r[c]).join(" / ") });
        seen.add(k);
      }
    });
    // vazby mezi šablonami: hodnoty sloupců musí existovat v primárním klíči cílové šablony (prázdné se nekontrolují)
    for (const ref of spec.refs) {
      const target = byTemplate.get(ref.table);
      if (!target) continue;
      const tSpec = DORA_XBRL_TABLES[target]!;
      const keys = new Set(rows(target).map((r) => tSpec.primary.map((c) => r[c] ?? "").join("\u0001")));
      const partial = ref.columns.length < tSpec.primary.length;
      const partialKeys = partial ? new Set(rows(target).map((r) => tSpec.primary.slice(0, ref.columns.length).map((c) => r[c] ?? "").join("\u0001"))) : null;
      data.forEach((r, i) => {
        const vals = ref.columns.map((c) => r[c] ?? "");
        if (vals.some((v) => !v)) return;
        const k = vals.join("\u0001");
        if (!(partialKeys ?? keys).has(k)) issues.push({ table: tl, row: i + 1, column: ref.columns.join("+"), rule: "reference", severity: "error", value: vals.join(" / "), ref: ref.name });
      });
    }
  }
  // podmínky EBA
  rows("b_01.02").forEach((r, i) => {
    if (r.c0110 && !r.c0100) issues.push({ table: "B_01.02", row: i + 1, column: "c0100", rule: "condition", severity: "error" }); // v8803
    if (r.c0040 && !["eba_CT:x317", "eba_CT:x318"].includes(r.c0040) && !r.c0110) issues.push({ table: "B_01.02", row: i + 1, column: "c0110", rule: "condition", severity: "error" }); // v8804
    if (r.c0060 && !LEI_RE.test(r.c0060)) issues.push({ table: "B_01.02", row: i + 1, column: "c0060", rule: "format", severity: "error", value: r.c0060 }); // v8826
    if (r.c0010 && !LEI_RE.test(r.c0010)) issues.push({ table: "B_01.02", row: i + 1, column: "c0010", rule: "format", severity: "error", value: r.c0010 });
  });
  rows("b_01.01").forEach((r, i) => {
    if (r.c0040 && ["eba_CT:x317", "eba_CT:x318"].includes(r.c0040)) issues.push({ table: "B_01.01", row: i + 1, column: "c0040", rule: "allowed", severity: "error", value: r.c0040 });
  });
  rows("b_02.01").forEach((r, i) => {
    if (r.c0020 === DORA_CODES.arrangement.subsequent && !r.c0030) issues.push({ table: "B_02.01", row: i + 1, column: "c0030", rule: "condition", severity: "error" }); // v8805
  });
  rows("b_07.01").forEach((r, i) => {
    if ((r.c0050 === DORA_CODES.substitutability.not_substitutable || r.c0050 === DORA_CODES.substitutability.highly_complex) && !r.c0060) issues.push({ table: "B_07.01", row: i + 1, column: "c0060", rule: "condition", severity: "error" }); // v8825
  });
  rows("b_05.01").forEach((r, i) => {
    if (r.c0020 === "eba_qCO:qx2000" && !LEI_RE.test(r.c0010 ?? "")) issues.push({ table: "B_05.01", row: i + 1, column: "c0010", rule: "format", severity: "warning", value: r.c0010 }); // v8821 (vypnuté)
  });
  // částky v jiné měně než základní měna balíčku (jednotka = $baseCurrency) – CONTIX měny nepřepočítává
  const base = doraCurrency(opts.baseCurrency);
  for (const [code, money, cur] of [["b_01.02", "c0110", "c0100"], ["b_02.01", "c0050", "c0040"], ["b_05.01", "c0100", "c0090"]] as const)
    rows(code).forEach((r, i) => {
      if (r[money] && r[cur] && r[cur] !== base) issues.push({ table: label(code), row: i + 1, column: cur, rule: "currency", severity: "error", value: r[cur] });
    });
  return issues;
}

/* ---------------- balíček ---------------- */

export interface DoraPackageOptions {
  /** LEI vykazujícího subjektu (B_01.01.0010). */
  lei: string;
  /** IND = individuální registr, CON = konsolidovaný / subkonsolidovaný. */
  level: "IND" | "CON";
  /** Země (ISO 3166-1) vykazujícího subjektu – část názvu souboru. */
  country: string;
  /** Referenční datum rrrr-mm-dd. */
  refDate: string;
  baseCurrency: string;
  now?: Date;
}

/** Výchozí referenční datum: 31. 12. běžného roku od července, jinak předchozího roku. */
export function doraDefaultRefDate(now = new Date()): string {
  const y = now.getUTCFullYear();
  return `${now.getUTCMonth() >= 6 ? y : y - 1}-12-31`;
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
/** Časové razítko yyyyMMddHHmmssSSS (UTC). */
export const doraTimestamp = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}${pad(d.getUTCMilliseconds(), 3)}`;

/** Název balíčku (bez .zip): {LEI}.{IND|CON}_{země}_DORA010100_DORA_{referenční datum}_{razítko}. */
export function doraPackageName(o: DoraPackageOptions): string {
  return `${o.lei}.${o.level}_${o.country.toUpperCase()}_${DORA_XBRL_MODULE.code}_DORA_${o.refDate}_${doraTimestamp(o.now ?? new Date())}`;
}

/** CSV pro xBRL-CSV (UTF-8, čárka, uvozovky dle RFC 4180). */
export function doraXbrlCsv(rows: string[][]): string {
  return rows.map((r) => r.map((v) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(",")).join("\r\n") + "\r\n";
}

/**
 * Soubory balíčku: cesta v ZIP → obsah. Vykazují se všechny šablony modulu (FilingIndicators = true), prázdné jen
 * s hlavičkou. Kontrolu (`validateDoraTables`) volá API před sestavením.
 */
export function buildDoraPackage(tables: Record<string, string[][]>, o: DoraPackageOptions): { name: string; files: Record<string, string> } {
  const name = doraPackageName(o);
  const files: Record<string, string> = {};
  files[`${name}/META-INF/reportPackage.json`] = JSON.stringify({ documentInfo: { documentType: "https://xbrl.org/report-package/2023" } }, null, 2) + "\n";
  files[`${name}/reports/report.json`] = JSON.stringify({ documentInfo: { documentType: "https://xbrl.org/2021/xbrl-csv", extends: [DORA_XBRL_MODULE.extends] } }, null, 2) + "\n";
  files[`${name}/reports/parameters.csv`] = doraXbrlCsv([
    ["name", "value"],
    ["entityID", `rs:${o.lei}.${o.level}`],
    ["refPeriod", o.refDate],
    ["baseCurrency", `iso4217:${o.baseCurrency.toUpperCase()}`],
    ["decimalsInteger", "0"],
    ["decimalsMonetary", "-3"],
  ]);
  files[`${name}/reports/FilingIndicators.csv`] = doraXbrlCsv([["templateID", "reported"], ...DORA_XBRL_CODES.map((c) => [label(c), "true"])]);
  for (const code of DORA_XBRL_CODES) files[`${name}/reports/${code}.csv`] = doraXbrlCsv(tables[code] ?? [doraXbrlColumns(code)]);
  return { name, files };
}

/* ---------------- kurzy ČNB pro přepočet částek (ADR-234) ---------------- */

/** Kurzovní lístek ČNB (denní kurzy devizového trhu, textový formát) pro datum rrrr-mm-dd; ČNB vrátí poslední vyhlášený k tomu dni. */
export function cnbRatesUrl(date: string): string {
  const [y, m, d] = date.split("-");
  return `https://www.cnb.cz/cs/financni-trhy/devizovy-trh/kurzy-devizoveho-trhu/kurzy-devizoveho-trhu/denni_kurz.txt?date=${d}.${m}.${y}`;
}

/**
 * Rozbor lístku: 1. řádek „DD.MM.RRRR #pořadí“, 2. řádek hlavička „země|měna|množství|kód|kurz“, dále řádky s desetinnou
 * čárkou. Vrací datum lístku a počet Kč za 1 jednotku měny (CZK = 1). Neplatný formát → chyba.
 */
export function parseCnbRates(text: string): { date: string; czk: Record<string, number> } {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const m = /^(\d{2})\.(\d{2})\.(\d{4})\b/.exec(lines[0] ?? "");
  if (!m || !/\|kód\|kurz$/i.test(lines[1] ?? "")) throw new Error("Neočekávaný formát kurzovního lístku ČNB");
  const czk: Record<string, number> = { CZK: 1 };
  for (const l of lines.slice(2)) {
    const [, , qty, code, rate] = l.split("|");
    const q = Number(qty);
    const r = Number((rate ?? "").replace(",", "."));
    if (code && /^[A-Z]{3}$/.test(code) && q > 0 && r > 0) czk[code] = r / q;
  }
  if (Object.keys(czk).length < 2) throw new Error("Kurzovní lístek ČNB neobsahuje žádné kurzy");
  return { date: `${m[3]}-${m[2]}-${m[1]}`, czk };
}

/** Kurzy vůči základní měně: hodnota 1 jednotky měny v základní měně (zaokrouhleno na 6 platných míst). */
export function cnbToBase(czk: Record<string, number>, base: string): Record<string, number> {
  const b = czk[base.toUpperCase()];
  if (!b) throw new Error(`ČNB nevyhlašuje kurz měny ${base}`);
  return Object.fromEntries(Object.entries(czk).filter(([c]) => c !== base.toUpperCase()).map(([c, v]) => [c, Number((v / b).toPrecision(6))]));
}
