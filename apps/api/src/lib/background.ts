/* ============================================================
 * Dlouhé ruční akce (v1.220): požadavek počká nejvýš `waitMs`; když úloha do té doby neskončí, doběhne na pozadí
 * a klient se ptá na stav. Jedna úloha daného klíče najednou (opakované kliknutí se připojí k běžící).
 * Důvod: proxy a server nesmí držet otevřený požadavek minuty (dřív HTTP 502 u stahování zdrojů hrozeb).
 * ============================================================ */

const running = new Map<string, { startedAt: string; promise: Promise<unknown> }>();

/** Kdy začala běžící úloha (null = neběží). */
export function backgroundStartedAt(key: string): string | null {
  return running.get(key)?.startedAt ?? null;
}

/**
 * Spustí úlohu (nebo se připojí k běžící) a počká nejvýš `waitMs`.
 * Vrací `{ done: true, value }`, nebo `{ done: false }`, když úloha běží dál na pozadí. Chyba úlohy na pozadí
 * se jen zaloguje – úloha si výsledek a chyby ukládá sama (stav zdroje, stav připojení).
 */
export async function runWithin<T>(key: string, job: () => Promise<T>, waitMs = 8_000): Promise<{ done: true; value: T } | { done: false; startedAt: string }> {
  let cur = running.get(key) as { startedAt: string; promise: Promise<T> } | undefined;
  if (!cur) {
    const promise = job().finally(() => running.delete(key));
    promise.catch((e) => console.warn(`Úloha ${key} selhala:`, (e as Error).message));
    cur = { startedAt: new Date().toISOString(), promise };
    running.set(key, cur);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((r) => (timer = setTimeout(() => r("timeout"), waitMs)));
  try {
    const r = await Promise.race([cur.promise.then((value) => ({ value })), timeout]);
    return r === "timeout" ? { done: false, startedAt: cur.startedAt } : { done: true, value: r.value };
  } finally {
    clearTimeout(timer);
  }
}
