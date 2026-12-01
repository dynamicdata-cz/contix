import {
  CONSULTANT_SCHEMA,
  CONSULTANT_TOKEN_PREFIX,
  CONTIX_VERSION,
  ConsultantClientInput,
  ConsultantPushInput,
  ConsultantReport,
  consultantState,
  consultantTotals,
  profileOf,
  type ConsultantClientDto,
  type ConsultantCompanySummary,
  type ConsultantPushDto,
} from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { appSecret, type Config } from "../../config";
import { currentUser, requirePerm } from "../../auth/middleware";
import { decrypt, encrypt, randomToken, sha256 } from "../../auth/crypto";
import { audit, getSettings, type AppEnv } from "../../auth/service";
import { getCompanies, settingsFor } from "../../auth/scope";
import type { Db } from "../../db/client";
import { appSettings, consultantClients } from "../../db/schema";
import { evidenceMap } from "../isms/evidenceMap";
import { latestMaturity } from "../isms/maturity";
import { collectObligations, kindsForModules } from "../notifications/obligations";
import { getNotificationSettings } from "../notifications/service";
import { managementReport } from "../reports/routes";

/* ============================================================
 * Konzultantský přehled (v1.124, ADR-215).
 * Konzultant: /admin/consultant/clients (správa klientů a tokenů), příjem /public/consultant/report.
 * Zákazník: /admin/consultant/push (nastavení, náhled, odeslat teď) a denní odeslání z plánovače.
 * ============================================================ */

export type ConsultantFetch = (url: string, init: RequestInit) => Promise<Response>;
const PUSH_KEY = "consultant.push";
const DAY = 86_400_000;

interface StoredPush {
  enabled: boolean;
  url: string;
  tokenEnc: string | null;
  lastPushAt: string | null;
  lastStatus: "ok" | "error" | null;
  lastError: string | null;
}
const EMPTY: StoredPush = { enabled: false, url: "", tokenEnc: null, lastPushAt: null, lastStatus: null, lastError: null };

async function readPush(db: Db): Promise<StoredPush> {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, PUSH_KEY));
  return { ...EMPTY, ...((row?.value as Partial<StoredPush>) ?? {}) };
}
async function writePush(db: Db, v: StoredPush) {
  await db
    .insert(appSettings)
    .values({ key: PUSH_KEY, value: v })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: v, updatedAt: new Date() } });
}
const pushDto = (p: StoredPush): ConsultantPushDto => ({ enabled: p.enabled, url: p.url, hasToken: !!p.tokenEnc, lastPushAt: p.lastPushAt, lastStatus: p.lastStatus, lastError: p.lastError });

/** Souhrn instance pro konzultanta – jen počty a stav, žádné názvy záznamů. */
export async function buildConsultantReport(db: Db, now = new Date()): Promise<ConsultantReport> {
  const base = await getSettings(db);
  const cos = (await getCompanies(db)).filter((c) => c.active);
  const notif = await getNotificationSettings(db);
  const maturity = await latestMaturity(db, cos.map((c) => c.id));
  const companies: ConsultantCompanySummary[] = [];
  for (const co of cos) {
    const s = await settingsFor(db, null, co.id);
    const mods = s.enabledModules as string[];
    const r = await managementReport(db, co.id);
    const fw = profileOf(s).defaultFramework;
    const comp = r.compliance.find((x) => x.framework === fw) ?? r.compliance[0] ?? null;
    const m = maturity.find((x) => x.companyId === co.id && x.framework === fw) ?? maturity.find((x) => x.companyId === co.id) ?? null;
    const obl = await collectObligations(db, { companyIds: [co.id], leadDays: notif.leadDays, kinds: kindsForModules(mods), includeLater: false, now });
    const ev = mods.includes("isms") ? await evidenceMap(db, [co.id], mods, now) : null;
    companies.push({
      name: co.name,
      profile: r.profileName,
      framework: comp?.name ?? null,
      compliance: comp ? comp.score : null,
      maturity: m ? { current: m.avgCurrent, target: m.avgTarget, assessedOn: m.assessedOn } : null,
      obligations: r.obligations,
      risks: r.risks ? { total: r.risks.total, unacceptable: r.risks.unacceptable, untreated: r.risks.untreated } : null,
      plan: r.plan ? { open: r.plan.open, overdue: r.plan.overdue } : null,
      incidents: r.incidents ? { incidents: r.incidents.incidents, significant: r.incidents.significant, overdueReports: r.incidents.overdueReports } : null,
      evidence: ev ? { kept: ev.filter((x) => x.state === "ok").length, empty: ev.filter((x) => x.state === "empty").length, stale: ev.filter((x) => x.state === "stale").length } : null,
      nextDeadlines: obl
        .filter((o) => o.due)
        .sort((a, b) => a.due!.localeCompare(b.due!))
        .slice(0, 10)
        .map((o) => ({ kind: o.kind, due: o.due!.slice(0, 10) })),
    });
  }
  return ConsultantReport.parse({ schema: CONSULTANT_SCHEMA, instance: base.organizationName, version: CONTIX_VERSION, generatedAt: now.toISOString(), companies });
}

