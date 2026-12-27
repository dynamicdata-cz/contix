import { LOG_QUERY_BY_ID, logQueryBody, mergeLogQueryResponses, type LogQueryResultDto } from "@contix/shared";
import { and, eq, inArray } from "drizzle-orm";
import type { Config } from "../../config";
import type { Db } from "../../db/client";
import { assets, assetSources } from "../../db/schema";
import { listWazuh, wazuhIndexerReady } from "../connections/wazuh";
import { alertsSearch } from "../connections/wazuhAdapter";
import type { FetchLike } from "../discovery/connectors/wazuh";

/* ============================================================
 * Knihovna dotazů do Wazuhu (v1.219, ADR-294): jen pevné dotazy z `LOG_QUERIES`, jen čtení, vždy omezené na
 * agenty a IP odesílatelů syslogu aktiv aktivní společnosti (Wazuh bývá společný celé skupině).
 * ============================================================ */

export class LogQueryError extends Error {}

export async function runLogQuery(
  db: Db,
  config: Config,
  companyId: string,
  queryId: string,
  input: { days: number; assetId?: string },
  fetchImpl: FetchLike = fetch as FetchLike,
  now = new Date(),
): Promise<LogQueryResultDto> {
  const q = LOG_QUERY_BY_ID.get(queryId);
  if (!q) throw new LogQueryError("Neznámý dotaz");
  const conns = (await listWazuh(db, config, { enabledOnly: true })).filter((w) => wazuhIndexerReady(w));
  if (!conns.length) throw new LogQueryError("Není nastaven Wazuh Indexer (Administrace → Konektory).");
  // aktiva společnosti (nebo jedno aktivum): vazby na agenty Wazuhu a IP pro syslog
  const scoped = await db
    .select({ id: assets.id, ips: assets.ipAddresses })
    .from(assets)
    .where(and(eq(assets.companyId, companyId), input.assetId ? eq(assets.id, input.assetId) : undefined));
  if (input.assetId && !scoped.length) throw new LogQueryError("Aktivum nenalezeno");
  const ids = scoped.map((a) => a.id);
  const refs = ids.length
    ? await db.select({ conn: assetSources.connectionId, ref: assetSources.sourceRef }).from(assetSources).where(and(eq(assetSources.sourceType, "wazuh"), inArray(assetSources.assetId, ids)))
    : [];
  const ips = [...new Set(scoped.flatMap((a) => a.ips ?? []))].slice(0, 2000);
  const responses: unknown[] = [];
  const connections: LogQueryResultDto["connections"] = [];
  for (const w of conns) {
    // připojení jiné společnosti se nedotazuje; připojení celé skupiny jen na agenty a IP této společnosti
    if (w.companyId && w.companyId !== companyId) continue;
    const agentIds = [...new Set(refs.filter((r) => r.conn === w.id && r.ref !== "000").map((r) => r.ref))];
    const whole = !input.assetId && w.companyId === companyId;
    if (!whole && !agentIds.length && !ips.length) continue;
    try {
      const res = await alertsSearch(w, logQueryBody(q, { days: input.days, now, agentIds: whole ? null : agentIds, syslogIps: ips }), fetchImpl);
      responses.push(res);
      const t = res?.hits?.total;
      connections.push({ name: w.name, total: typeof t === "number" ? t : (t?.value ?? 0), error: null });
    } catch (e) {
      connections.push({ name: w.name, total: null, error: (e as Error).message.slice(0, 300) });
    }
  }
  if (!connections.length) throw new LogQueryError("Žádné připojení Wazuhu s agenty nebo zařízeními této společnosti.");
  const m = mergeLogQueryResponses(responses);
  return {
    query: { id: q.id, title: q.title.cs, purpose: q.purpose.cs, reqs: q.reqs },
    days: input.days,
    from: new Date(now.getTime() - input.days * 86_400_000).toISOString(),
    to: now.toISOString(),
    assetId: input.assetId ?? null,
    connections,
    ...m,
  };
}
