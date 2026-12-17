import {
  docImportColumns,
  DOC_IMPORT_MAX_ROWS,
  normName,
  parseDocImportRow,
  type DocImportPreviewDto,
  type DocImportRow,
} from "@contix/shared";
import { safeUnzip } from "../../lib/zip";
import { readTable, type Table } from "../import/table";

/* ============================================================
 * Hromadný import dokumentace (ADR-033): ZIP s tabulkou metadat (CSV / XLSX) a soubory dokumentů.
 * Čisté funkce – čtení archivu, výběr tabulky, párování souborů a rolí. Zápis řeší routes.ts.
 * ============================================================ */

export const IMPORT_ZIP_MAX = 100 * 1024 * 1024;
const FILE_EXT_ORDER = ["docx", "doc", "odt", "xlsx", "xls", "pptx", "pdf", "md", "txt"];

const isJunk = (p: string) => /(^|\/)(__MACOSX|\.DS_Store)(\/|$)/.test(p) || /(^|\/)~\$/.test(p) || p.endsWith("/");
const base = (p: string) => p.split("/").pop() ?? p;
const ext = (p: string) => (base(p).split(".").pop() ?? "").toLowerCase();
const rank = (p: string) => (FILE_EXT_ORDER.includes(ext(p)) ? FILE_EXT_ORDER.indexOf(ext(p)) : 99);

export interface ImportArchive {
  metadataFile: string;
  table: Table;
  files: Map<string, Uint8Array>;
}

/** Rozbalí archiv a vybere tabulku metadat: má sloupce označení + název; přednost má tabulka se sloupcem „Soubor“, pak název s „metadata“. */
export function readImportZip(buf: Uint8Array): ImportArchive {
  if (!(buf[0] === 0x50 && buf[1] === 0x4b)) throw new Error("Nahrajte ZIP archiv s tabulkou metadat a soubory dokumentů.");
  const all = safeUnzip(buf, { maxBytes: 300 * 1024 * 1024, maxEntries: 5000 });
  const files = new Map<string, Uint8Array>();
  for (const [path, data] of Object.entries(all)) if (!isJunk(path) && data.length) files.set(path.replace(/\\/g, "/"), data);
  const candidates: { path: string; table: Table; score: number }[] = [];
  for (const [path, data] of files) {
    if (!/\.(csv|xlsx)$/i.test(path)) continue;
    let table: Table;
    try {
      table = readTable(data, path);
    } catch {
      continue;
    }
    const cols = docImportColumns(table.headers);
    if (cols.title == null || (cols.code == null && cols.docType == null)) continue;
    const score = (cols.file != null ? 100 : 0) + (/metadata/i.test(base(path)) ? 10 : 0) + (cols.owner != null ? 5 : 0) + Math.min(table.rows.length, 999) / 1000;
    candidates.push({ path, table, score });
  }
  const best = candidates.sort((a, b) => b.score - a.score)[0];
  if (!best) throw new Error("Archiv neobsahuje tabulku metadat (CSV / XLSX se sloupci Označení/ID a Název).");
  if (best.table.rows.length > DOC_IMPORT_MAX_ROWS) throw new Error(`Tabulka má více než ${DOC_IMPORT_MAX_ROWS} řádků.`);
  return { metadataFile: best.path, table: best.table, files };
}

