/* ============================================================
 * Menu podle role (v1.224, ADR-296). Oprávnění dál rozhodují, co je dostupné; profil určuje, co je v menu
 * nahoře („Pro vaši roli“) – ostatní dostupné položky jsou pod „Další“. Profil se odvozuje ze systémových rolí
 * uživatele; vlastní role (bez shody) a admin = celé menu. Uživatel si profil může přepnout (předvolba v prohlížeči).
 * ============================================================ */

export const NAV_PROFILES = ["management", "manager", "auditor", "soc", "it", "privacy"] as const;
export type NavProfile = (typeof NAV_PROFILES)[number];

/** Položky profilu v pořadí – cesty odkazů menu (stejné jako `to` v menu; dostupnost dál podle oprávnění a modulů). */
export const NAV_PRIMARY: Record<NavProfile, readonly string[]> = {
  management: ["/leadership", "/management", "/compliance-path", "/risks", "/incidents", "/policies"],
  manager: ["/isms", "/compliance-path", "/management", "/controls", "/risks", "/findings", "/incidents", "/assets", "/suppliers", "/audits", "/policies", "/infoservice"],
  auditor: ["/controls", "/controls/coverage", "/controls/monitoring", "/audits", "/findings", "/risks", "/policies", "/exceptions"],
  soc: ["/soc/{-$tab}", "/incidents", "/assets", "/vulnerabilities", "/findings", "/phishing"],
  it: ["/assets", "/vulnerabilities", "/findings", "/discovery", "/identity/{-$tab}", "/access", "/incidents", "/security-tests"],
  privacy: ["/gdpr", "/incidents", "/processes", "/suppliers", "/policies", "/aiact", "/risks"],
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

/** Položky „Pro vaši roli“ pro jeden nebo víc profilů (sjednocení v pořadí profilů). */
export function navPrimaryFor(profiles: readonly NavProfile[]): string[] {
  const out: string[] = [];
  for (const p of profiles) for (const to of NAV_PRIMARY[p]) if (!out.includes(to)) out.push(to);
  return out;
}
