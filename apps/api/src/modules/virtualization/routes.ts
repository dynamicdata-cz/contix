import { zValidator } from "@hono/zod-validator";
import { and, eq, isNull } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { requireModule, requirePerm } from "../../auth/middleware";
import { targetCompany } from "../../auth/scope";
import type { AppEnv } from "../../auth/service";
import type { Db } from "../../db/client";
import { agents } from "../../db/schema";
import { listVirtHosts, virtHostDto, virtSeries } from "./service";

/* Virtualizace a kapacita – /api/virtualization (v1.210, ADR-286). Vše v aktivní společnosti. */

export function virtualizationRoutes(db: Db) {
  const host = async (c: Context<AppEnv>) => {
    const companyId = targetCompany(c);
    const [a] = await db
      .select()
      .from(agents)
      .where(and(eq(agents.id, c.req.param("id") ?? ""), eq(agents.companyId, companyId), isNull(agents.retiredAt)));
    if (!a) throw new HTTPException(404, { message: "Hostitel nenalezen" });
    return a;
  };
  const Id = z.object({ id: z.string().uuid() });
  return new Hono<AppEnv>()
    .use(requireModule(db, "virtualization"))
    .get("/hosts", requirePerm("assets:read"), async (c) => c.json(await listVirtHosts(db, [targetCompany(c)])))
    .get("/hosts/:id", requirePerm("assets:read"), zValidator("param", Id), async (c) => c.json(await virtHostDto(db, await host(c))))
    .get("/hosts/:id/series", requirePerm("assets:read"), zValidator("param", Id), zValidator("query", z.object({ days: z.coerce.number().int().min(1).max(30).default(7) })), async (c) =>
      c.json(await virtSeries(db, (await host(c)).id, c.req.valid("query").days)),
    );
}
