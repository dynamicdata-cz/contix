/**
 * Stav filtrů seznamu v adrese stránky (v1.06, ADR-102): návrat z detailu zachová filtr a odkaz lze sdílet.
 * Prázdná / výchozí hodnota se z adresy odebere; zápis nahrazuje položku historie (Zpět nevrací jednotlivé úhozy).
 */
import { useNavigate, useRouterState, useSearch } from "@tanstack/react-router";
import { useCallback, useEffect } from "react";

export function useUrlParam<T extends string = string>(key: string, def = "" as T): [T, (v: T) => void] {
  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const nav = useNavigate();
  const raw = search[key];
  const value = (raw === undefined || raw === null ? def : String(raw)) as T;
  const set = useCallback(
    (v: T) => {
      nav({ to: ".", search: ((prev: Record<string, unknown>) => ({ ...prev, [key]: v === def || v === "" ? undefined : v })) as never, replace: true });
    },
    [nav, key, def],
  );
  return [value, set];
}

export function useUrlFlag(key: string): [boolean, (v: boolean) => void] {
  const [v, set] = useUrlParam<string>(key, "");
  return [v === "1" || v === "true", useCallback((b: boolean) => set(b ? "1" : ""), [set])];
}

/** Řazení seznamu v adrese (`?sort=klíč:asc|desc`, v1.09). */
export function useUrlSort<K extends string>(): [{ key: K; dir: "asc" | "desc" } | null, (s: { key: K; dir: "asc" | "desc" } | null) => void] {
  const [raw, set] = useUrlParam<string>("sort", "");
  const [key, dir] = raw.split(":");
  const value = key && (dir === "asc" || dir === "desc") ? { key: key as K, dir: dir as "asc" | "desc" } : null;
  return [value, useCallback((s: { key: K; dir: "asc" | "desc" } | null) => set(s ? `${s.key}:${s.dir}` : ""), [set])];
}

/** Nastaví více parametrů adresy najednou (uložený pohled, reset filtrů). */
export function useUrlBatch(): (patch: Record<string, string | null | undefined>) => void {
  const nav = useNavigate();
  return useCallback(
    (patch) => {
      nav({ to: ".", search: ((prev: Record<string, unknown>) => {
        const next: Record<string, unknown> = { ...prev };
        for (const [k, v] of Object.entries(patch)) next[k] = v ? v : undefined;
        return next;
      }) as never, replace: true });
    },
    [nav],
  );
}

/**
 * Záložka jako část cesty (v1.139, ADR-229): `/soc` = výchozí záložka, `/soc/cases` = záložka „cases“.
 * Odkaz na záložku jde uložit a drobečková navigace vede na ni. Starý tvar `?tab=` se přesměruje na cestu
 * (ostatní parametry zůstanou), takže odkazy z dřívějších e-mailů a záložek dál fungují.
 */
export function usePathTab<K extends string>(base: string, keys: readonly K[], def: K): [K, (k: K) => void] {
  const nav = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const is = (x: unknown): x is K => typeof x === "string" && (keys as readonly string[]).includes(x);
  const seg = path.startsWith(`${base}/`) ? path.slice(base.length + 1).split("/")[0] : "";
  const legacy = is(search.tab) ? search.tab : null;
  const to = (k: K) => (k === def ? base : `${base}/${k}`);
  useEffect(() => {
    if (search.tab === undefined) return;
    const { tab: _drop, ...rest } = search;
    nav({ to: legacy ? to(legacy) : path, search: rest as never, replace: true } as never);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.tab]);
  const value: K = legacy ?? (is(seg) ? seg : def);
  const set = useCallback((k: K) => nav({ to: to(k), search: {} as never } as never), [nav, base, def]);
  return [value, set];
}
