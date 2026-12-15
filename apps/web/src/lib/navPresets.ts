/**
 * Uspořádání menu podle role (v1.196): které skupiny menu jsou rozbalené. Uživatel si skupiny dál rozbaluje sám;
 * skupina s otevřenou stránkou je rozbalená vždy. Ukládá se v prohlížeči (stejné klíče jako ruční rozbalení).
 */
export const NAV_GROUPS = ["manage", "records", "riskfind", "compliance", "operations", "regulation", "docs", "tools"] as const;
export type NavGroupId = (typeof NAV_GROUPS)[number];

export const NAV_PRESETS = ["all", "ciso", "it", "auditor", "compact"] as const;
export type NavPreset = (typeof NAV_PRESETS)[number];

const OPEN: Record<NavPreset, readonly NavGroupId[]> = {
  all: NAV_GROUPS,
  ciso: ["manage", "records", "riskfind", "compliance", "regulation", "docs"],
  it: ["records", "riskfind", "operations"],
  auditor: ["riskfind", "compliance", "docs"],
  compact: [],
};

export const NAV_PRESET_KEY = "contix.nav.preset";

export function currentNavPreset(): NavPreset | null {
  try {
    const v = localStorage.getItem(NAV_PRESET_KEY);
    return (NAV_PRESETS as readonly string[]).includes(v ?? "") ? (v as NavPreset) : null;
  } catch {
    return null;
  }
}

/** Nastaví rozbalení skupin podle předvolby a dá vědět menu (událost contix:navpreset). */
export function applyNavPreset(p: NavPreset) {
  const open = new Set<string>(OPEN[p]);
  try {
    for (const g of NAV_GROUPS) localStorage.setItem(`contix.nav.${g}`, open.has(g) ? "1" : "0");
    localStorage.setItem(NAV_PRESET_KEY, p);
  } catch {
    /* úložiště nedostupné – platí jen do obnovení stránky */
  }
  window.dispatchEvent(new CustomEvent("contix:navpreset", { detail: [...open] }));
}
