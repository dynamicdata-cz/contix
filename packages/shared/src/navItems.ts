/**
 * Pravidla viditelnosti položek menu a záložek pracovních celků (v1.226, ADR-298).
 *
 * Jediné místo, kde je zapsáno, kdo položku menu uvidí: menu (`Layout.tsx`), záložky (`moduleNav.tsx`),
 * profily menu podle role (`NAV_PRIMARY`) i testy z toho vycházejí. Oprávnění i moduly se berou jako „stačí kterékoli“.
 * Dostupnost stránek a API dál hlídají oprávnění na serveru – tohle je jen menu.
 */
import type { MsgKey } from "./i18n";
import { NAV_PROFILE_MAX, type NavProfile } from "./navProfiles";
import type { ObligationItem, ObligationKind } from "./notifications";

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
    { to: "/inspections", label: "nav.inspections", module: ["controls"], perm: ["controls:read"] },
    { to: "/history", label: "nav.history", module: ["controls", "risks", "policies"], perm: ["controls:read", "risks:read", "policies:read"] },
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
    { to: "/continuity/impact", label: "nav.impact", module: ["assets"], perm: ["assets:read"] },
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
  "/isms": { label: "nav.isms", module: ["isms"], perm: ["isms:read"] },
  "/compliance-path": { label: "nav.compliancePath", perm: ["isms:read", "risks:read", "controls:read", "incidents:read", "suppliers:read", "audits:read", "bia:read", "gdpr:read"] },
  "/quality": { label: "nav.quality", perm: ["assets:read", "risks:read", "controls:read", "processes:read", "suppliers:read", "actions:read", "sectests:read"] },
  "/leadership": { label: "nav.leadership", perm: ["isms:read", "risks:read", "controls:read"] },
  "/management": { label: "nav.managementReport", perm: ["isms:read", "risks:read", "controls:read"] },
  "/projects": { label: "nav.projects", module: ["projects"], perm: ["projects:read"] },
  "/organization": { label: "nav.organization", module: ["organization"], perm: ["org:read"] },
  "/processes": { label: "nav.processes", module: ["processes"], perm: ["processes:read"] },
  "/assets": { label: "nav.assets", module: ["assets"], perm: ["assets:read"] },
  "/suppliers": { label: "nav.suppliers", module: ["suppliers"], perm: ["suppliers:read"] },
  "/tags": { label: "nav.tags", perm: ["assets:read", "risks:read", "suppliers:read"] },
  "/risks": { label: "nav.risks", module: ["risks"], perm: ["risks:read"] },
  "/controls": { label: "nav.controls", module: ["controls"], perm: ["controls:read"] },
  // kdo jen hlásí, vidí pod stejným klíčem „Nahlásit událost“
  "/incidents": { label: "nav.incidents", module: ["incidents"], perm: ["incidents:read", "incidents:report"] },
  "/phishing": { label: "nav.reportPhishing", module: ["soc"], perm: ["incidents:report"] },
  "/soc/{-$tab}": { label: "nav.soc", module: ["soc"], perm: ["soc:read"] },
  "/discovery": { label: "nav.discovery", module: ["discovery"], perm: ["assets:read"] },
  "/import": { label: "nav.import", perm: ["assets:write", "risks:write", "processes:write", "controls:write", "suppliers:write"] },
} as const satisfies Record<string, NavRule & { label: MsgKey }>;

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

/** Popisky celků v menu (v1.227). */
export const NAV_UNIT_LABELS: Record<NavUnitKey, MsgKey> = {
  "/findings": "nav.findings",
  "/audits": "nav.auditsUnit",
  "/legislation": "nav.regulationUnit",
  "/docs": "nav.docsUnit",
  "/identity/{-$tab}": "nav.identity",
  "/bia": "nav.continuity",
};

/** Popisek položky menu podle klíče (samostatná položka nebo celek). */
export function navKeyLabel(key: string): MsgKey | null {
  if (key in NAV_UNITS) return NAV_UNIT_LABELS[key as NavUnitKey];
  if (key in NAV_ITEMS) return NAV_ITEMS[key as NavItemKey].label;
  return null;
}

