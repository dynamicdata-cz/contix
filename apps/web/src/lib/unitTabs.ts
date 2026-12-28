/**
 * Poslední záložka pracovního celku (v1.226, ADR-298): položka celku v menu vede na záložku, kde uživatel
 * naposledy pracoval. Jen pohodlí v tomto prohlížeči – chybějící nebo nedostupné úložiště nic nerozbije.
 */
const KEY = "contix.unitTab:";

const base = (to: string) => to.replace(/\/\{-\$\w+\}$/, "");

/** Záložka, pod kterou adresa patří (nejdelší shoda), jinak null. */
export function tabForPath(tabs: readonly { to: string }[], path: string): string | null {
  let best: string | null = null;
  let len = -1;
  for (const x of tabs) {
    const b = base(x.to);
    if ((path === b || path.startsWith(`${b}/`)) && b.length > len) {
      best = x.to;
      len = b.length;
    }
  }
  return best;
}

export function rememberUnitTab(unit: string, tab: string) {
  try {
    localStorage.setItem(KEY + unit, tab);
  } catch {
    /* úložiště nedostupné */
  }
}

/** Cíl položky celku: zapamatovaná záložka, pokud ji uživatel pořád vidí, jinak první viditelná. */
export function unitTarget(unit: string, tabs: readonly { to: string }[]): string {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY + unit);
  } catch {
    /* úložiště nedostupné */
  }
  return saved && tabs.some((x) => x.to === saved) ? saved : tabs[0]!.to;
}
