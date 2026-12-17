/** Pravidla Wazuhu s technikami ATT&CK pro matici pokrytí (v1.145, ADR-235): načtení přes Wazuh API (Wazuh 5: katalog
 * pravidel v indexeru wazuh-threatintel-rules, v1.199), mezipaměť 30 min. */
import { connectionCovers, wazuhRuleTechniques, type AttackRuleSource } from "@contix/shared";
import type { Config } from "../../config";
import type { Db } from "../../db/client";
import { listWazuh, wazuhApiReady, wazuhIndexerReady } from "../connections/wazuh";
import { detectWazuhVersion, wazuh5Rules } from "../connections/wazuhAdapter";
import { wazuhApiClient, type FetchLike } from "../discovery/connectors/wazuh";

const TTL = 30 * 60_000;
const PAGE = 500;
const MAX = 20_000;
type Entry = { at: number; counts: Record<string, number>; source: AttackRuleSource };
const cache = new Map<string, Entry>();

/** Pro testy: vyprázdní mezipaměť. */
export const clearRuleCoverageCache = () => cache.clear();

export async function wazuhRuleCoverage(
  db: Db,
  config: Config,
  companyIds: string[],
  opts: { fetchImpl?: FetchLike; refresh?: boolean; now?: number } = {},
): Promise<{ rules: Record<string, number>; sources: AttackRuleSource[]; syncedAt: string | null }> {
  const now = opts.now ?? Date.now();
  const conns = (await listWazuh(db, config, { enabledOnly: true })).filter((w) => wazuhApiReady(w) && companyIds.some((id) => connectionCovers(w, id)));
  const rules: Record<string, number> = {};
  const sources: AttackRuleSource[] = [];
  let oldest: number | null = null;
  for (const w of conns) {
    const key = `${w.id}|${w.alertMinLevel}`;
    let e = cache.get(key);
    if (!e || opts.refresh || now - e.at > TTL) {
      try {
        const items: { level?: number; mitre?: unknown; status?: string }[] = [];
        if ((await detectWazuhVersion(db, w, opts.fetchImpl)) === 5) {
          if (!wazuhIndexerReady(w)) throw new Error("Wazuh 5 má katalog pravidel jen ve Wazuh Indexeru – vyplňte u připojení indexer.");
          items.push(...(await wazuh5Rules(w, opts.fetchImpl)));
        } else {
          const api = await wazuhApiClient({ url: w.url, user: w.user, password: w.password!, verifyTls: w.verifyTls }, opts.fetchImpl);
          for (let offset = 0; offset < MAX; offset += PAGE) {
            const page = await api.get(`/rules?status=enabled&limit=${PAGE}&offset=${offset}`);
            items.push(...page.items);
            if (!page.items.length || offset + page.items.length >= page.total) break;
          }
        }
        const r = wazuhRuleTechniques(items, w.alertMinLevel);
        e = { at: now, counts: r.counts, source: { name: w.name, rules: r.rules, mapped: r.mapped, minLevel: w.alertMinLevel, error: null } };
        cache.set(key, e);
      } catch (err) {
        // chyba se nekešuje – příští zobrazení zkusí znovu
        e = { at: now, counts: {}, source: { name: w.name, rules: 0, mapped: 0, minLevel: w.alertMinLevel, error: (err as Error).message } };
      }
    }
    sources.push(e.source);
    for (const [k, n] of Object.entries(e.counts)) rules[k] = (rules[k] ?? 0) + n;
    if (!e.source.error) oldest = oldest == null ? e.at : Math.min(oldest, e.at);
  }
  return { rules, sources, syncedAt: oldest == null ? null : new Date(oldest).toISOString() };
}
