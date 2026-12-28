/* ============================================================
 * Menu podle role (v1.224, ADR-296). Oprávnění dál rozhodují, co je dostupné; profil určuje, co je v menu
 * nahoře („Pro vaši roli“) – ostatní dostupné položky jsou pod „Další“. Profil se odvozuje ze systémových rolí
 * uživatele; vlastní role (bez shody) a admin = celé menu. Uživatel si profil může přepnout (předvolba v prohlížeči).
 * ============================================================ */

export const NAV_PROFILES = ["management", "manager", "auditor", "soc", "it", "privacy"] as const;
export type NavProfile = (typeof NAV_PROFILES)[number];

/** Položky profilu v pořadí – cesty odkazů menu (stejné jako `to` v menu; dostupnost dál podle oprávnění a modulů). */
export const NAV_PRIMARY: Record<NavProfile, readonly string[]> = {
  // klíče = pracovní celky menu (v1.225, ADR-297): /findings, /audits, /docs, /legislation, /identity/{-$tab}, /bia …
  management: ["/leadership", "/management", "/compliance-path", "/risks", "/incidents", "/docs"],
  manager: ["/isms", "/compliance-path", "/management", "/controls", "/risks", "/findings", "/incidents", "/assets", "/suppliers", "/audits", "/docs", "/legislation"],
  auditor: ["/controls", "/audits", "/findings", "/risks", "/docs"],
  soc: ["/soc/{-$tab}", "/incidents", "/assets", "/findings", "/phishing"],
  it: ["/assets", "/findings", "/discovery", "/identity/{-$tab}", "/incidents"],
  privacy: ["/legislation", "/incidents", "/processes", "/suppliers", "/docs", "/risks"],
};

/** Systémová role → profil menu. Role bez profilu (admin, garant, zaměstnanec, čtenář, vlastní) profil neurčují. */
export const ROLE_NAV_PROFILE: Record<string, NavProfile> = {
  management: "management",
  ciso: "manager",
  security_manager: "manager",
  architect: "manager",
  auditor: "auditor",
  soc_l1: "soc",
  soc_l2: "soc",
  it_admin: "it",
  privacy_officer: "privacy",
};

/**
 * Profily z rolí uživatele (bez duplicit, v pořadí NAV_PROFILES). Admin nebo žádná rozpoznaná role = [] (celé menu).
 */
export function navProfilesForRoles(roleKeys: readonly string[]): NavProfile[] {
  if (roleKeys.includes("admin")) return [];
  const got = new Set(roleKeys.map((k) => ROLE_NAV_PROFILE[k]).filter((p): p is NavProfile => !!p));
  return NAV_PROFILES.filter((p) => got.has(p));
}

/** Profily upravené organizací (Administrace → Menu podle role, v1.228, ADR-300); chybějící profil = výchozí. */
export type NavProfileOverrides = Partial<Record<NavProfile, string[]>>;

/** Položky profilu: úprava organizace, jinak výchozí `NAV_PRIMARY`. */
export function navProfileItems(p: NavProfile, overrides?: NavProfileOverrides | null): readonly string[] {
  return overrides?.[p] ?? NAV_PRIMARY[p];
}

/** Položky „Pro vaši roli“ pro jeden nebo víc profilů (sjednocení v pořadí profilů). */
export function navPrimaryFor(profiles: readonly NavProfile[], overrides?: NavProfileOverrides | null): string[] {
  const out: string[] = [];
  for (const p of profiles) for (const to of navProfileItems(p, overrides)) if (!out.includes(to)) out.push(to);
  return out;
}

/** Nejvýš tolik položek v profilu – sekce „Pro vaši roli“ má zůstat krátká. */
export const NAV_PROFILE_MAX = 16;
