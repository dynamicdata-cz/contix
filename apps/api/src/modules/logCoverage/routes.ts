import { zValidator } from "@hono/zod-validator";
import { LOG_QUERIES, LoggingOverride, LogQueryRunInput } from "@contix/shared";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { currentUser, requirePerm } from "../../auth/middleware";
import { targetCompany } from "../../auth/scope";
import { audit, type AppEnv } from "../../auth/service";
import type { Config } from "../../config";
import type { Db } from "../../db/client";
import { listWazuh } from "../connections/wazuh";
import type { FetchLike } from "../discovery/connectors/wazuh";
import { LogQueryError, runLogQuery } from "./queries";
import { logCoverage, setAssetLogging, syncLogSources } from "./service";
import { runWithin } from "../../lib/background";

/* Pokrytí logováním – /api/log-coverage (v1.217, ADR-293). Vše v aktivní společnosti. */

export function logCoverageRoutes(deps: { db: Db; config: Config; fetchImpl?: FetchLike }) {
  const { db, config } = deps;
  return new Hono<AppEnv>()
    .get("/", requirePerm("assets:read"), zValidator("query", z.object({ assetId: z.string().uuid().optional() })), async (c) =>
      c.json(await logCoverage(db, targetCompany(c), { assetId: c.req.valid("query").assetId })),
    )
    // ruční načtení souhrnů ze všech Wazuhů s indexerem (jinak jednou za hodinu se synchronizací alertů)
    // po 8 s doběhne na pozadí (v1.220) – výsledek je pak vidět v přehledu (čas souhrnů)
    .post("/refresh", requirePerm("assets:write"), async (c) => {
      const user = currentUser(c);
      const r = await runWithin("log-sources-refresh", async () => {
        const out: { connection: string; agents?: number; syslog?: number; error?: string }[] = [];
        for (const w of await listWazuh(db, config, { enabledOnly: true })) {
          try {
            const r = await syncLogSources(db, w, (deps.fetchImpl ?? fetch) as FetchLike);
            if (!("skipped" in r)) out.push({ connection: w.name, agents: r.agents, syslog: r.syslog });
          } catch (e) {
            out.push({ connection: w.name, error: (e as Error).message.slice(0, 300) });
          }
        }
        await audit(db, { c, user, action: "log_coverage.refreshed", details: { connections: out } });
        return out;
      });
      return r.done ? c.json({ connections: r.value, running: false }) : c.json({ connections: [], running: true }, 202);
    })
    // knihovna dotazů do Wazuhu (v1.219, ADR-294) – jen pevné dotazy, jen čtení, každý běh v auditním logu
    .get("/queries", requirePerm("assets:read"), (c) => c.json(LOG_QUERIES))
    .post("/queries/:qid/run", requirePerm("assets:read"), zValidator("json", LogQueryRunInput), async (c) => {
      const input = c.req.valid("json");
      try {
        const r = await runLogQuery(db, config, targetCompany(c), c.req.param("qid"), input, (deps.fetchImpl ?? fetch) as FetchLike);
        await audit(db, { c, user: currentUser(c), action: "log_query.run", details: { query: r.query.id, days: r.days, assetId: r.assetId, total: r.total } });
        return c.json(r);
      } catch (e) {
        if (e instanceof LogQueryError) throw new HTTPException(e.message === "Neznámý dotaz" || e.message === "Aktivum nenalezeno" ? 404 : 400, { message: e.message });
        throw e;
      }
    })
    .put("/assets/:id", requirePerm("assets:write"), zValidator("param", z.object({ id: z.string().uuid() })), zValidator("json", z.object({ logging: LoggingOverride.nullable() })), async (c) => {
      const id = c.req.valid("param").id;
      const logging = c.req.valid("json").logging;
      if (!(await setAssetLogging(db, targetCompany(c), id, logging))) throw new HTTPException(404, { message: "Aktivum nenalezeno" });
      await audit(db, { c, user: currentUser(c), action: "asset.logging_updated", entityType: "asset", entityId: id, details: { logging } });
      return c.json(await logCoverage(db, targetCompany(c), { assetId: id }));
    });
}
