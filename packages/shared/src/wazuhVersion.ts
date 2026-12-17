/* ============================================================
 * Podpora více verzí Wazuhu (v1.199, ADR-282): 4.x a 5.x vedle sebe.
 * Verze se zjistí z Wazuh API (`GET /` → api_version) a dá se přepsat u připojení (auto | 4 | 5).
 * Wazuh 5.0 přesunul inventář, SCA a pravidla z API do indexeru a alerty do findings (Wazuh Common Schema);
 * převod polí a dotazů dělá jen adaptér v API (`connections/wazuhAdapter.ts`), ne jednotlivé moduly.
 * ============================================================ */

export const WAZUH_VERSION_MODES = ["auto", "4", "5"] as const;
export type WazuhVersionMode = (typeof WAZUH_VERSION_MODES)[number];
export type WazuhMajor = 4 | 5;

/** Hlavní verze z textu verze API („5.0.0“, „v4.14.1“); neznámá = null. */
export function wazuhMajorOf(version: string | null | undefined): WazuhMajor | null {
  const m = String(version ?? "").match(/(\d+)\./);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 5 ? 5 : n >= 1 ? 4 : null;
}

/** Platná hlavní verze připojení: ruční volba, jinak zjištěná, jinak 4 (dosavadní chování). */
export function effectiveWazuhMajor(mode: WazuhVersionMode | string | null | undefined, detected: string | null | undefined): WazuhMajor {
  if (mode === "4") return 4;
  if (mode === "5") return 5;
  return wazuhMajorOf(detected) ?? 4;
}

/** Výchozí vzory indexů podle verze. */
export const WAZUH_INDEX_DEFAULTS = {
  4: { vulnerabilities: "wazuh-states-vulnerabilities-*", alerts: "wazuh-alerts-*" },
  5: { vulnerabilities: "wazuh-states-vulnerabilities*", alerts: "wazuh-findings-v5-*" },
} as const;

/** Indexy Wazuhu 5.0, které CONTIX čte (inventář, SCA, katalog pravidel). */
export const WAZUH5_INDEXES = {
  system: "wazuh-states-inventory-system*",
  hardware: "wazuh-states-inventory-hardware*",
  interfaces: "wazuh-states-inventory-interfaces*",
  networks: "wazuh-states-inventory-networks*",
  packages: "wazuh-states-inventory-packages*",
  sca: "wazuh-states-sca*",
  rules: "wazuh-threatintel-rules*",
} as const;

/**
 * Vzor indexu pro danou verzi: u 5.x se výchozí vzor 4.x (nezměněný uživatelem) nahradí výchozím vzorem 5.x –
 * připojení po upgradu Wazuhu tak funguje bez ruční úpravy. Vlastní vzor uživatele zůstává.
 */
export function wazuhIndexPattern(kind: keyof (typeof WAZUH_INDEX_DEFAULTS)[4], stored: string | null | undefined, major: WazuhMajor): string {
  const v = (stored ?? "").trim();
  if (!v || v === WAZUH_INDEX_DEFAULTS[4][kind] || v === WAZUH_INDEX_DEFAULTS[5][kind]) return WAZUH_INDEX_DEFAULTS[major][kind];
  return v;
}

/**
 * Závažnost pravidla ve Wazuhu 5.0 je slovo. Oficiální převod na úrovně 0–16 z 4.x Wazuh nevydal; CONTIX interně
 * drží číslo (prahy, historie, potlačení) a slovo převádí na reprezentativní úroveň.
 */
export const WAZUH5_LEVELS = { informational: 3, low: 5, medium: 8, high: 11, critical: 14 } as const;
export type Wazuh5Level = keyof typeof WAZUH5_LEVELS;
export const WAZUH5_LEVEL_ORDER: Wazuh5Level[] = ["informational", "low", "medium", "high", "critical"];

/** Slovo → úroveň 0–16 (neznámé = 0). */
export function wazuh5LevelNumber(v: unknown): number {
  const k = String(v ?? "").trim().toLowerCase() as Wazuh5Level;
  return WAZUH5_LEVELS[k] ?? 0;
}

/** Slova, jejichž úroveň je aspoň `min` (práh alertů připojení). */
export function wazuh5LevelsAtLeast(min: number): Wazuh5Level[] {
  return WAZUH5_LEVEL_ORDER.filter((k) => WAZUH5_LEVELS[k] >= min);
}

/** Nejbližší slovo pro práh (pro zobrazení u připojení 5.x). */
export function wazuh5LevelFor(min: number): Wazuh5Level {
  return WAZUH5_LEVEL_ORDER.find((k) => WAZUH5_LEVELS[k] >= min) ?? "critical";
}

/** Co CONTIX u dané verze umí. */
export interface WazuhCapabilities {
  /** Blokace IP z CONTIXu (Active Response). */
  activeResponse: boolean;
  /** Export schválených úprav pravidel jako local_rules.xml. */
  tuningXml: boolean;
  /** Inventář, SCA a katalog pravidel potřebují indexer (ve 4.x stačí Wazuh API). */
  needsIndexer: boolean;
}

export function wazuhCapabilities(major: WazuhMajor): WazuhCapabilities {
  return major === 5 ? { activeResponse: false, tuningXml: false, needsIndexer: true } : { activeResponse: true, tuningXml: true, needsIndexer: false };
}

/** Připojení k Wazuhu v SOC (ladění pravidel, blokace): verze a schopnosti (v1.199). */
export interface WazuhSocCapability extends WazuhCapabilities {
  id: string;
  name: string;
  major: WazuhMajor;
  apiVersion: string | null;
}
