import { ROOT_COMPANY_ID, Action1ConnectionInput, AgentStatusInput, CollectorConnectionInput, CollectorInstallerInput, ConcentratorConnectionInput, ProbeConnectionInput, JiraConnectionInput, NetboxConnectionInput, WazuhConnectionInput, type ConnectorTestResult } from "@contix/shared";
import { listNetbox, netboxDtos, saveNetbox, testNetbox } from "./netbox";
import { action1Dtos, listAction1, saveAction1, testAction1 } from "./action1";
import { jiraDtos, listJira, saveJira, testJira } from "./jira";
import { zValidator } from "@hono/zod-validator";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { currentUser, requirePerm } from "../../auth/middleware";
import { getCompanies } from "../../auth/scope";
import { audit, type AppEnv } from "../../auth/service";
import type { Config } from "../../config";
import type { Db } from "../../db/client";
import { connections, securityZones } from "../../db/schema";
import { testWazuh } from "../discovery/connectors/wazuh";
import { testIndexer } from "../vulnerabilities/sources";
import { detachWazuhAgents, getWazuh, saveWazuh, setWazuhState, wazuhDtos, wazuhUrlChanged } from "./wazuh";
import { effectiveWazuhMajor, wazuhIndexPattern, WAZUH5_INDEXES } from "@contix/shared";
import { buildCollectorInstaller, collectorDtos, collectorToken, rotateCollectorToken, saveCollector } from "../collector/service";
import { buildProbeInstaller, probeDtos, probeToken, rotateProbeToken, saveProbe } from "../sectests/service";
import { scheduleAgentProcessing } from "../agents/process";
import { agentDtos, concentratorDtos, renewConcentratorCode, saveConcentrator, setAgentStatus } from "../agents/service";
import { and } from "drizzle-orm";

/* ============================================================
 * Administrace → Konektory (v1.49, ADR-146): víc instancí Wazuhu, každá s rozsahem a schopnostmi.
 * Tajemství se do UI nevrací; prázdné heslo při úpravě = ponechat uložené.
 * ============================================================ */

const TestInput = WazuhConnectionInput.partial({ name: true }).extend({ id: z.string().uuid().optional() });