/** Najde soubor dokumentu: podle sloupce „Soubor“ (i s jinou kořenovou složkou v archivu), jinak podle označení na začátku názvu souboru. */
export function matchFile(files: Map<string, Uint8Array>, used: Set<string>, declared: string, code: string | null): string | null {
  const paths = [...files.keys()].filter((p) => !/\.(csv)$/i.test(p));
  if (declared) {
    const d = declared.replace(/\\/g, "/").replace(/^\.?\//, "");
    const hit = paths.find((p) => p === d || p.endsWith(`/${d}`)) ?? paths.find((p) => normName(base(p)) === normName(base(d)));
    if (hit) return hit;
  }
  if (!code) return null;
  const c = code.toLowerCase();
  const found = paths
    .filter((p) => !used.has(p))
    .filter((p) => {
      const b = base(p).toLowerCase();
      return b.startsWith(`${c}_`) || b.startsWith(`${c} `) || b.startsWith(`${c}.`);
    })
    .sort((a, b) => rank(a) - rank(b));
  return found[0] ?? null;
}

/** Náhled importu: řádky, chyby, soubory, role a jejich navržená funkční místa. */
export function buildPreview(
  archive: ImportArchive,
  existingCodes: Set<string>,
  positions: { id: string; name: string }[],
  decree: "cz409" | "cz410" = "cz409",
  opts: { updateExisting?: boolean } = {},
  /** Rozsah platnosti a okruh (v1.201, ADR-283): povolené cílové společnosti, útvary a funkční místa vlastní společnosti. */
  ref: { companies?: { id: string; name: string; shortName?: string | null; ico?: string | null }[]; units?: { id: string; name: string }[]; ownPositions?: { id: string; name: string }[] } = {},
): DocImportPreviewDto {
  const cols = docImportColumns(archive.table.headers);
  const used = new Set<string>();
  const seen = new Set<string>();
  const rows: DocImportRow[] = archive.table.rows.map((r, i) => {
    const row = parseDocImportRow(cols, r, archive.table.lines[i] ?? i + 2, decree);
    const key = row.code?.toLowerCase();
    if (key && seen.has(key)) row.errors.push(`Označení ${row.code} je v tabulce vícekrát.`);
    if (key) seen.add(key);
    row.exists = !!key && existingCodes.has(key);
    const declared = cols.file != null ? (r[cols.file] ?? "").trim() : "";
    row.file = matchFile(archive.files, used, declared, row.code);
    if (row.file) used.add(row.file);
    if (row.scope?.mode === "selected") {
      for (const n of row.scope.companies) {
        const k = normName(n);
        const co = (ref.companies ?? []).find((x) => normName(x.name) === k || (!!x.shortName && normName(x.shortName) === k) || (!!x.ico && x.ico.replace(/\s/g, "") === n.replace(/\s/g, "")));
        if (co) row.scope.companyIds.push(co.id);
        else row.warnings.push(`Společnost „${n}“ ve sloupci Platí pro neznám nebo do ní dokument nelze zařadit – vynechá se.`);
      }
      row.scope.companyIds = [...new Set(row.scope.companyIds)];
      if (!row.scope.companyIds.length) row.scope.mode = "own";
    }
    if (row.audience && !row.audience.all) {
      for (const n of row.audience.names) {
        const k = normName(n);
        const u = (ref.units ?? []).find((x) => normName(x.name) === k);
        const p = u ? null : (ref.ownPositions ?? []).find((x) => normName(x.name) === k);
        if (u) row.audience.unitIds.push(u.id);
        else if (p) row.audience.positionIds.push(p.id);
        else row.warnings.push(`Útvar ani funkční místo „${n}“ ve sloupci Okruh dotčených osob neznám – vynechá se.`);
      }
    }
    else if (!row.errors.length) row.warnings.push(declared ? `Soubor „${declared}“ v archivu není – založí se dokument bez souboru.` : "Soubor dokumentu nenalezen – založí se dokument bez souboru.");
    return row;
  });
  // nadřazený dokument musí být v importu nebo už existovat
  const codes = new Set([...rows.filter((r) => !r.errors.length).map((r) => r.code?.toLowerCase()), ...existingCodes]);
  for (const r of rows) if (r.parentCode && !codes.has(r.parentCode.toLowerCase())) r.warnings.push(`Nadřazený dokument ${r.parentCode} nenalezen – vazba se nevytvoří.`);
  // role → navržené funkční místo podle názvu
  const byName = new Map<string, string>();
  for (const p of positions) if (!byName.has(normName(p.name))) byName.set(normName(p.name), p.id);
  const counts = new Map<string, number>();
  for (const r of rows) for (const n of [r.owner, r.reviewer, r.approver]) if (n) counts.set(n, (counts.get(n) ?? 0) + 1);
  const roles = [...counts].map(([name, count]) => ({ name, count, positionId: byName.get(normName(name)) ?? null })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "cs"));
  // dokumenty nahrazené novou sadou: existují ve společnosti a v importu nejsou
  const inImport = new Set(rows.map((r) => r.code?.toLowerCase()).filter(Boolean));
  const replaced: { code: string; by: string }[] = [];
  for (const r of rows)
    if (!r.errors.length)
      for (const x of r.replaces) if (existingCodes.has(x.toLowerCase()) && !inImport.has(x.toLowerCase()) && !replaced.some((y) => y.code.toLowerCase() === x.toLowerCase())) replaced.push({ code: x, by: r.code ?? r.title });
  const meta = new Set([archive.metadataFile]);
  const unusedFiles = [...archive.files.keys()].filter((p) => !used.has(p) && !meta.has(p) && !/\.csv$/i.test(p));
  const ok = rows.filter((r) => !r.errors.length);
  return {
    metadataFile: archive.metadataFile,
    rows,
    roles,
    unusedFiles,
    summary: {
      total: rows.length,
      create: ok.filter((r) => !r.exists).length,
      skip: opts.updateExisting ? 0 : ok.filter((r) => r.exists).length,
      update: opts.updateExisting ? ok.filter((r) => r.exists).length : 0,
      retire: replaced.length,
      errors: rows.length - ok.length,
      withoutFile: ok.filter((r) => !r.exists && !r.file).length,
    },
    replaced,
  };
}
