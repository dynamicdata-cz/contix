/**
 * Pravidla viditelnosti položek menu a záložek pracovních celků (v1.226, ADR-298).
 *
 * Jediné místo, kde je zapsáno, kdo položku menu uvidí: menu (`Layout.tsx`), záložky (`moduleNav.tsx`),
 * profily menu podle role (`NAV_PRIMARY`) i testy z toho vycházejí. Oprávnění i moduly se berou jako „stačí kterékoli“.
 * Dostupnost stránek a API dál hlídají oprávnění na serveru – tohle je jen menu.
 */
import type { MsgKey } from "./i18n";

export interface NavRule {
  /** stačí kterékoli z oprávnění; bez uvedení = bez omezení */
  perm?: readonly string[];
  /** stačí kterýkoli zapnutý modul; bez uvedení = bez omezení */
  module?: readonly string[];
}

export interface NavTab extends NavRule {
  to: string;
  label: MsgKey;
  exact?: boolean;
}

export interface NavCtx {
  permissions: readonly string[];
  enabledModules: readonly string[];
}

export function navRuleOk(rule: NavRule, ctx: NavCtx): boolean {
  if (rule.module && !rule.module.some((m) => ctx.enabledModules.includes(m))) return false;
  return !rule.perm || rule.perm.some((p) => ctx.permissions.includes(p));
}

/** Záložky pracovních celků. Klíč celku = cesta první záložky (stálý klíč pro profily menu a oblíbené). */
export const NAV_UNITS = {
  "/findings": [
    { to: "/findings", label: "nav.findings", module: ["assets", "sectests", "audits"], perm: ["sectests:read", "assets:read", "audits:read"] },
    { to: "/vulnerabilities", label: "nav.vulnerabilities", module: ["vulnerabilities"], perm: ["assets:read"] },
    { to: "/security-tests", label: "st.title", module: ["sectests"], perm: ["sectests:read"] },
  ],
  "/audits": [
    { to: "/audits", label: "nav.audits", module: ["audits"], perm: ["audits:read"] },
    { to: "/soc2", label: "nav.soc2", module: ["soc2"], perm: ["audits:read"] },
    { to: "/trust/{-$tab}", label: "nav.trust", module: ["trust"], perm: ["trust:read"] },
  ],
  "/legislation": [
    { to: "/legislation", label: "nav.legislation", module: ["legislation"], perm: ["legislation:read"] },
    { to: "/infoservice", label: "nav.infoservice", module: ["legislation"], perm: ["legislation:read"] },
    { to: "/gdpr", label: "nav.gdpr", module: ["gdpr"], perm: ["gdpr:read"] },
    { to: "/aiact", label: "nav.aiact", module: ["aiact"], perm: ["aiact:read"] },
    { to: "/cra", label: "nav.cra", module: ["cra"], perm: ["cra:read"] },
  ],
  "/docs": [
    { to: "/docs", label: "nav.documents", module: ["policies"], perm: ["obligations:self"] },
    { to: "/policies", label: "nav.policies", module: ["policies"], perm: ["policies:read"] },
    { to: "/knowledge", label: "nav.knowledge", module: ["knowledge"], perm: ["knowledge:read"] },
    { to: "/awareness", label: "nav.awareness", module: ["awareness"], perm: ["awareness:read"] },
  ],
  "/identity/{-$tab}": [
    { to: "/identity/{-$tab}", label: "nav.tab.identity", module: ["identity"], perm: ["identity:read"] },
    { to: "/access", label: "nav.access", module: ["access"], perm: ["access:request", "access:manage"] },
  ],
  "/bia": [
    { to: "/bia", label: "nav.tab.bia", module: ["continuity"], perm: ["bia:read"] },
    { to: "/continuity/exercises", label: "nav.exercises", module: ["continuity"], perm: ["bia:read"] },
  ],
} as const satisfies Record<string, readonly NavTab[]>;

export type NavUnitKey = keyof typeof NAV_UNITS;

/** Výjimky jako záložka celku Rizika (samostatná položka menu, když uživatel nečte rizika). */
export const NAV_EXCEPTIONS_TAB = {
  to: "/exceptions",
  label: "nav.exceptions",
  module: ["identity", "vulnerabilities", "risks", "controls"],
  perm: ["identity:read", "assets:read", "risks:read", "controls:read"],
} as const satisfies NavTab;

/**
 * Samostatné položky menu (klíč = `to` odkazu). Položky se zvláštní podmínkou, které nejde zapsat pravidlem
 * (přehled skupiny, AI, administrace, portál auditora, nahlášení události), zůstávají jen v `Layout.tsx`
 * a do profilů menu nepatří.
 */
export const NAV_ITEMS = {
  "/isms": { module: ["isms"], perm: ["isms:read"] },
  "/compliance-path": { perm: ["isms:read", "risks:read", "controls:read", "incidents:read", "suppliers:read", "audits:read", "bia:read", "gdpr:read"] },
  "/quality": { perm: ["assets:read", "risks:read", "controls:read", "processes:read", "suppliers:read", "actions:read", "sectests:read"] },
  "/leadership": { perm: ["isms:read", "risks:read", "controls:read"] },
  "/management": { perm: ["isms:read", "risks:read", "controls:read"] },
  "/projects": { module: ["projects"], perm: ["projects:read"] },
  "/organization": { module: ["organization"], perm: ["org:read"] },
  "/processes": { module: ["processes"], perm: ["processes:read"] },
  "/assets": { module: ["assets"], perm: ["assets:read"] },
  "/suppliers": { module: ["suppliers"], perm: ["suppliers:read"] },
  "/tags": { perm: ["assets:read", "risks:read", "suppliers:read"] },
  "/risks": { module: ["risks"], perm: ["risks:read"] },
  "/controls": { module: ["controls"], perm: ["controls:read"] },
  // kdo jen hlásí, vidí pod stejným klíčem „Nahlásit událost“
  "/incidents": { module: ["incidents"], perm: ["incidents:read", "incidents:report"] },
  "/phishing": { module: ["soc"], perm: ["incidents:report"] },
  "/soc/{-$tab}": { module: ["soc"], perm: ["soc:read"] },
  "/discovery": { module: ["discovery"], perm: ["assets:read"] },
  "/import": { perm: ["assets:write", "risks:write", "processes:write", "controls:write", "suppliers:write"] },
} as const satisfies Record<string, NavRule>;

export type NavItemKey = keyof typeof NAV_ITEMS;

/** Záložky celku, které uživatel uvidí (pořadí zachováno). */
export function navUnitTabs(unit: NavUnitKey, ctx: NavCtx): NavTab[] {
  return (NAV_UNITS[unit] as readonly NavTab[]).filter((x) => navRuleOk(x, ctx));
}

/** Uvidí uživatel položku menu s tímto klíčem (samostatnou položku nebo celek)? Neznámý klíč = ne. */
export function navKeyVisible(key: string, ctx: NavCtx): boolean {
  if (key in NAV_UNITS) return navUnitTabs(key as NavUnitKey, ctx).length > 0;
  if (key in NAV_ITEMS) return navRuleOk(NAV_ITEMS[key as NavItemKey], ctx);
  return false;
}

/** Všechny klíče, které mohou být v profilu menu (pro kontrolu profilů a úpravu v administraci). */
export const NAV_KEYS: readonly string[] = [...Object.keys(NAV_ITEMS), ...Object.keys(NAV_UNITS)];