export function connectionAdminRoutes(deps: { db: Db; config: Config }) {
  const { db, config } = deps;

  /** Společnost připojení a mapování skupin musí existovat. */
  async function checkScope(i: { companyId?: string | null; groupMap?: { group: string; companyId: string }[] }) {
    const ids = new Set((await getCompanies(db)).map((c) => c.id));
    if (i.companyId && !ids.has(i.companyId)) throw new HTTPException(400, { message: "Neznámá společnost připojení." });
    for (const m of i.groupMap ?? []) if (!ids.has(m.companyId)) throw new HTTPException(400, { message: "Mapování skupin odkazuje na neznámou společnost." });
  }
  /** Bezpečnostní zóna koncentrátoru musí patřit jeho společnosti (bez společnosti = kořenová), v1.204. */
  async function checkConcentratorZone(i: { companyId?: string | null; securityZoneId?: string | null }) {
    if (!i.securityZoneId) return;
    const [zr] = await db.select({ companyId: securityZones.companyId }).from(securityZones).where(eq(securityZones.id, i.securityZoneId));
    if (!zr || zr.companyId !== (i.companyId ?? ROOT_COMPANY_ID)) throw new HTTPException(400, { message: "Bezpečnostní zóna nepatří společnosti koncentrátoru." });
  }
  const details = (i: z.infer<typeof WazuhConnectionInput>) => ({
    name: i.name,
    url: i.url,
    user: i.user,
    enabled: i.enabled,
    companyId: i.companyId,
    groups: i.groupMap.length,
    passwordChanged: !!i.password,
    indexerUrl: i.indexerUrl,
    indexerPasswordChanged: !!i.indexerPassword,
    alertsEnabled: i.alertsEnabled,
  });

  return new Hono<AppEnv>()
    .get("/", requirePerm("admin:settings"), async (c) => c.json({ wazuh: await wazuhDtos(db, config), collectors: await collectorDtos(db), concentrators: await concentratorDtos(db), probes: await probeDtos(db), netbox: await netboxDtos(db, config), jira: await jiraDtos(db, config), action1: await action1Dtos(db, config) }))

    /* ---- NetBox a JIRA (v1.53, ADR-150) ---- */
    .post("/netbox", requirePerm("admin:settings"), zValidator("json", NetboxConnectionInput), async (c) => {
      const i = c.req.valid("json");
      if (!i.token) throw new HTTPException(400, { message: "Zadejte API token NetBoxu" });
      await checkScope(i);
      const id = await saveNetbox(db, config, null, i);
      await audit(db, { c, user: currentUser(c), action: "connection.created", entityType: "connection", entityId: id, details: { kind: "netbox", name: i.name, url: i.url } });
      return c.json({ id, netbox: await netboxDtos(db, config) }, 201);
    })
    .put("/netbox/:id", requirePerm("admin:settings"), zValidator("json", NetboxConnectionInput), async (c) => {
      const id = c.req.param("id");
      if (!(await listNetbox(db, config)).some((x) => x.id === id)) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      const i = c.req.valid("json");
      await checkScope(i);
      await saveNetbox(db, config, id, i);
      await audit(db, { c, user: currentUser(c), action: "connection.updated", entityType: "connection", entityId: id, details: { kind: "netbox", name: i.name, url: i.url, tokenChanged: !!i.token } });
      return c.json({ netbox: await netboxDtos(db, config) });
    })
    .post("/netbox/test", requirePerm("admin:settings"), zValidator("json", NetboxConnectionInput.extend({ id: z.string().uuid().optional() })), async (c) => {
      const i = c.req.valid("json");
      const token = i.token || (i.id ? (await listNetbox(db, config)).find((x) => x.id === i.id)?.token : null);
      if (!token) throw new HTTPException(400, { message: "Zadejte API token NetBoxu" });
      let result: ConnectorTestResult;
      try {
        const r = await testNetbox({ url: i.url.replace(/\/+$/, ""), token, verifyTls: i.verifyTls ?? true });
        result = { ok: true, message: `Připojeno k NetBoxu${r.version ? ` ${r.version}` : ""}: ${r.devices} zařízení${r.vms !== null ? `, ${r.vms} virtuálních strojů` : ""}.`, details: r };
      } catch (e) {
        result = { ok: false, message: (e as Error).message };
      }
      return c.json(result);
    })
    .post("/jira", requirePerm("admin:settings"), zValidator("json", JiraConnectionInput), async (c) => {
      const i = c.req.valid("json");
      if (!i.token) throw new HTTPException(400, { message: "Zadejte API token JIRA" });
      await checkScope(i);
      const id = await saveJira(db, config, null, i);
      await audit(db, { c, user: currentUser(c), action: "connection.created", entityType: "connection", entityId: id, details: { kind: "jira", name: i.name, url: i.url, project: i.projectKey } });
      return c.json({ id, jira: await jiraDtos(db, config) }, 201);
    })
    .put("/jira/:id", requirePerm("admin:settings"), zValidator("json", JiraConnectionInput), async (c) => {
      const id = c.req.param("id");
      if (!(await listJira(db, config)).some((x) => x.id === id)) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      const i = c.req.valid("json");
      await checkScope(i);
      await saveJira(db, config, id, i);
      await audit(db, { c, user: currentUser(c), action: "connection.updated", entityType: "connection", entityId: id, details: { kind: "jira", name: i.name, url: i.url, project: i.projectKey, tokenChanged: !!i.token } });
      return c.json({ jira: await jiraDtos(db, config) });
    })
    .post("/jira/test", requirePerm("admin:settings"), zValidator("json", JiraConnectionInput.extend({ id: z.string().uuid().optional() })), async (c) => {
      const i = c.req.valid("json");
      const token = i.token || (i.id ? (await listJira(db, config)).find((x) => x.id === i.id)?.token : null);
      if (!token) throw new HTTPException(400, { message: "Zadejte API token JIRA" });
      let result: ConnectorTestResult;
      try {
        const r = await testJira({ ...i, token });
        result = { ok: true, message: `Připojeno k JIRA jako ${r.user ?? "?"}, projekt ${r.project}.`, details: r };
      } catch (e) {
        result = { ok: false, message: (e as Error).message };
      }
      return c.json(result);
    })
    /* ---- Action1 (v1.155, ADR-245) ---- */
    .post("/action1", requirePerm("admin:settings"), zValidator("json", Action1ConnectionInput), async (c) => {
      const i = c.req.valid("json");
      if (!i.clientSecret) throw new HTTPException(400, { message: "Zadejte Client Secret API credentials Action1" });
      await checkScope(i);
      const id = await saveAction1(db, config, null, i);
      await audit(db, { c, user: currentUser(c), action: "connection.created", entityType: "connection", entityId: id, details: { kind: "action1", name: i.name, url: i.url, clientId: i.clientId } });
      return c.json({ id, action1: await action1Dtos(db, config) }, 201);
    })
    .put("/action1/:id", requirePerm("admin:settings"), zValidator("json", Action1ConnectionInput), async (c) => {
      const id = c.req.param("id");
      if (!(await listAction1(db, config)).some((x) => x.id === id)) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      const i = c.req.valid("json");
      await checkScope(i);
      await saveAction1(db, config, id, i);
      await audit(db, { c, user: currentUser(c), action: "connection.updated", entityType: "connection", entityId: id, details: { kind: "action1", name: i.name, url: i.url, clientId: i.clientId, secretChanged: !!i.clientSecret } });
      return c.json({ action1: await action1Dtos(db, config) });
    })
    .post("/action1/test", requirePerm("admin:settings"), zValidator("json", Action1ConnectionInput.extend({ id: z.string().uuid().optional() })), async (c) => {
      const i = c.req.valid("json");
      const clientSecret = i.clientSecret || (i.id ? (await listAction1(db, config)).find((x) => x.id === i.id)?.clientSecret : null);
      if (!clientSecret) throw new HTTPException(400, { message: "Zadejte Client Secret API credentials Action1" });
      let result: ConnectorTestResult;
      try {
        const r = await testAction1({ url: i.url.replace(/\/+$/, ""), clientId: i.clientId, clientSecret });
        const orgs = r.organizations.map((o) => o.name).slice(0, 10).join(", ");
        result = { ok: true, message: `Připojeno k Action1: ${r.organizations.length} ${r.organizations.length === 1 ? "organizace" : "organizací"}${orgs ? ` (${orgs})` : ""}, ${r.endpoints} spravovaných zařízení.`, details: r };
      } catch (e) {
        result = { ok: false, message: (e as Error).message };
      }
      return c.json(result);
    })
    /** Smazání připojení NetBox / JIRA / Action1 (vazby aktiv a issue zaniknou, aktiva a úkoly zůstanou). */
    .delete("/:kind{netbox|jira|action1}/:id", requirePerm("admin:settings"), async (c) => {
      const [row] = await db.select().from(connections).where(and(eq(connections.id, c.req.param("id")), eq(connections.kind, c.req.param("kind"))));
      if (!row) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      await db.delete(connections).where(eq(connections.id, row.id));
      await audit(db, { c, user: currentUser(c), action: "connection.deleted", entityType: "connection", entityId: row.id, details: { kind: row.kind, name: row.name } });
      return c.json({ ok: true });
    })

    /* ---- sběrač ze serverů (v1.51, ADR-148): token se ukáže jen jednou ---- */
    .post("/collector", requirePerm("admin:settings"), zValidator("json", CollectorConnectionInput), async (c) => {
      const input = c.req.valid("json");
      await checkScope(input);
      const r = await saveCollector(db, config, null, input);
      await audit(db, { c, user: currentUser(c), action: "connection.created", entityType: "connection", entityId: r.id, details: { kind: "collector", name: input.name, companyId: input.companyId } });
      return c.json({ id: r.id, token: r.token, collectors: await collectorDtos(db) }, 201);
    })
    .put("/collector/:id", requirePerm("admin:settings"), zValidator("json", CollectorConnectionInput), async (c) => {
      const id = c.req.param("id");
      if (!(await collectorDtos(db)).some((x) => x.id === id)) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      const input = c.req.valid("json");
      await checkScope(input);
      await saveCollector(db, config, id, input);
      await audit(db, { c, user: currentUser(c), action: "connection.updated", entityType: "connection", entityId: id, details: { kind: "collector", name: input.name, enabled: input.enabled, companyId: input.companyId } });
      return c.json({ collectors: await collectorDtos(db) });
    })
    .post("/collector/:id/token", requirePerm("admin:settings"), async (c) => {
      const id = c.req.param("id");
      if (!(await collectorDtos(db)).some((x) => x.id === id)) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      const token = await rotateCollectorToken(db, config, id);
      await audit(db, { c, user: currentUser(c), action: "connection.token_rotated", entityType: "connection", entityId: id });
      return c.json({ token, collectors: await collectorDtos(db) });
    })
    .delete("/collector/:id", requirePerm("admin:settings"), async (c) => {
      const id = c.req.param("id");
      const [row] = await db.select().from(connections).where(and(eq(connections.id, id), eq(connections.kind, "collector")));
      if (!row) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      await db.delete(connections).where(eq(connections.id, id));
      await audit(db, { c, user: currentUser(c), action: "connection.deleted", entityType: "connection", entityId: id, details: { kind: "collector", name: row.name } });
      return c.json({ collectors: await collectorDtos(db) });
    })
    /** Instalátor (v1.54, ADR-151): jeden skript se sběračem, adresou, tokenem, CA a cronem; nastavení se zapamatuje. */
    .post("/collector/:id/installer", requirePerm("admin:settings"), zValidator("json", CollectorInstallerInput), async (c) => {
      const [row] = await db.select().from(connections).where(and(eq(connections.id, c.req.param("id")), eq(connections.kind, "collector")));
      if (!row) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      const token = collectorToken(row, config);
      if (!token) throw new HTTPException(409, { message: "Token tohoto připojení není uložen (vznikl před verzí 1.54) – vygenerujte nový token a stáhněte instalátor znovu." });
      const i = c.req.valid("json");
      const url = (i.url ?? config.APP_URL).replace(/\/+$/, "");
      await db.update(connections).set({ config: { ...(row.config as Record<string, unknown>), hostsIp: i.hostsIp, caPem: i.caPem }, updatedAt: new Date() }).where(eq(connections.id, row.id));
      const script = await Bun.file(new URL("../collector/contix-collect.py", import.meta.url)).text();
      const body = buildCollectorInstaller({ name: row.name, url, token, script, hostsIp: i.hostsIp ?? "", caPem: i.caPem ?? "", everyHours: i.everyHours ?? 6 });
      await audit(db, { c, user: currentUser(c), action: "connection.installer_downloaded", entityType: "connection", entityId: row.id, details: { name: row.name, url, hostsIp: i.hostsIp || null, ca: !!i.caPem } });
      return c.body(body, 200, { "content-type": "text/x-shellscript; charset=utf-8", "content-disposition": 'attachment; filename="install-contix-collect.sh"', "cache-control": "no-store" });
    })
    /* ---- sonda bezpečnostních testů (v1.56, ADR-153) ---- */
    /* ---- Koncentrátory a agenti (ADR-177): registrační kód se ukáže jen jednou, v DB jen otisk ---- */
    .post("/concentrator", requirePerm("admin:settings"), zValidator("json", ConcentratorConnectionInput), async (c) => {
      const input = c.req.valid("json");
      await checkScope(input);
      await checkConcentratorZone(input);
      const r = await saveConcentrator(db, null, input);
      await audit(db, { c, user: currentUser(c), action: "connection.created", entityType: "connection", entityId: r.id, details: { kind: "concentrator", name: input.name, zone: input.zone, companyId: input.companyId, autoApprove: input.autoApprove, securityZoneId: input.securityZoneId ?? null } });
      return c.json({ id: r.id, code: r.code, codeExpiresAt: r.codeExpiresAt, concentrators: await concentratorDtos(db) }, 201);
    })
    .put("/concentrator/:id", requirePerm("admin:settings"), zValidator("json", ConcentratorConnectionInput), async (c) => {
      const id = c.req.param("id");
      if (!(await concentratorDtos(db)).some((x) => x.id === id)) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      const input = c.req.valid("json");
      await checkScope(input);
      await checkConcentratorZone(input);
      await saveConcentrator(db, id, input);
      await audit(db, { c, user: currentUser(c), action: "connection.updated", entityType: "connection", entityId: id, details: { kind: "concentrator", name: input.name, zone: input.zone, enabled: input.enabled, companyId: input.companyId, autoApprove: input.autoApprove, securityZoneId: input.securityZoneId } });
      return c.json({ concentrators: await concentratorDtos(db) });
    })
    /** Bezpečnostní zóny pro výběr u koncentrátoru – zóny dané společnosti (prázdné = kořenová), v1.204. */
    .get("/concentrator/zones", requirePerm("admin:settings"), async (c) => {
      const company = c.req.query("company") || ROOT_COMPANY_ID;
      const rows = await db.select().from(securityZones).where(eq(securityZones.companyId, company)).orderBy(securityZones.trust, securityZones.sortOrder, securityZones.name);
      return c.json(rows.map((z) => ({ id: z.id, name: z.name, kind: z.kind, trust: z.trust, color: z.color })));
    })
    .post("/concentrator/:id/code", requirePerm("admin:settings"), async (c) => {
      const id = c.req.param("id");
      if (!(await concentratorDtos(db)).some((x) => x.id === id)) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      const r = await renewConcentratorCode(db, id);
      await audit(db, { c, user: currentUser(c), action: "connection.token_rotated", entityType: "connection", entityId: id, details: { kind: "concentrator" } });
      return c.json({ ...r, concentrators: await concentratorDtos(db) });
    })
    .delete("/concentrator/:id", requirePerm("admin:settings"), async (c) => {
      const id = c.req.param("id");
      const [row] = await db.select().from(connections).where(and(eq(connections.id, id), eq(connections.kind, "concentrator")));
      if (!row) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      await db.delete(connections).where(eq(connections.id, id));
      await audit(db, { c, user: currentUser(c), action: "connection.deleted", entityType: "connection", entityId: id, details: { kind: "concentrator", name: row.name } });
      return c.json({ concentrators: await concentratorDtos(db) });
    })
    .get("/agents", requirePerm("admin:settings"), async (c) => c.json({ agents: await agentDtos(db) }))
    .post("/agents/:id/status", requirePerm("admin:settings"), zValidator("json", AgentStatusInput), async (c) => {
      const { status } = c.req.valid("json");
      const row = await setAgentStatus(db, c.req.param("id"), status, currentUser(c).id);
      if (!row) throw new HTTPException(404, { message: "Agent nenalezen" });
      await audit(db, { c, user: currentUser(c), action: status === "approved" ? "agent.approved" : "agent.blocked", entityType: "agent", entityId: row.id, details: { hostname: row.hostname, keyFingerprint: row.keyFingerprint } });
      // schválení uvolní karanténu – zprávy se hned promítnou do inventáře serveru (odpověď už ukáže spárování)
      if (status === "approved") await scheduleAgentProcessing(db, [row.id]);
      return c.json({ agents: await agentDtos(db), concentrators: await concentratorDtos(db) });
    })

    .post("/probe", requirePerm("admin:settings"), zValidator("json", ProbeConnectionInput), async (c) => {
      const input = c.req.valid("json");
      await checkScope(input);
      const r = await saveProbe(db, config, null, input);
      await audit(db, { c, user: currentUser(c), action: "connection.created", entityType: "connection", entityId: r.id, details: { kind: "probe", name: input.name, companyId: input.companyId } });
      return c.json({ id: r.id, token: r.token, probes: await probeDtos(db) }, 201);
    })
    .put("/probe/:id", requirePerm("admin:settings"), zValidator("json", ProbeConnectionInput), async (c) => {
      const id = c.req.param("id");
      if (!(await probeDtos(db)).some((x) => x.id === id)) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      const input = c.req.valid("json");
      await checkScope(input);
      await saveProbe(db, config, id, input);
      await audit(db, { c, user: currentUser(c), action: "connection.updated", entityType: "connection", entityId: id, details: { kind: "probe", name: input.name, enabled: input.enabled, companyId: input.companyId } });
      return c.json({ probes: await probeDtos(db) });
    })
    .post("/probe/:id/token", requirePerm("admin:settings"), async (c) => {
      const id = c.req.param("id");
      if (!(await probeDtos(db)).some((x) => x.id === id)) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      const token = await rotateProbeToken(db, config, id);
      await audit(db, { c, user: currentUser(c), action: "connection.token_rotated", entityType: "connection", entityId: id });
      return c.json({ token, probes: await probeDtos(db) });
    })
    .post("/probe/:id/installer", requirePerm("admin:settings"), zValidator("json", CollectorInstallerInput), async (c) => {
      const [row] = await db.select().from(connections).where(and(eq(connections.id, c.req.param("id")), eq(connections.kind, "probe")));
      if (!row) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      const token = probeToken(row, config);
      if (!token) throw new HTTPException(409, { message: "Token sondy není uložen – vygenerujte nový token." });
      const i = c.req.valid("json");
      const url = (i.url ?? config.APP_URL).replace(/\/+$/, "");
      const script = await Bun.file(new URL("../sectests/contix-probe.py", import.meta.url)).text();
      const body = buildProbeInstaller({ name: row.name, url, token, script, caPem: i.caPem ?? "" });
      await audit(db, { c, user: currentUser(c), action: "connection.installer_downloaded", entityType: "connection", entityId: row.id, details: { kind: "probe", name: row.name, url } });
      return c.body(body, 200, { "content-type": "text/x-shellscript; charset=utf-8", "content-disposition": 'attachment; filename="install-contix-probe.sh"', "cache-control": "no-store" });
    })
    .delete("/probe/:id", requirePerm("admin:settings"), async (c) => {
      const [row] = await db.select().from(connections).where(and(eq(connections.id, c.req.param("id")), eq(connections.kind, "probe")));
      if (!row) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      await db.delete(connections).where(eq(connections.id, row.id));
      await audit(db, { c, user: currentUser(c), action: "connection.deleted", entityType: "connection", entityId: row.id, details: { kind: "probe", name: row.name } });
      return c.json({ probes: await probeDtos(db) });
    })
    /** Skript sběrače ke stažení (Python 3, jen čte). */
    .get("/collector/script", requirePerm("admin:settings"), async (c) => {
      const body = await Bun.file(new URL("../collector/contix-collect.py", import.meta.url)).text();
      return c.body(body, 200, { "content-type": "text/x-python; charset=utf-8", "content-disposition": 'attachment; filename="contix-collect.py"' });
    })

    /** Dekodéry a pravidla Wazuhu pro syslog síťových zařízení (v1.209, ADR-285) – instalační skript s oběma soubory. */
    .get("/wazuh/rules/tplink-omada.sh", requirePerm("admin:settings"), async (c) => {
      const dir = "./wazuh-rules/";
      const [dec, rules] = await Promise.all([
        Bun.file(new URL(`${dir}tplink_omada_decoders.xml`, import.meta.url)).text(),
        Bun.file(new URL(`${dir}tplink_omada_rules.xml`, import.meta.url)).text(),
      ]);
      return c.body(buildWazuhRulesInstaller(dec, rules), 200, { "content-type": "text/x-shellscript; charset=utf-8", "content-disposition": 'attachment; filename="install-wazuh-tplink-omada.sh"', "cache-control": "no-store" });
    })

    .post("/wazuh", requirePerm("admin:settings"), zValidator("json", WazuhConnectionInput), async (c) => {
      const input = c.req.valid("json");
      if (!input.password) throw new HTTPException(400, { message: "Zadejte heslo k Wazuh API" });
      await checkScope(input);
      const id = await saveWazuh(db, config, null, input);
      await audit(db, { c, user: currentUser(c), action: "connection.created", entityType: "connection", entityId: id, details: details(input) });
      return c.json({ id, wazuh: await wazuhDtos(db, config) }, 201);
    })

    .put("/wazuh/:id", requirePerm("admin:settings"), zValidator("json", WazuhConnectionInput), async (c) => {
      const id = c.req.param("id");
      const before = await getWazuh(db, config, id);
      if (!before) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      const input = c.req.valid("json");
      await checkScope(input);
      await saveWazuh(db, config, id, input);
      // jiná adresa manažera → vazby agentů se zahodily (v1.203.1)
      const urlChanged = wazuhUrlChanged(before.url, input.url);
      await audit(db, { c, user: currentUser(c), action: "connection.updated", entityType: "connection", entityId: id, details: { ...details(input), ...(urlChanged ? { agentsDetached: true, previousUrl: before.url } : {}) } });
      return c.json({ id, wazuh: await wazuhDtos(db, config) });
    })

    /** Znovu spárovat agenty (v1.203.1): zahodí vazby agentů připojení na aktiva; další synchronizace je spáruje znovu. */
    .post("/wazuh/:id/repair", requirePerm("admin:settings"), async (c) => {
      const w = await getWazuh(db, config, c.req.param("id"));
      if (!w) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      const n = await detachWazuhAgents(db, w.id);
      await audit(db, { c, user: currentUser(c), action: "connection.agents_detached", entityType: "connection", entityId: w.id, details: { name: w.name, url: w.url, links: n } });
      return c.json({ detached: n, wazuh: await wazuhDtos(db, config) });
    })

    /** Smazání: vazby agentů na aktiva zaniknou (aktiva, zranitelnosti a alerty zůstanou). */
    .delete("/wazuh/:id", requirePerm("admin:settings"), async (c) => {
      const w = await getWazuh(db, config, c.req.param("id"));
      if (!w) throw new HTTPException(404, { message: "Připojení nenalezeno" });
      await db.delete(connections).where(eq(connections.id, w.id));
      await audit(db, { c, user: currentUser(c), action: "connection.deleted", entityType: "connection", entityId: w.id, details: { name: w.name, url: w.url } });
      return c.json({ wazuh: await wazuhDtos(db, config) });
    })

    /** Test s hodnotami z formuláře; prázdné heslo = uložené heslo připojení `id`. */
    .post("/wazuh/test", requirePerm("admin:settings"), zValidator("json", TestInput), async (c) => {
      const input = c.req.valid("json");
      const stored = input.id ? await getWazuh(db, config, input.id) : null;
      const password = input.password || stored?.password;
      if (!password) throw new HTTPException(400, { message: "Zadejte heslo k Wazuh API" });
      let result: ConnectorTestResult;
      try {
        const r = await testWazuh({ url: input.url, user: input.user, password, verifyTls: input.verifyTls });
        // verze Wazuhu (ADR-282): uložit k připojení, u Wazuhu 5 upozornit na indexer
        if (stored && r.apiVersion) await setWazuhState(db, stored.id, { apiVersion: r.apiVersion, apiVersionAt: new Date().toISOString() });
        const major = effectiveWazuhMajor(input.version, r.apiVersion);
        result = {
          ok: true,
          message: `Připojeno k Wazuh API${r.apiVersion ? ` ${r.apiVersion}` : ""}: ${r.agents} agentů${r.activeAgents !== null ? ` (${r.activeAgents} aktivních)` : ""}.${major === 5 ? " Wazuh 5: inventář, zranitelnosti, SCA a alerty CONTIX čte z Wazuh Indexeru – vyplňte ho níže." : ""}`,
          details: { ...r, major },
        };
      } catch (e) {
        result = { ok: false, message: (e as Error).message };
      }
      await audit(db, { c, user: currentUser(c), action: "connector.tested", entityType: "connection", entityId: input.id ?? "new", details: { ok: result.ok } });
      return c.json(result);
    })

    .post("/wazuh/indexer-test", requirePerm("admin:settings"), zValidator("json", TestInput), async (c) => {
      const input = c.req.valid("json");
      const stored = input.id ? await getWazuh(db, config, input.id) : null;
      const password = input.indexerPassword || stored?.indexerPassword;
      if (!input.indexerUrl || !input.indexerUser) throw new HTTPException(400, { message: "Vyplňte URL a uživatele Wazuh Indexeru" });
      if (!password) throw new HTTPException(400, { message: "Zadejte heslo k Wazuh Indexeru" });
      let result: ConnectorTestResult;
      try {
        const major = effectiveWazuhMajor(input.version, stored?.state.apiVersion);
        const pattern = wazuhIndexPattern("vulnerabilities", input.indexPattern, major);
        const p = { url: input.indexerUrl, user: input.indexerUser, password, verifyTls: input.indexerVerifyTls };
        const r = await testIndexer({ ...p, indexPattern: pattern });
        let extra = "";
        if (major === 5) {
          // Wazuh 5: inventář a alerty jsou v dalších indexech – ověřit, že je účet indexeru čte
          const inv = await testIndexer({ ...p, indexPattern: WAZUH5_INDEXES.system }).catch((e: Error) => ({ count: -1, error: e.message }));
          const fnd = await testIndexer({ ...p, indexPattern: wazuhIndexPattern("alerts", input.alertsIndexPattern, 5) }).catch((e: Error) => ({ count: -1, error: e.message }));
          extra = ` Wazuh 5: inventář ${inv.count >= 0 ? `${inv.count} agentů` : "nečitelný"}, findings ${fnd.count >= 0 ? `${fnd.count} záznamů` : "nečitelné"}.`;
        }
        result = { ok: true, message: `Připojeno k Wazuh Indexeru: ${r.count} záznamů o zranitelnostech v ${pattern}.${extra}`, details: { ...r, major } };
      } catch (e) {
        result = { ok: false, message: (e as Error).message };
      }
      await audit(db, { c, user: currentUser(c), action: "connector.tested", entityType: "connection", entityId: input.id ?? "new", details: { ok: result.ok, indexer: true } });
      return c.json(result);
    });
}