/** Odešle souhrn konzultantovi; výsledek zapíše do nastavení. */
export async function pushConsultantReport(db: Db, config: Config, fetchImpl: ConsultantFetch = fetch): Promise<StoredPush> {
  const p = await readPush(db);
  if (!p.url || !p.tokenEnc) throw new HTTPException(400, { message: "Vyplňte adresu konzultanta a token" });
  const token = decrypt(p.tokenEnc, appSecret(config));
  const body = await buildConsultantReport(db);
  let next: StoredPush;
  try {
    const res = await fetchImpl(`${p.url.replace(/\/+$/, "")}/api/public/consultant/report`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    next = res.ok ? { ...p, lastPushAt: new Date().toISOString(), lastStatus: "ok", lastError: null } : { ...p, lastPushAt: new Date().toISOString(), lastStatus: "error", lastError: `HTTP ${res.status}` };
  } catch (e) {
    next = { ...p, lastPushAt: new Date().toISOString(), lastStatus: "error", lastError: (e as Error).message.slice(0, 300) };
  }
  await writePush(db, next);
  return next;
}

/** Plánovač: jednou denně, jen když je odesílání zapnuté. */
export async function maybePushConsultant(db: Db, config: Config, fetchImpl?: ConsultantFetch, now = new Date()) {
  const p = await readPush(db);
  if (!p.enabled || !p.url || !p.tokenEnc) return;
  if (p.lastPushAt && now.getTime() - new Date(p.lastPushAt).getTime() < DAY - 30 * 60_000) return;
  await pushConsultantReport(db, config, fetchImpl);
}

type ClientRow = typeof consultantClients.$inferSelect;
function clientDto(r: ClientRow, now = new Date()): ConsultantClientDto {
  const parsed = r.report ? ConsultantReport.safeParse(r.report) : null;
  const report = parsed?.success ? parsed.data : null;
  const base = { revokedAt: r.revokedAt?.toISOString() ?? null, lastReportAt: r.lastReportAt?.toISOString() ?? null, report };
  return {
    id: r.id,
    name: r.name,
    note: r.note,
    tokenPrefix: r.tokenPrefix,
    createdAt: r.createdAt.toISOString(),
    ...base,
    state: consultantState(base, now),
    totals: consultantTotals(report),
  };
}

export function consultantAdminRoutes(deps: { db: Db; config: Config; fetchImpl?: ConsultantFetch }) {
  const { db, config } = deps;
  const newToken = () => `${CONSULTANT_TOKEN_PREFIX}${randomToken(32)}`;
  return (
    new Hono<AppEnv>()
      /* ---------- konzultant: klienti ---------- */
      .get("/clients", requirePerm("admin:settings"), async (c) => {
        const rows = await db.select().from(consultantClients).orderBy(desc(consultantClients.createdAt));
        const now = new Date();
        const order = { attention: 0, late: 1, never: 2, ok: 3, revoked: 4 } as const;
        return c.json(rows.map((r) => clientDto(r, now)).sort((a, b) => order[a.state] - order[b.state] || b.totals.overdue - a.totals.overdue || a.name.localeCompare(b.name, "cs")));
      })
      .post("/clients", requirePerm("admin:settings"), zValidator("json", ConsultantClientInput), async (c) => {
        const input = c.req.valid("json");
        const token = newToken();
        const [r] = await db
          .insert(consultantClients)
          .values({ name: input.name, note: input.note ?? null, tokenHash: sha256(token), tokenPrefix: token.slice(0, 12), createdById: currentUser(c).id })
          .returning();
        await audit(db, { c, user: currentUser(c), action: "consultant.client_created", entityType: "consultant_client", entityId: r!.id, details: { name: r!.name } });
        return c.json({ client: clientDto(r!), token }, 201);
      })
      .patch("/clients/:id", requirePerm("admin:settings"), zValidator("json", ConsultantClientInput.partial()), async (c) => {
        const id = c.req.param("id");
        const input = Object.fromEntries(Object.entries(c.req.valid("json")).filter(([, v]) => v !== undefined));
        const [r] = await db.update(consultantClients).set({ ...input, updatedAt: new Date() }).where(eq(consultantClients.id, id)).returning();
        if (!r) throw new HTTPException(404, { message: "Klient nenalezen" });
        await audit(db, { c, user: currentUser(c), action: "consultant.client_updated", entityType: "consultant_client", entityId: id, details: input });
        return c.json(clientDto(r));
      })
      /** Nový token (starý přestane platit) – např. po reinstalaci u zákazníka. */
      .post("/clients/:id/token", requirePerm("admin:settings"), async (c) => {
        const id = c.req.param("id");
        const token = newToken();
        const [r] = await db.update(consultantClients).set({ tokenHash: sha256(token), tokenPrefix: token.slice(0, 12), revokedAt: null, updatedAt: new Date() }).where(eq(consultantClients.id, id)).returning();
        if (!r) throw new HTTPException(404, { message: "Klient nenalezen" });
        await audit(db, { c, user: currentUser(c), action: "consultant.token_rotated", entityType: "consultant_client", entityId: id });
        return c.json({ client: clientDto(r), token });
      })
      .post("/clients/:id/revoke", requirePerm("admin:settings"), async (c) => {
        const id = c.req.param("id");
        const [r] = await db.update(consultantClients).set({ revokedAt: new Date(), updatedAt: new Date() }).where(eq(consultantClients.id, id)).returning();
        if (!r) throw new HTTPException(404, { message: "Klient nenalezen" });
        await audit(db, { c, user: currentUser(c), action: "consultant.client_revoked", entityType: "consultant_client", entityId: id });
        return c.json(clientDto(r));
      })
      .delete("/clients/:id", requirePerm("admin:settings"), async (c) => {
        const id = c.req.param("id");
        const [r] = await db.delete(consultantClients).where(eq(consultantClients.id, id)).returning({ name: consultantClients.name });
        if (!r) throw new HTTPException(404, { message: "Klient nenalezen" });
        await audit(db, { c, user: currentUser(c), action: "consultant.client_deleted", entityType: "consultant_client", entityId: id, details: r });
        return c.body(null, 204);
      })

      /* ---------- zákazník: odesílání souhrnu ---------- */
      .get("/push", requirePerm("admin:settings"), async (c) => c.json(pushDto(await readPush(db))))
      .put("/push", requirePerm("admin:settings"), zValidator("json", ConsultantPushInput), async (c) => {
        const input = c.req.valid("json");
        const cur = await readPush(db);
        const tokenEnc = input.token ? encrypt(input.token, appSecret(config)) : cur.tokenEnc;
        if (input.enabled && (!input.url || !tokenEnc)) throw new HTTPException(400, { message: "Vyplňte adresu konzultanta a token" });
        // změna adresy nebo tokenu = nový začátek (stav posledního odeslání se nevztahuje k novému cíli)
        const changed = input.url !== cur.url || !!input.token;
        const next: StoredPush = { ...cur, enabled: input.enabled, url: input.url, tokenEnc, ...(changed ? { lastPushAt: null, lastStatus: null, lastError: null } : {}) };
        await writePush(db, next);
        await audit(db, { c, user: currentUser(c), action: "consultant.push_updated", entityType: "settings", details: { enabled: next.enabled, url: next.url, tokenChanged: !!input.token } });
        return c.json(pushDto(next));
      })
      /** Náhled: přesně to, co se odešle. */
      .get("/push/preview", requirePerm("admin:settings"), async (c) => c.json(await buildConsultantReport(db)))
      .post("/push/send", requirePerm("admin:settings"), async (c) => {
        const r = await pushConsultantReport(db, config, deps.fetchImpl);
        await audit(db, { c, user: currentUser(c), action: "consultant.pushed", entityType: "settings", details: { url: r.url, status: r.lastStatus, error: r.lastError } });
        return c.json(pushDto(r));
      })
  );
}

/** Příjem souhrnu od klienta – token klienta v hlavičce Authorization. */
export function publicConsultantRoutes(db: Db) {
  return new Hono().post("/report", async (c) => {
    const token = /^Bearer\s+(\S+)$/i.exec(c.req.header("authorization") ?? "")?.[1];
    if (!token || token.length > 200 || !token.startsWith(CONSULTANT_TOKEN_PREFIX)) throw new HTTPException(401, { message: "Chybí token" });
    const [cl] = await db.select().from(consultantClients).where(eq(consultantClients.tokenHash, sha256(token)));
    if (!cl || cl.revokedAt) throw new HTTPException(401, { message: "Neplatný token" });
    const len = Number(c.req.header("content-length") ?? 0);
    if (len > 1_000_000) throw new HTTPException(413, { message: "Souhrn je příliš velký" });
    const parsed = ConsultantReport.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) throw new HTTPException(400, { message: "Neplatný souhrn" });
    const ip = (c.req.header("x-forwarded-for") ?? "").split(",")[0]!.trim().slice(0, 64) || null;
    await db.update(consultantClients).set({ report: parsed.data, lastReportAt: new Date(), lastIp: ip, updatedAt: new Date() }).where(eq(consultantClients.id, cl.id));
    await audit(db, { c: c as never, action: "consultant.report_received", entityType: "consultant_client", entityId: cl.id, details: { companies: parsed.data.companies.length, version: parsed.data.version } });
    return c.json({ ok: true }, 201);
  });
}
