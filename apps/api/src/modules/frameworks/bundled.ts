import { packFromNative, validatePack, type BundledFrameworkPackInfo, type FrameworkImportPreview, type FrameworkPack } from "@contix/shared";
import sk227 from "./packs/sk227.json";

/* ============================================================
 * Balíčky rámců dodávané s CONTIXem (ADR-290): plná znění národních předpisů jako soubory knihovny (ADR-079, ADR-082).
 * Instalace = stejný import jako ze souboru (`packFromNative` → `validatePack`), rámec je pak běžný vlastní rámec `x-<klíč>`.
 * Nový balíček = soubor v `packs/` + položka v `BUNDLED` + test v unit.test.ts.
 * ============================================================ */

interface BundledDef {
  key: string;
  /** Balíček regulatorního profilu, pro který je rámec doporučený (ADR-080). */
  pack: string;
  /** Datum znění, ze kterého balíček vychází (k ověření při aktualizaci). */
  asOf: string;
  data: unknown;
}

const BUNDLED: BundledDef[] = [{ key: "sk227", pack: "sk", asOf: "2025-09-01", data: sk227 }];

/** Ověřený balíček (zod + mapování proti registru) – volat až po načtení vlastních rámců (`ensureFrameworks`). */
export function bundledPack(key: string): { pack: FrameworkPack | null; preview: FrameworkImportPreview; def: BundledDef } | null {
  const def = BUNDLED.find((b) => b.key === key);
  if (!def) return null;
  const { pack: raw, errors, warnings } = packFromNative(def.data);
  return { ...validatePack(raw, { format: "native", errors, warnings }), def };
}

/** Přehled dodávaných balíčků; `installed` = verze v knihovně (podle `version` balíčku), null = nenainstalováno. */
export function bundledList(installed: Map<string, string>): BundledFrameworkPackInfo[] {
  return BUNDLED.flatMap((def) => {
    const b = bundledPack(def.key);
    if (!b?.pack) return [];
    const p = b.pack;
    const id = b.preview.meta!.id;
    const cur = installed.get(id);
    return [
      {
        key: def.key,
        id,
        pack: def.pack,
        asOf: def.asOf,
        name: p.name,
        shortName: p.shortName,
        description: p.description,
        jurisdiction: p.jurisdiction,
        version: p.version,
        requirements: p.requirements.length,
        mappings: b.preview.mappings,
        installedVersion: cur ?? null,
        upToDate: cur !== undefined && cur === p.version,
      } satisfies BundledFrameworkPackInfo,
    ];
  });
}
