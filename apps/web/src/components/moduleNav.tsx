/** Podnavigace modulů jako záložky pod nadpisem (v1.147, jednotně s riziky): opatření a aktiva. */
import type { SubNavItem } from "@/components/ui";
import type { useT } from "@/lib/i18n";

type T = ReturnType<typeof useT>;

export const controlsNav = (t: T): SubNavItem[] => [
  { to: "/controls", label: t("ctl.nav.catalog"), exact: true },
  { to: "/controls/soa", label: t("ctl.prohlaseniOAplikovatelnosti") },
  { to: "/controls/assurance", label: t("ctl.testyADukazy") },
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