/**
 * Úvodní stránka po otevření aplikace podle profilu menu (v1.227, ADR-299). „/“ = Přehled.
 * Uživatel si ji může změnit v profilu; přesměruje se jen jednou při otevření, kliknutí na Přehled vede vždy na Přehled.
 */
export const NAV_HOME: Record<NavProfile, string> = {
  management: "/leadership",
  manager: "/",
  auditor: "/controls",
  soc: "/soc/{-$tab}",
  it: "/assets",
  privacy: "/",
};

/**
 * Úkoly z Moje práce podle položky menu (v1.227, ADR-299) – odznak „čeká na vás“ u celku nebo položky.
 * Položky s vlastním odznakem (Předpisy: varování NÚKIB, Identity a přístupy: žádosti ke schválení) tu nejsou.
 */
export const OBLIGATION_NAV: Partial<Record<ObligationKind, string>> = {
  risk_action: "/risks",
  risk_review: "/risks",
  risk_trigger: "/risks",
  kri_measure: "/risks",
  exception_expiry: "/risks",
  finding: "/findings",
  vuln_remediation: "/findings",
  audit: "/audits",
  audit_request: "/audits",
  policy_review: "/docs",
  policy_ack: "/docs",
  training: "/docs",
  doc_approval: "/docs",
  doc_retention: "/docs",
  policy_adoption: "/docs",
  awareness_topics: "/docs",
  exercise: "/bia",
  plan_test: "/bia",
  control_test: "/controls",
  evidence_expiry: "/controls",
  assessment_cycle: "/controls",
  incident_report: "/incidents",
  soc_sla: "/soc/{-$tab}",
  supplier_questionnaire: "/suppliers",
  supplier_report: "/suppliers",
  supplier_qualification: "/suppliers",
  supplier_access: "/suppliers",
  contract: "/suppliers",
};

/** Úvodní stránka: volba uživatele („auto“ = podle prvního profilu menu); nedostupná položka = Přehled „/“. */
export function navHomeFor(pref: string, profiles: readonly NavProfile[], ctx: NavCtx): string {
  const target = pref === "auto" ? (profiles[0] ? NAV_HOME[profiles[0]] : "/") : pref;
  if (target === "/") return "/";
  return navKeyVisible(target, ctx) ? target : "/";
}

export interface NavCount {
  n: number;
  overdue: number;
}

/** Počty úkolů „čeká na vás“ podle položky menu – bez úkolů s termínem později (stejně jako Moje práce). */
export function obligationNavCounts(items: readonly Pick<ObligationItem, "kind" | "urgency">[]): Record<string, NavCount> {
  const out: Record<string, NavCount> = {};
  for (const o of items) {
    const key = OBLIGATION_NAV[o.kind];
    if (!key || o.urgency === "later") continue;
    const c = (out[key] ??= { n: 0, overdue: 0 });
    c.n++;
    if (o.urgency === "overdue") c.overdue++;
  }
  return out;
}

/** Kontrola položek profilu menu (v1.228): jen známé klíče, bez opakování, 1–NAV_PROFILE_MAX. Vrací chybu nebo null. */
export function validateNavProfileKeys(keys: readonly string[]): string | null {
  if (!keys.length) return "Profil menu musí mít aspoň jednu položku.";
  if (keys.length > NAV_PROFILE_MAX) return `Profil menu může mít nejvýš ${NAV_PROFILE_MAX} položek.`;
  if (new Set(keys).size !== keys.length) return "Položka je v profilu menu dvakrát.";
  if (keys.some((k) => !NAV_KEYS.includes(k))) return "Neznámá položka menu.";
  return null;
}

/** Systémové role profilu, které položku neuvidí (všechny moduly zapnuté) – upozornění v administraci. */
export function navKeyHiddenFor(key: string, roles: readonly { key: string; permissions: readonly string[] }[], enabledModules: readonly string[]): string[] {
  return roles.filter((r) => !navKeyVisible(key, { permissions: r.permissions, enabledModules })).map((r) => r.key);
}
