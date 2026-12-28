/**
 * Úvodní stránka po otevření aplikace (v1.227, ADR-299).
 *
 * - volba v profilu (uloží prohlížeč): „podle role“ (výchozí), Přehled, nebo konkrétní položka menu;
 * - podle role = `NAV_HOME` prvního profilu menu (vedení → Přehled pro vedení, SOC → SOC, IT → Aktiva…);
 * - přesměruje se jen jednou za otevření karty a jen když aplikace začíná na Přehledu – odkaz na konkrétní
 *   stránku i pozdější kliknutí na Přehled vedou tam, kam vedou.
 */
import { navHomeFor } from "@contix/shared";
import { useEffect, useState } from "react";
import { useMe } from "./auth";
import { useNavProfiles } from "./navPresets";

const KEY = "contix.home";
const SESSION_KEY = "contix.homeDone";
export type HomePref = "auto" | string;

export function getHomePref(): HomePref {
  try {
    return localStorage.getItem(KEY) || "auto";
  } catch {
    return "auto";
  }
}

export function setHomePref(p: HomePref) {
  try {
    if (p === "auto") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, p);
  } catch {
    /* úložiště nedostupné */
  }
  window.dispatchEvent(new CustomEvent("contix:home", { detail: p }));
}

export function useHomePref(): [HomePref, (p: HomePref) => void] {
  const [pref, setPref] = useState<HomePref>(getHomePref);
  useEffect(() => {
    const on = () => setPref(getHomePref());
    window.addEventListener("contix:home", on);
    return () => window.removeEventListener("contix:home", on);
  }, []);
  return [pref, setHomePref];
}

export const homeFor = navHomeFor;

/** Úvodní stránka přihlášeného uživatele. */
export function useHomeTarget(): string {
  const me = useMe();
  const { profiles } = useNavProfiles();
  const [pref] = useHomePref();
  return homeFor(pref, profiles, me);
}

/* jednorázové přesměrování při otevření karty / po přihlášení */
let startPath: string | undefined;
let decided: string | null | undefined;

/** Adresa, na které se aplikace po přihlášení otevřela (volá Layout při vykreslení; platí první volání). */
export function noteStartPath(path: string) {
  if (startPath === undefined) startPath = path;
}

/**
 * Kam přesměrovat z Přehledu hned po otevření aplikace (jinak null). Výsledek je stejný při opakovaném
 * vykreslení, dokud se adresa nezmění (`startRedirectDone`).
 */
export function startRedirect(home: string): string | null {
  if (decided !== undefined) return decided;
  let done = (startPath ?? "/") !== "/";
  try {
    if (sessionStorage.getItem(SESSION_KEY)) done = true;
    sessionStorage.setItem(SESSION_KEY, "1");
  } catch {
    /* úložiště nedostupné – přesměruje se při každém otevření */
  }
  decided = done || home === "/" ? null : home;
  return decided;
}

/** Po první změně adresy už Přehled nepřesměrovává (volá Layout). */
export function startRedirectDone(path: string) {
  if (path !== "/" && decided !== undefined) decided = null;
}

/** Po odhlášení: další přihlášení zase začne úvodní stránkou. */
export function resetStartRedirect() {
  startPath = undefined;
  decided = undefined;
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* úložiště nedostupné */
  }
}
