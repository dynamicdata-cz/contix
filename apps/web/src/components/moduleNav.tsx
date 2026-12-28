/** Podnavigace modulů jako záložky pod nadpisem (v1.147, jednotně s riziky); pracovní celky menu (v1.225, ADR-297). */
import type { SubNavItem } from "@/components/ui";
import type { useT } from "@/lib/i18n";
import { NAV_UNITS, type NavTab, type NavUnitKey } from "@contix/shared";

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
 * Záložky a jejich podmínky jsou v `NAV_UNITS` (shared/navItems.ts, v1.226), tady se jen doplní popisky. */

const unitTabs = (t: T, unit: NavUnitKey): SubNavItem[] => (NAV_UNITS[unit] as readonly NavTab[]).map((x) => ({ ...x, label: t(x.label) }));

export const findingsNav = (t: T): SubNavItem[] => unitTabs(t, "/findings");
export const auditNav = (t: T): SubNavItem[] => unitTabs(t, "/audits");
export const regulationNav = (t: T): SubNavItem[] => unitTabs(t, "/legislation");
export const docsNav = (t: T): SubNavItem[] => unitTabs(t, "/docs");
export const accessNav = (t: T): SubNavItem[] => unitTabs(t, "/identity/{-$tab}");
export const continuityNav = (t: T): SubNavItem[] => unitTabs(t, "/bia");
