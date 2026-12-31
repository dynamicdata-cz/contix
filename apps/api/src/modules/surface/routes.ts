import {
  CompanyDomainInput,
  isForeignCname,
  matchSurfaceName,
  normalizeDomain,
  parseCrtSh,
  SurfaceIgnoreInput,
  SurfaceLinkInput,
  type CompanyDomainDto,
  type DnsAnswer,
  type SurfaceNameDto,
  type SurfaceRefreshResult,
} from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { and, asc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { promises as dnsp } from "node:dns";
import { currentUser, requirePerm } from "../../auth/middleware";
import { hasPermIn, inScope, scopeOf } from "../../auth/scope";
import { audit, type AppEnv } from "../../auth/service";
import type { Db } from "../../db/client";
import { assets, companyDomains, surfaceNames, tasks, users } from "../../db/schema";

/* ============================================================
 * Pasivní povrch útoku z Certificate Transparency (v1.241, ADR-313).
 * Jen dotaz na veřejný log certifikátů (crt.sh) a běžný DNS překlad – CONTIX nic neskenuje.
 * Testovat smí jen TscopiX, a jen jména, která člověk vybere jako cíle běhu.
 * ============================================================ */

export type SurfaceFetch = (input: string, init?: RequestInit) => Promise<Response>;
export type DnsResolver = (name: string) => Promise<DnsAnswer>;
export interface SurfaceDeps {
  fetch?: SurfaceFetch;
  resolve?: DnsResolver;
}

export const CRTSH_URL = "https://crt.sh/";
/** Jedna doména se kontroluje nejvýš jednou za tolik hodin (plánovač). */
const CHECK_EVERY_H = 20;
/** Nejvíc jmen, která se při jednom běhu přeloží v DNS. */
const DNS_PER_RUN = 400;

const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

/** Výchozí DNS překlad (A, AAAA, CNAME) přes resolver serveru CONTIX. */
export const defaultResolve: DnsResolver = async (name) => {
  const code = (e: unknown) => (e as { code?: string }).code ?? "";
  const nx = (e: unknown) => ["ENOTFOUND", "NXDOMAIN"].includes(code(e));
  const none = (e: unknown) => ["ENODATA", "ENOTFOUND", "NXDOMAIN"].includes(code(e));
  let cname: string | null = null;
  try {
    cname = (await withTimeout(dnsp.resolveCname(name), 4000))[0] ?? null;
  } catch (e) {
    if (!none(e) && (e as Error).message !== "timeout") return { status: "error", a: [], aaaa: [], cname: null };
  }
  const settle = async (f: () => Promise<string[]>) => {
    try {
      return { ok: true as const, v: await withTimeout(f(), 4000) };
    } catch (e) {
      return { ok: false as const, nx: nx(e), none: none(e) };
    }
  };
  const [a, aaaa] = await Promise.all([settle(() => dnsp.resolve4(name)), settle(() => dnsp.resolve6(name))]);
  const A = a.ok ? a.v : [];
  const AAAA = aaaa.ok ? aaaa.v : [];
  if (A.length || AAAA.length) return { status: "ok", a: A, aaaa: AAAA, cname };
  if (!a.ok && a.nx && !cname) return { status: "nxdomain", a: [], aaaa: [], cname: null };
  if ((!a.ok && !a.none) || (!aaaa.ok && !aaaa.none)) return { status: "error", a: [], aaaa: [], cname };
  return { status: cname ? "nxdomain" : "noaddress", a: [], aaaa: [], cname };
};

async function companyDomainList(db: Db, companyId: string): Promise<string[]> {
  return (await db.select({ d: companyDomains.domain }).from(companyDomains).where(eq(companyDomains.companyId, companyId))).map((r) => r.d);
}
export { companyDomainList };

/** Úkol správci aktiv k nespárovanému jménu: zařadit do evidence, nebo ignorovat se zdůvodněním. */
async function taskForName(db: Db, n: typeof surfaceNames.$inferSelect, assigneeUserId: string | null, now: Date): Promise<string> {
  const [t] = await db
    .insert(tasks)
    .values({
      companyId: n.companyId,
      title: `Povrch útoku: zařadit nebo ignorovat ${n.name}`.slice(0, 500),
      description: [
        `Jméno ${n.name} má veřejný certifikát (Certificate Transparency), ale v evidenci aktiv chybí.`,
        n.dnsStatus === "ok" ? `DNS: ${[...n.dnsA, n.dnsCname ? `CNAME ${n.dnsCname}` : ""].filter(Boolean).join(", ")}` : `DNS: ${n.dnsStatus ?? "nepřeloženo"}`,
        "Zařaďte ho jako aktivum (nebo ho spárujte s existujícím), nebo ho ignorujte se zdůvodněním. Testovat ho smí jen TscopiX, když ho oprávněná osoba vybere jako cíl běhu ve schváleném rozsahu.",
        `/discovery/surface?name=${n.id}`,
      ].join("\n\n"),
      sourceKind: "surface_name",
      sourceId: n.id,
      assigneeUserId,
      dueDate: new Date(now.getTime() + 30 * 86_400_000).toISOString().slice(0, 10),
      priority: "low",
      status: "open",
    })
    .returning({ id: tasks.id });
  await db.update(surfaceNames).set({ taskId: t!.id }).where(eq(surfaceNames.id, n.id));
  return t!.id;
}

async function closeNameTask(db: Db, taskId: string | null, done: boolean, note: string, now: Date) {
  if (!taskId) return;
  await db
    .update(tasks)
    .set({ status: done ? "done" : "cancelled", completedAt: now, completionNote: note.slice(0, 4000), updatedAt: now })
    .where(and(eq(tasks.id, taskId), inArray(tasks.status, ["open", "in_progress"])));
}

/** Běh nad doménami: crt.sh → jména → DNS → párování s aktivy → úkoly k nespárovaným. */
export async function processSurface(db: Db, deps: SurfaceDeps, opts: { companyIds?: string[]; force?: boolean; now?: Date } = {}): Promise<SurfaceRefreshResult> {
  const now = opts.now ?? new Date();
  const fetchImpl = deps.fetch ?? fetch;
  const resolve = deps.resolve ?? defaultResolve;
  const res: SurfaceRefreshResult = { domains: 0, names: 0, added: 0, matched: 0, tasks: 0, errors: [] };
  const due = new Date(now.getTime() - CHECK_EVERY_H * 3_600_000);
  const doms = await db
    .select()
    .from(companyDomains)
    .where(and(opts.companyIds ? inArray(companyDomains.companyId, opts.companyIds.length ? opts.companyIds : ["00000000-0000-0000-0000-000000000000"]) : undefined, opts.force ? undefined : or(isNull(companyDomains.lastCheckAt), lt(companyDomains.lastCheckAt, due))));
  let dnsBudget = DNS_PER_RUN;
  for (const d of doms) {
    res.domains++;
    let found: ReturnType<typeof parseCrtSh> = [];
    try {
      const r = await withTimeout(fetchImpl(`${CRTSH_URL}?q=${encodeURIComponent(`%.${d.domain}`)}&output=json`, { headers: { accept: "application/json", "user-agent": "CONTIX attack-surface (passive CT lookup)" } }), 90_000);
      if (!r.ok) throw new Error(`crt.sh HTTP ${r.status}`);
      const text = await r.text();
      found = parseCrtSh(text.trim() ? JSON.parse(text) : [], d.domain);
      await db.update(companyDomains).set({ lastCheckAt: now, lastError: null, updatedAt: now }).where(eq(companyDomains.id, d.id));
    } catch (e) {
      const msg = `${d.domain}: ${(e as Error).message}`.slice(0, 500);
      res.errors.push(msg);
      await db.update(companyDomains).set({ lastCheckAt: now, lastError: msg, updatedAt: now }).where(eq(companyDomains.id, d.id));
      continue;
    }
    // nové a aktualizované záznamy – nic se nemaže
    for (const n of found) {
      const [ins] = await db
        .insert(surfaceNames)
        .values({ companyId: d.companyId, domainId: d.id, name: n.name, wildcard: n.wildcard, firstSeen: n.firstSeen, lastSeen: n.lastSeen, issuer: n.issuer, validTo: n.validTo })
        .onConflictDoUpdate({ target: [surfaceNames.companyId, surfaceNames.name], set: { lastSeen: n.lastSeen, issuer: n.issuer, validTo: n.validTo, updatedAt: now } })
        .returning({ inserted: sql<boolean>`(xmax = 0)` });
      // xmax = 0 → řádek vznikl teď (INSERT), jinak šlo o aktualizaci existujícího jména
      if (ins?.inserted) res.added++;
    }
    const names = await db.select().from(surfaceNames).where(eq(surfaceNames.domainId, d.id)).orderBy(asc(surfaceNames.dnsCheckedAt));
    res.names += names.length;
    const assetRows = await db
      .select({ id: assets.id, name: assets.name, hostname: assets.hostname, fqdn: assets.fqdn, ipAddresses: assets.ipAddresses })
      .from(assets)
      .where(eq(assets.companyId, d.companyId));
    for (const n of names) {
      if (n.wildcard || n.status === "ignored") continue;
      let dns: DnsAnswer | null = null;
      if (dnsBudget > 0) {
        dnsBudget--;
        dns = await resolve(n.name).catch(() => ({ status: "error", a: [], aaaa: [], cname: null }) as DnsAnswer);
        await db.update(surfaceNames).set({ dnsStatus: dns.status, dnsA: dns.a, dnsCname: dns.cname, dnsCheckedAt: now, updatedAt: now }).where(eq(surfaceNames.id, n.id));
      } else if (n.dnsStatus) dns = { status: n.dnsStatus as DnsAnswer["status"], a: n.dnsA, aaaa: [], cname: n.dnsCname };
      if (n.status !== "new") continue;
      const m = matchSurfaceName(n.name, dns, assetRows);
      if (m) {
        await db.update(surfaceNames).set({ status: "matched", assetId: m.assetId, reason: m.by === "ip" ? "spárováno podle IP adresy" : null, updatedAt: now }).where(eq(surfaceNames.id, n.id));
        await closeNameTask(db, n.taskId, true, "Jméno spárováno s aktivem.", now);
        res.matched++;
      } else if (!n.taskId) {
        await taskForName(db, { ...n, dnsStatus: dns?.status ?? n.dnsStatus, dnsA: dns?.a ?? n.dnsA, dnsCname: dns?.cname ?? n.dnsCname }, d.verifiedById, now);
        res.tasks++;
      }
    }
  }
  return res;
}

export function surfaceRoutes(db: Db, deps: SurfaceDeps = {}) {
  const nameRow = async (c: Parameters<typeof scopeOf>[0], id: string, perm: "assets:read" | "assets:write") => {
    const [n] = await db.select().from(surfaceNames).where(eq(surfaceNames.id, id));
    if (!n || !scopeOf(c).ids.includes(n.companyId) || !hasPermIn(c, perm, n.companyId)) throw new HTTPException(404, { message: "Jméno nenalezeno" });
    return n;
  };
  const domainsFor = async (c: Parameters<typeof scopeOf>[0]): Promise<CompanyDomainDto[]> => {
    const rows = await db.select({ d: companyDomains, by: users.displayName }).from(companyDomains).leftJoin(users, eq(users.id, companyDomains.verifiedById)).where(inScope(c, companyDomains.companyId)).orderBy(sql`${companyDomains.domain} collate "C"`);
    const counts = rows.length
      ? await db
          .select({ domainId: surfaceNames.domainId, n: sql<number>`count(*)::int`, unmatched: sql<number>`count(*) filter (where ${surfaceNames.status} = 'new' and not ${surfaceNames.wildcard})::int` })
          .from(surfaceNames)
          .where(inArray(surfaceNames.domainId, rows.map((r) => r.d.id)))
          .groupBy(surfaceNames.domainId)
      : [];
    const cnt = new Map(counts.map((x) => [x.domainId, x]));
    return rows.map(({ d, by }) => ({ id: d.id, companyId: d.companyId, domain: d.domain, verifiedBy: by, verifiedAt: d.verifiedAt.toISOString(), lastCheckAt: d.lastCheckAt?.toISOString() ?? null, lastError: d.lastError, names: cnt.get(d.id)?.n ?? 0, unmatched: cnt.get(d.id)?.unmatched ?? 0 }));
  };

  return new Hono<AppEnv>()
    .get("/domains", requirePerm("assets:read"), async (c) => c.json(await domainsFor(c)))
    .post("/domains", requirePerm("assets:write"), zValidator("json", CompanyDomainInput), async (c) => {
      const i = c.req.valid("json");
      const companyId = i.companyId ?? scopeOf(c).active;
      if (!companyId || !scopeOf(c).ids.includes(companyId) || !hasPermIn(c, "assets:write", companyId)) throw new HTTPException(400, { message: "Vyberte společnost." });
      const domain = normalizeDomain(i.domain);
      if (!domain) throw new HTTPException(400, { message: "Neplatná doména." });
      const [row] = await db.insert(companyDomains).values({ companyId, domain, verifiedById: currentUser(c).id }).onConflictDoNothing().returning();
      if (!row) throw new HTTPException(409, { message: "Doména už je zadaná." });
      await audit(db, { c, user: currentUser(c), action: "surface.domain_added", entityType: "company_domain", entityId: row.id, details: { domain, confirmed: true } });
      return c.json((await domainsFor(c)).find((d) => d.id === row.id), 201);
    })
    .delete("/domains/:id", requirePerm("assets:write"), async (c) => {
      const [d] = await db.select().from(companyDomains).where(eq(companyDomains.id, c.req.param("id")));
      if (!d || !scopeOf(c).ids.includes(d.companyId) || !hasPermIn(c, "assets:write", d.companyId)) throw new HTTPException(404, { message: "Doména nenalezena" });
      // otevřené úkoly k jménům domény se zruší
      const open = await db.select({ taskId: surfaceNames.taskId }).from(surfaceNames).where(eq(surfaceNames.domainId, d.id));
      const now = new Date();
      for (const o of open) await closeNameTask(db, o.taskId, false, `Doména ${d.domain} se přestala sledovat.`, now);
      await db.delete(companyDomains).where(eq(companyDomains.id, d.id));
      await audit(db, { c, user: currentUser(c), action: "surface.domain_removed", entityType: "company_domain", entityId: d.id, details: { domain: d.domain } });
      return c.body(null, 204);
    })
    .get("/names", requirePerm("assets:read"), async (c) => {
      const rows = await db
        .select({ n: surfaceNames, domain: companyDomains.domain, assetName: assets.name })
        .from(surfaceNames)
        .innerJoin(companyDomains, eq(companyDomains.id, surfaceNames.domainId))
        .leftJoin(assets, eq(assets.id, surfaceNames.assetId))
        .where(inScope(c, surfaceNames.companyId))
        .orderBy(sql`${surfaceNames.name} collate "C"`) // stejné pořadí na každé databázi (jména jsou ASCII, „*.“ první)
        .limit(5000);
      const own = new Map<string, string[]>();
      for (const r of rows) if (!own.has(r.n.companyId)) own.set(r.n.companyId, await companyDomainList(db, r.n.companyId));
      const out: SurfaceNameDto[] = rows.map(({ n, domain, assetName }) => ({
        id: n.id,
        companyId: n.companyId,
        domain,
        name: n.name,
        wildcard: n.wildcard,
        firstSeen: n.firstSeen,
        lastSeen: n.lastSeen,
        issuer: n.issuer,
        validTo: n.validTo,
        status: n.status as SurfaceNameDto["status"],
        reason: n.reason,
        assetId: n.assetId,
        assetName,
        dnsStatus: (n.dnsStatus as SurfaceNameDto["dnsStatus"]) ?? null,
        dnsA: n.dnsA,
        dnsCname: n.dnsCname,
        foreign: isForeignCname(n.dnsCname, own.get(n.companyId) ?? []),
        dnsCheckedAt: n.dnsCheckedAt?.toISOString() ?? null,
        taskId: n.taskId,
      }));
      return c.json(out);
    })
    .post("/refresh", requirePerm("assets:write"), async (c) => {
      const ids = scopeOf(c).ids.filter((id) => hasPermIn(c, "assets:write", id));
      const r = await processSurface(db, deps, { companyIds: ids, force: true });
      await audit(db, { c, user: currentUser(c), action: "surface.refreshed", entityType: "company_domain", details: { ...r, errors: r.errors.slice(0, 10) } });
      return c.json(r);
    })
    .post("/names/:id/ignore", requirePerm("assets:write"), zValidator("json", SurfaceIgnoreInput), async (c) => {
      const n = await nameRow(c, c.req.param("id"), "assets:write");
      const { reason } = c.req.valid("json");
      const now = new Date();
      await db.update(surfaceNames).set({ status: "ignored", reason, assetId: null, decidedById: currentUser(c).id, updatedAt: now }).where(eq(surfaceNames.id, n.id));
      await closeNameTask(db, n.taskId, false, `Ignorováno: ${reason}`, now);
      await audit(db, { c, user: currentUser(c), action: "surface.name_ignored", entityType: "surface_name", entityId: n.id, details: { name: n.name, reason } });
      return c.json({ ok: true });
    })
    .post("/names/:id/link", requirePerm("assets:write"), zValidator("json", SurfaceLinkInput), async (c) => {
      const n = await nameRow(c, c.req.param("id"), "assets:write");
      if (n.wildcard) throw new HTTPException(400, { message: "Zástupné jméno nelze spárovat s aktivem." });
      const { assetId } = c.req.valid("json");
      const [a] = await db.select({ id: assets.id }).from(assets).where(and(eq(assets.id, assetId), eq(assets.companyId, n.companyId)));
      if (!a) throw new HTTPException(400, { message: "Aktivum nepatří do společnosti." });
      const now = new Date();
      await db.update(surfaceNames).set({ status: "matched", assetId, reason: null, decidedById: currentUser(c).id, updatedAt: now }).where(eq(surfaceNames.id, n.id));
      await closeNameTask(db, n.taskId, true, "Jméno spárováno s aktivem.", now);
      await audit(db, { c, user: currentUser(c), action: "surface.name_linked", entityType: "surface_name", entityId: n.id, details: { name: n.name, assetId } });
      return c.json({ ok: true });
    })
    .post("/names/:id/asset", requirePerm("assets:write"), async (c) => {
      const n = await nameRow(c, c.req.param("id"), "assets:write");
      if (n.wildcard) throw new HTTPException(400, { message: "Zástupné jméno nelze zařadit jako aktivum." });
      const now = new Date();
      const [a] = await db
        .insert(assets)
        .values({ companyId: n.companyId, name: n.name, assetType: "application", fqdn: n.name, ipAddresses: n.dnsA, internetFacing: true, description: `Zařazeno z povrchu útoku (Certificate Transparency, ${now.toISOString().slice(0, 10)}).` })
        .returning({ id: assets.id });
      await db.update(surfaceNames).set({ status: "matched", assetId: a!.id, reason: null, decidedById: currentUser(c).id, updatedAt: now }).where(eq(surfaceNames.id, n.id));
      await closeNameTask(db, n.taskId, true, "Jméno zařazeno jako aktivum.", now);
      await audit(db, { c, user: currentUser(c), action: "surface.name_asset_created", entityType: "surface_name", entityId: n.id, details: { name: n.name, assetId: a!.id } });
      return c.json({ assetId: a!.id }, 201);
    });
}
