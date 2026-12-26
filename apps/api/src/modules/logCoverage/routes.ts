import { zValidator } from "@hono/zod-validator";
import { LoggingOverride } from "@contix/shared";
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
import { logCoverage, setAssetLogging, syncLogSources } from "./service";

/* Pokrytí logováním – /api/log-coverage (v1.217, ADR-293). Vše v aktivní společnosti. */

export function logCoverageRoutes(deps: { db: Db; config: Config; fetchImpl?: FetchLike }) {
  const { db, config } = deps;
  return new Hono<AppEnv>()
    .get("/", requirePerm("assets:read"), zValidator("query", z.object({ assetId: z.string().uuid().optional() })), async (c) =>
      c.json(await logCoverage(db, targetCompany(c), { assetId: c.req.valid("query").assetId })),
    )
    // ruční načtení souhrnů ze všech Wazuhů s indexerem (jinak jednou za hodinu se synchronizací alertů)
    .post("/refresh", requirePerm("assets:write"), async (c) => {
      const out: { connection: string; agents?: number; syslog?: number; error?: string }[] = [];
      for (const w of await listWazuh(db, config, { enabledOnly: true })) {
        try {
          const r = await syncLogSources(db, w, (deps.fetchImpl ?? fetch) as FetchLike);
          if (!("skipped" in r)) out.push({ connection: w.name, agents: r.agents, syslog: r.syslog });
        } catch (e) {
          out.push({ connection: w.name, error: (e as Error).message.slice(0, 300) });
        }
      }
      await audit(db, { c, user: currentUser(c), action: "log_coverage.refreshed", details: { connections: out } });
      return c.json({ connections: out });
    })
    .put("/assets/:id", requirePerm("assets:write"), zValidator("param", z.object({ id: z.string().uuid() })), zValidator("json", z.object({ logging: LoggingOverride.nullable() })), async (c) => {
      const id = c.req.valid("param").id;
      const logging = c.req.valid("json").logging;
      if (!(await setAssetLogging(db, targetCompany(c), id, logging))) throw new HTTPException(404, { message: "Aktivum nenalezeno" });
      await audit(db, { c, user: currentUser(c), action: "asset.logging_updated", entityType: "asset", entityId: id, details: { logging } });
      return c.json(await logCoverage(db, targetCompany(c), { assetId: id }));
    });
}
