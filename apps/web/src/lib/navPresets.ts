import { NAV_PROFILES, navPrimaryFor, navProfilesForRoles, type NavProfile } from "@contix/shared";
import { useEffect, useState } from "react";
import { useMe } from "./auth";

/**
 * Menu podle role (v1.224, ADR-296; navazuje na předvolby z v1.196). Volba se ukládá v prohlížeči:
 * auto = podle rolí uživatele, all = celé menu bez sekce „Pro vaši roli“, jinak jeden profil (i admin si tak
 * prohlédne, jak menu vypadá pro jinou roli – jen uspořádání, oprávnění se nemění).
 */
export const NAV_PRESETS = ["auto", "all", ...NAV_PROFILES] as const;
export type NavPreset = (typeof NAV_PRESETS)[number];

export const NAV_PRESET_KEY = "contix.nav.preset";
const LEGACY: Record<string, NavPreset> = { ciso: "manager", it: "it", auditor: "auditor", compact: "auto", all: "all" };

export function currentNavPreset(): NavPreset {
  try {
    const v = localStorage.getItem(NAV_PRESET_KEY) ?? "auto";
    if ((NAV_PRESETS as readonly string[]).includes(v)) return v as NavPreset;
    return LEGACY[v] ?? "auto";
  } catch {
    return "auto";
  }
}

export function applyNavPreset(p: NavPreset) {
  try {
    localStorage.setItem(NAV_PRESET_KEY, p);
  } catch {
    /* úložiště nedostupné – platí jen do obnovení stránky */
  }
  window.dispatchEvent(new CustomEvent("contix:navpreset", { detail: p }));
}

/** Profily menu pro přihlášeného uživatele (prázdné = celé menu) a položky sekce „Pro vaši roli“. */
export function useNavProfiles(): { profiles: NavProfile[]; primary: string[]; preset: NavPreset } {
  const me = useMe();
  const [preset, setPreset] = useState<NavPreset>(currentNavPreset);
  useEffect(() => {
    const on = (e: Event) => setPreset((e as CustomEvent<NavPreset>).detail ?? currentNavPreset());
    window.addEventListener("contix:navpreset", on);
    return () => window.removeEventListener("contix:navpreset", on);
  }, []);
  const roleKeys = (me.user.roles ?? []).map((r) => r.key);
  const profiles: NavProfile[] = preset === "auto" ? navProfilesForRoles(roleKeys) : preset === "all" ? [] : [preset];
  // profily upravené organizací (Administrace → Menu podle role, v1.228)
  return { profiles, primary: navPrimaryFor(profiles, me.navProfiles), preset };
}
