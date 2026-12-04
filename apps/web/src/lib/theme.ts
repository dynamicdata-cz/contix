import { TOPBAR_COLORS, type TopbarColor } from "@contix/shared";
/** Barevné motivy CONTIX – volba uživatele, uložená jen v prohlížeči (vzhled není citlivý ani sdílený). */
export const THEMES = [
  { key: "night", label: "Noc", hint: "Indigo, soumračná levandulová a tmavě modré karty (výchozí)", swatch: ["#5148e5", "#262840", "#eceef7"] },
  { key: "blue", label: "Modrá", hint: "Svěží modrá, chladné šedé tóny", swatch: ["#2c54d6", "#f6f8fb", "#ffffff"] },
  { key: "petrol", label: "Petrolej", hint: "Klidná zelenomodrá, teplé neutrální tóny", swatch: ["#157266", "#f7f6f3", "#ffffff"] },
  // barvy roku 2027 (v1.149, ADR-239)
  { key: "aqua", label: "Aqua 2027", hint: "PANTONE 14-4812 Aqua Splash, podklad Cloud Dancer, antracitové detaily", swatch: ["#85ced1", "#f0efea", "#383e42"] },
  { key: "sage", label: "Šalvěj", hint: "Soulful Sage se zemitou Country Soil a krémově bílou", swatch: ["#a3a793", "#f2efe9", "#9e9388"] },
  { key: "gallery", label: "Galerie", hint: "Luminous Blue, jílová Clay a slonová kost", swatch: ["#1c3d86", "#e6d6b8", "#b59482"] },
  { key: "webster", label: "Webster", hint: "Webster Green, Glacier White a Cape May Cobblestone", swatch: ["#64806c", "#f4f3ee", "#aba79e"] },
] as const;
export type ThemeKey = (typeof THEMES)[number]["key"];
const KEY = "contix.theme";

export function getTheme(): ThemeKey {
  try {
    const v = localStorage.getItem(KEY);
    return THEMES.some((t) => t.key === v) ? (v as ThemeKey) : "night";
  } catch {
    return "night";
  }
}
export function applyTheme(t: ThemeKey) {
  if (t === "blue") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}
export function setTheme(t: ThemeKey) {
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* úložiště nedostupné – motiv platí jen do obnovení stránky */
  }
  applyTheme(t);
}

/* ---------- světlý / tmavý režim (v1.08, ADR-104) ---------- */
export const MODES = ["system", "light", "dark"] as const;
export type ModeKey = (typeof MODES)[number];
const MODE_KEY = "contix.mode";

export function getMode(): ModeKey {
  try {
    const v = localStorage.getItem(MODE_KEY);
    return (MODES as readonly string[]).includes(v ?? "") ? (v as ModeKey) : "system";
  } catch {
    return "system";
  }
}
const media = typeof window !== "undefined" ? window.matchMedia?.("(prefers-color-scheme: dark)") : undefined;
/** Nastaví `html[data-mode]` podle volby (u „podle systému“ sleduje změnu nastavení systému). */
export function applyMode(m: ModeKey = getMode()) {
  const dark = m === "dark" || (m === "system" && !!media?.matches);
  document.documentElement.dataset.mode = dark ? "dark" : "light";
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}
media?.addEventListener?.("change", () => getMode() === "system" && applyMode("system"));
export function setMode(m: ModeKey) {
  try {
    localStorage.setItem(MODE_KEY, m);
  } catch {
    /* úložiště nedostupné */
  }
  applyMode(m);
}

/* ---------- barva horní lišty (v1.45, ADR-142) ---------- */
const TOPBAR_KEY = "contix.topbar";
export const TOPBAR_EVENT = "contix-topbar";
export function getTopbar(): TopbarColor {
  try {
    const v = localStorage.getItem(TOPBAR_KEY);
    return (TOPBAR_COLORS as readonly string[]).includes(v ?? "") ? (v as TopbarColor) : "default";
  } catch {
    return "default";
  }
}
export function setTopbar(c: TopbarColor) {
  try {
    localStorage.setItem(TOPBAR_KEY, c);
  } catch {
    /* úložiště nedostupné */
  }
  window.dispatchEvent(new Event(TOPBAR_EVENT));
}
