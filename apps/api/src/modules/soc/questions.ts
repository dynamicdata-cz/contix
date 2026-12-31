import {
  SocQuestionAskInput,
  SocQuestionIocNoteInput,
  attackTactic,
  attackTechnique,
  cortexDataType,
  enrichGuard,
  externalBlock,
  questionAnalyzers,
  questionSummary,
  questionsForType,
  socQuestion,
  type SocIocType,
  type SocQuestionAnswerDto,
  type SocQuestionDef,
  type SocQuestionOptionDto,
  type SocQuestionSource,
  type SocQuestionsDto,
} from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { and, arrayContains, arrayOverlaps, eq, gte, ne, sql } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { currentUser, requireModule, requirePerm } from "../../auth/middleware";
import { assertScope, hasPermIn, targetCompany } from "../../auth/scope";
import { audit, type AppEnv } from "../../auth/service";
import type { Db } from "../../db/client";
import { alertSuggestions, assets, socHunts, socIocs, surfaceNames, threatIntel } from "../../db/schema";
import { loadIntegrations, startEnrichment, type EnrichDeps, type Stored } from "./enrich";
import { huntIoc } from "./iocs";
import { lookupThreatIntel } from "./threatIntel";
import type { FetchLike } from "../discovery/connectors/wazuh";

/* ============================================================
 * Otázky analytika (v1.242, ADR-314): otázka → lokální zdroje vždy, externí (Cortex) jen na výslovnou volbu,
 * jen povolené analyzátory a jen když to dovolí TLP/PAP a ochrana interních údajů (`enrichGuard`).
 * Nic se samo neblokuje ani neodesílá; odpověď se jen ukáže a na pokyn uloží do poznámky.
 * ============================================================ */

type Ctx = Context<AppEnv>;

const ready = (s: Stored, k: "cortex" | "misp") => s[k].enabled && !!s[k].url && !!s[k].apiKeyEnc;
const allowedAnalyzers = (s: Stored) => (ready(s, "cortex") ? s.cortex.analyzers.filter((a) => s.cortex.allowed.includes(a.id)) : []);

function optionFor(q: SocQuestionDef, s: Stored, type: SocIocType | null, guardOk: boolean, tiCount: number, hasAlert: boolean): SocQuestionOptionDto {
  const an = questionAnalyzers(q, type, allowedAnalyzers(s));
  const avail = (id: (typeof q.local)[number]) => (id === "ti" ? tiCount > 0 : id === "misp" ? ready(s, "misp") && s.misp.lookup : id === "attack" ? hasAlert : true);
  return {
    id: q.id,
    local: q.local.map((id) => ({ id, available: avail(id) })),
    localAnalyzers: an.local.map(({ id, name }) => ({ id, name })),
    external: an.external.map(({ id, name }) => ({ id, name })),
    externalBlock: an.external.length ? externalBlock(s.cortex.tlp, s.cortex.pap, guardOk) : null,
  };
}

