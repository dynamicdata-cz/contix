import type { SubNavItem } from "@/components/ui";
import { NAV_EXCEPTIONS_TAB } from "@contix/shared";
import { useT } from "@/lib/i18n";

/** Podsekce modulu Rizika (v1.36, ADR-133) – stejný řádek v registru i na podstránkách. */
export function useRiskNav(): SubNavItem[] {
  return riskNavItems(useT());
}

/** Záložky rizik pro dané `t` (bez hooku – menu je potřebuje mimo stránku rizik, v1.225). */
export function riskNavItems(t: ReturnType<typeof useT>): SubNavItem[] {
  return [
    { to: "/risks/today", label: t("rtd.nav") },
    { to: "/risks/guide", label: t("rgd.nav") },
    { to: "/risks", label: t("rsk.nav.register"), exact: true },
    { to: "/risks/hierarchy", label: t("rsk.h.nav") },
    { to: "/risks/model", label: t("rmd.nav") },
    { to: "/risks/cycles", label: t("rsk.rocniHodnoceni") },
    { to: "/risks/scenarios", label: t("rsc.button") },
    { to: "/risks/modeling", label: t("tm.nav") },
    { to: "/risks/appetite", label: t("rap.button") },
    { to: "/risks/quant", label: t("rsk.kvantitativne") },
    { to: "/risks/plan", label: t("rsk.planZvladani") },
    { to: "/risks/raci", label: t("raci.nav") },
    { to: "/risks/catalog", label: t("rsk.katalogHrozebAZranitelnosti") },
    // pracovní celek Rizika (v1.225, ADR-297): výjimky a přijatá rizika ze všech modulů
    { ...NAV_EXCEPTIONS_TAB, label: t(NAV_EXCEPTIONS_TAB.label) },
  ];
}
