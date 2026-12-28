/** Podnavigace modulů jako záložky pod nadpisem (v1.147, jednotně s riziky); pracovní celky menu (v1.225, ADR-297). */
import type { SubNavItem } from "@/components/ui";
import type { useT } from "@/lib/i18n";

type T = ReturnType<typeof useT>;

export const controlsNav = (t: T): SubNavItem[] => [
  { to: "/controls", label: t("ctl.nav.catalog"), exact: true },
  { to: "/controls/soa", label: t("ctl.prohlaseniOAplikovatelnosti") },
  { to: "/controls/assurance", label: t("ctl.testyADukazy") },
  { to: "/controls/coverage", label: t("nav.coverage") },
  { to: "/controls/monitoring", label: t("mon.title") },
  { to: "/controls/sca", label: t("sca.title") },
  { to: "/controls/library", label: t("fwl.title") },
];

export const assetsNav = (t: T): SubNavItem[] => [
  { to: "/assets", label: t("ast.nav.inventory"), exact: true },
  { to: "/assets/hardening", label: t("ahd.tab") },
  { to: "/assets/scope", label: t("scope.nav") },
  { to: "/assets/graph", label: t("ag.title") },
  { to: "/assets/resilience", label: t("res.title") },
  { to: "/assets/certificates", label: t("tls.title") },
  { to: "/assets/maps", label: t("map.title") },
  { to: "/assets/zones", label: t("zn.title") },
  { to: "/assets/virtualization", label: t("virt.title"), module: "virtualization" },
  { to: "/assets/logging", label: t("lc.title") },
  { to: "/assets/locations", label: t("prem.title") },
  { to: "/assets/duplicates", label: t("ast.duplicity") },
];

/* ---------- pracovní celky menu (v1.225, ADR-297): jedna položka v menu, stránky jako záložky ----------
 * Podmínky (modul + oprávnění) jsou stejné jako u dřívějších samostatných položek menu. */

export const findingsNav = (t: T): SubNavItem[] => [
  { to: "/findings", label: t("nav.findings"), module: ["assets", "sectests", "audits"], perm: ["sectests:read", "assets:read", "audits:read"] },
  { to: "/vulnerabilities", label: t("nav.vulnerabilities"), module: "vulnerabilities", perm: ["assets:read"] },
  { to: "/security-tests", label: t("st.title"), module: "sectests", perm: ["sectests:read"] },
];

export const auditNav = (t: T): SubNavItem[] => [
  { to: "/audits", label: t("nav.audits"), module: "audits", perm: ["audits:read"] },
  { to: "/soc2", label: t("nav.soc2"), module: "soc2", perm: ["audits:read"] },
  { to: "/trust/{-$tab}", label: t("nav.trust"), module: "trust", perm: ["trust:read"] },
];

export const regulationNav = (t: T): SubNavItem[] => [
  { to: "/legislation", label: t("nav.legislation"), module: "legislation", perm: ["legislation:read"] },
  { to: "/infoservice", label: t("nav.infoservice"), module: "legislation", perm: ["legislation:read"] },
  { to: "/gdpr", label: t("nav.gdpr"), module: "gdpr", perm: ["gdpr:read"] },
  { to: "/aiact", label: t("nav.aiact"), module: "aiact", perm: ["aiact:read"] },
  { to: "/cra", label: t("nav.cra"), module: "cra", perm: ["cra:read"] },
];

export const docsNav = (t: T): SubNavItem[] => [
  { to: "/docs", label: t("nav.documents"), module: "policies", perm: ["obligations:self"] },
  { to: "/policies", label: t("nav.policies"), module: "policies", perm: ["policies:read"] },
  { to: "/knowledge", label: t("nav.knowledge"), module: "knowledge", perm: ["knowledge:read"] },
  { to: "/awareness", label: t("nav.awareness"), module: "awareness", perm: ["awareness:read"] },
];

export const accessNav = (t: T): SubNavItem[] => [
  { to: "/identity/{-$tab}", label: t("nav.tab.identity"), module: "identity", perm: ["identity:read"] },
  { to: "/access", label: t("nav.access"), module: "access", perm: ["access:request", "access:manage"] },
];

export const continuityNav = (t: T): SubNavItem[] => [
  { to: "/bia", label: t("nav.tab.bia"), module: "continuity", perm: ["bia:read"] },
  { to: "/continuity/exercises", label: t("nav.exercises"), module: "continuity", perm: ["bia:read"] },
];