export function questionRoutes(deps: EnrichDeps) {
  const { db, config } = deps;

  /** Společnost dotazu (alert / IOC / aktivní společnost) s oprávněním soc:read. */
  async function companyFor(c: Ctx, alertId?: string, iocId?: string): Promise<string> {
    if (iocId) {
      const [i] = await db.select({ companyId: socIocs.companyId }).from(socIocs).where(eq(socIocs.id, iocId));
      assertScope(c, i?.companyId, "IOC nenalezen");
      return i!.companyId;
    }
    if (alertId) {
      const [a] = await db.select({ companyId: alertSuggestions.companyId }).from(alertSuggestions).where(eq(alertSuggestions.id, alertId));
      assertScope(c, a?.companyId, "Alert nenalezen");
      return a!.companyId;
    }
    return targetCompany(c, undefined, "soc:read");
  }
  const tiCount = async () => (await db.select({ n: sql<number>`count(*)::int` }).from(threatIntel))[0]?.n ?? 0;

  /* ---------- lokální zdroje ---------- */

  async function tiSource(companyId: string, type: SocIocType, value: string): Promise<SocQuestionSource> {
    const r = await lookupThreatIntel(db, companyId, value);
    const item = r.items.find((x) => x.type === type) ?? r.items[0];
    if (!r.indicators && !item?.ownIoc) return { id: "ti", name: "ti", reach: "local", status: "unavailable", verdict: null, facts: {} };
    const hits = item?.hits ?? [];
    const own = item?.ownIoc ?? null;
    const last = hits.map((h) => h.firstSeen ?? h.fetchedAt).sort().at(-1) ?? null;
    return {
      id: "ti",
      name: "ti",
      reach: "local",
      status: "done",
      verdict: hits.some((h) => h.match === "exact") || own?.action === "block" ? "malicious" : hits.length || own ? "suspicious" : "safe",
      facts: { hits: hits.length, sources: [...new Set(hits.map((h) => h.source))].slice(0, 10), threats: [...new Set(hits.map((h) => h.threat).filter((x): x is string => !!x))].slice(0, 10), own: own?.action ?? null, last, indicators: r.indicators },
    };
  }

  async function huntSource(companyId: string, type: SocIocType, value: string, days: number): Promise<SocQuestionSource> {
    const h = await huntIoc(db, config, { companyId, type, value }, days, deps.fetchImpl as FetchLike | undefined);
    return { id: "hunt", name: "hunt", reach: "local", status: "done", verdict: null, facts: { days, total: h.total, agents: h.agents.length, contix: h.contixAlerts, top: h.agents.slice(0, 5).map((a) => `${a.name} (${a.count})`) }, error: h.error };
  }

  async function attackSource(alertId: string): Promise<SocQuestionSource> {
    const [a] = await db.select({ companyId: alertSuggestions.companyId, mitreIds: alertSuggestions.mitreIds, tactics: alertSuggestions.mitreTactics }).from(alertSuggestions).where(eq(alertSuggestions.id, alertId));
    const ids = a?.mitreIds ?? [];
    if (!a || !ids.length) return { id: "attack", name: "attack", reach: "local", status: "done", verdict: null, facts: { techniques: [], tactics: [], alerts: 0, hunts: 0 } };
    const since = new Date(Date.now() - 30 * 864e5);
    const [{ n } = { n: 0 }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(alertSuggestions)
      .where(and(eq(alertSuggestions.companyId, a.companyId), gte(alertSuggestions.lastSeen, since), arrayOverlaps(alertSuggestions.mitreIds, ids), ne(alertSuggestions.id, alertId)));
    const [{ h } = { h: 0 }] = await db
      .select({ h: sql<number>`count(*)::int` })
      .from(socHunts)
      .where(and(eq(socHunts.companyId, a.companyId), eq(socHunts.enabled, true), arrayOverlaps(socHunts.mitreIds, ids)));
    return {
      id: "attack",
      name: "attack",
      reach: "local",
      status: "done",
      verdict: null,
      facts: {
        techniques: ids.map((id) => `${id} ${attackTechnique(id)?.name ?? ""}`.trim()),
        tactics: a.tactics.map((t) => attackTactic(t)?.cs ?? t),
        alerts: n,
        hunts: h,
      },
    };
  }

  async function surfaceSource(companyId: string, ip: string): Promise<SocQuestionSource> {
    const names = await db.select({ name: surfaceNames.name }).from(surfaceNames).where(and(eq(surfaceNames.companyId, companyId), arrayContains(surfaceNames.dnsA, [ip]))).orderBy(sql`${surfaceNames.name} collate "C"`).limit(20);
    const as = await db.select({ name: assets.name, internetFacing: assets.internetFacing }).from(assets).where(and(eq(assets.companyId, companyId), arrayContains(assets.ipAddresses, [ip]), ne(assets.lifecycleStatus, "retired"))).limit(20);
    return { id: "surface", name: "surface", reach: "local", status: "done", verdict: null, facts: { names: names.map((x) => x.name), assets: as.map((x) => x.name), internetFacing: as.filter((x) => x.internetFacing).length } };
  }

  return new Hono<AppEnv>()
    .use("*", requireModule(db, "soc"))
    .get(
      "/questions",
      requirePerm("soc:read"),
      zValidator("query", z.object({ type: z.enum(["ip", "domain", "url", "hash", "email"]).optional(), value: z.string().trim().max(2000).optional(), alertId: z.string().uuid().optional() })),
      async (c) => {
        const q = c.req.valid("query");
        if (q.alertId) await companyFor(c, q.alertId);
        const s = await loadIntegrations(db);
        const type = (q.type ?? null) as SocIocType | null;
        const guardOk = !!type && !!q.value && !("reason" in enrichGuard(type, q.value, s.internalDomains));
        const n = await tiCount();
        const out: SocQuestionsDto = { questions: questionsForType(type, !!q.alertId).map((d) => optionFor(d, s, type, guardOk, n, !!q.alertId)), tlp: s.cortex.tlp, pap: s.cortex.pap };
        return c.json(out);
      },
    )
    .post("/questions/ask", requirePerm("soc:read"), zValidator("json", SocQuestionAskInput), async (c) => {
      const input = c.req.valid("json");
      const companyId = await companyFor(c, input.alertId, input.iocId);
      const def = socQuestion(input.question);
      const type = (input.type ?? null) as SocIocType | null;
      if (type && !def.types.includes(type)) throw new HTTPException(400, { message: "Otázka se k tomuto typu hodnoty nehodí." });
      const s = await loadIntegrations(db);
      const guard = type && input.value ? enrichGuard(type, input.value, s.internalDomains) : null;
      if (guard && "reason" in guard && guard.reason === "invalid") throw new HTTPException(400, { message: "Neplatná hodnota." });
      // normalizovaná hodnota (bez defangu); interní hodnota smí jen do lokálních zdrojů
      const value = guard && "value" in guard ? guard.value : (input.value ?? null);
      const guardOk = !!guard && "value" in guard;
      const sources: SocQuestionSource[] = [];

      for (const l of def.local) {
        if (l === "ti" && type && value) sources.push(await tiSource(companyId, type, value));
        else if (l === "hunt" && type && value) sources.push(await huntSource(companyId, type, value, def.days ?? 30));
        else if (l === "attack" && input.alertId) sources.push(await attackSource(input.alertId));
        else if (l === "surface" && value) sources.push(await surfaceSource(companyId, value));
        else if (l === "misp" && type && value) {
          if (!ready(s, "misp") || !s.misp.lookup) sources.push({ id: "misp", name: "MISP", reach: "local", status: "unavailable", verdict: null, facts: {} });
          else if (!guardOk) sources.push({ id: "misp", name: "MISP", reach: "local", status: "unavailable", verdict: null, facts: {}, error: "guard" });
          else if (!hasPermIn(c, "soc:write", companyId)) sources.push({ id: "misp", name: "MISP", reach: "local", status: "unavailable", verdict: null, facts: {}, error: "perm" });
          else {
            const e = await startEnrichment(deps, c, s, { companyId, provider: "misp", analyzer: "misp", dataType: "", type, value, alertId: input.alertId, iocId: input.iocId, question: def.id });
            const ev = ((e.report as { events?: unknown[] } | null)?.events ?? []).length;
            sources.push({ id: "misp", name: "MISP", reach: "local", status: e.status, verdict: e.status === "done" ? (ev ? (e.verdict === "malicious" ? "malicious" : "suspicious") : "safe") : null, facts: { events: ev }, enrichmentId: e.id, error: e.error });
          }
        }
      }

      // analyzátory Cortexu: lokální spolu s lokálními zdroji, externí jen na výslovnou volbu
      const an = questionAnalyzers(def, type, allowedAnalyzers(s));
      const block = an.external.length ? externalBlock(s.cortex.tlp, s.cortex.pap, guardOk) : null;
      const canRun = type && value && guardOk && hasPermIn(c, "soc:write", companyId);
      const run = [...an.local.map((a) => ({ a, reach: "local" as const })), ...(input.external && !block ? an.external.map((a) => ({ a, reach: "external" as const })) : [])];
      if (input.external && !hasPermIn(c, "soc:write", companyId) && an.external.length) throw new HTTPException(403, { message: "Nedostatečná oprávnění" });
      if (canRun)
        for (const { a, reach } of run) {
          const e = await startEnrichment(deps, c, s, { companyId, provider: "cortex", analyzer: a.name, analyzerId: a.id, dataType: cortexDataType(type!, a.dataTypes)!, type: type!, value: value!, alertId: input.alertId, iocId: input.iocId, question: def.id });
          sources.push({ id: "cortex", name: a.name, reach, status: e.status, verdict: e.status === "done" ? (e.verdict ?? "info") : null, facts: { taxonomies: e.taxonomies.slice(0, 6).map((t) => `${t.namespace}:${t.predicate}=${t.value}`) }, enrichmentId: e.id, error: e.error });
        }

      const out: SocQuestionAnswerDto = { question: def.id, type, value, sources, summary: questionSummary(def.id, sources), externalBlock: input.external ? block : null, at: new Date().toISOString() };
      await audit(db, {
        c,
        user: currentUser(c),
        action: "soc.question_asked",
        entityType: input.alertId ? "soc_alert" : input.iocId ? "soc_ioc" : undefined,
        entityId: input.alertId ?? input.iocId,
        details: { companyId, question: def.id, type, value, external: input.external, externalBlock: out.externalBlock, sources: sources.map((x) => `${x.id}:${x.name}:${x.status}`) },
      });
      return c.json(out);
    })
    .post("/questions/ioc-note", requirePerm("soc:write"), zValidator("json", SocQuestionIocNoteInput), async (c) => {
      const input = c.req.valid("json");
      const [i] = await db.select().from(socIocs).where(eq(socIocs.id, input.iocId));
      assertScope(c, i?.companyId, "IOC nenalezen");
      if (!hasPermIn(c, "soc:write", i!.companyId)) throw new HTTPException(403, { message: "Nedostatečná oprávnění" });
      const note = i!.note ? `${i!.note}\n${input.text}` : input.text;
      if (note.length > 1000) throw new HTTPException(400, { message: "Poznámka k IOC by byla delší než 1000 znaků – zkraťte ji v detailu IOC." });
      await db.update(socIocs).set({ note, updatedAt: new Date() }).where(eq(socIocs.id, i!.id));
      await audit(db, { c, user: currentUser(c), action: "soc.ioc_note_added", entityType: "soc_ioc", entityId: i!.id, details: { source: "question" } });
      return c.json({ note });
    });
}