/** Instalační skript pravidel TP-Link Omada pro Wazuh manager (běží na manageru jako root). */
export function buildWazuhRulesInstaller(decoders: string, rules: string): string {
  if (decoders.includes("CONTIX_EOF") || rules.includes("CONTIX_EOF")) throw new Error("Neplatný obsah pravidel");
  return `#!/bin/sh
# CONTIX – dekodéry a pravidla Wazuhu pro brány TP-Link Omada (vzdálený syslog).
# Spusťte na Wazuh manageru: sudo sh install-wazuh-tplink-omada.sh
# Předtím v /var/ossec/etc/ossec.conf povolte příjem syslogu (blok <remote> s <connection>syslog</connection>,
# <allowed-ips> = IP brány) a na bráně nastavte vzdálený syslog na adresu manageru, UDP 514.
set -e
[ "$(id -u)" = 0 ] || { echo "Spusťte jako root (sudo)." >&2; exit 1; }
D=/var/ossec/etc/decoders/tplink_omada_decoders.xml
R=/var/ossec/etc/rules/tplink_omada_rules.xml
cat > "$D" <<'CONTIX_EOF'
${decoders.trimEnd()}
CONTIX_EOF
cat > "$R" <<'CONTIX_EOF'
${rules.trimEnd()}
CONTIX_EOF
chown wazuh:wazuh "$D" "$R"
chmod 660 "$D" "$R"
grep -q '<connection>syslog</connection>' /var/ossec/etc/ossec.conf || echo "Upozornění: v ossec.conf chybí příjem syslogu (<remote> se syslogem)." >&2
systemctl restart wazuh-manager
systemctl is-active wazuh-manager
echo "Hotovo. Ověření: sudo /var/ossec/bin/wazuh-logtest"
`;
}
