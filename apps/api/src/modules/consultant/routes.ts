import {
  buildConsultantBenchmark,
  CONSULTANT_BENCH_METRICS,
  CONSULTANT_BENCH_MIN_PEERS,
  CONSULTANT_SCHEMA,
  CONSULTANT_TOKEN_PREFIX,
  CONTIX_VERSION,
  ConsultantClientInput,
  ConsultantPushInput,
  ConsultantReport,
  type ConsultantBenchmark,
  consultantMaturity,
  consultantState,
  consultantTotals,
  CONSULTANT_STATE_LABELS,
  ROOT_COMPANY_ID,
  type ConsultantHistoryPoint,
  profileOf,
  type ConsultantClientDto,
  type ConsultantCompanySummary,
  type ConsultantPushDto,
} from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { and, asc, desc, eq, lt } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { appSecret, type Config } from "../../config";
import { currentUser, requirePerm } from "../../auth/middleware";
import { decrypt, encrypt, randomToken, sha256 } from "../../auth/crypto";
import { audit, getSettings, type AppEnv } from "../../auth/service";
import { getCompanies, settingsFor } from "../../auth/scope";
import type { Db } from "../../db/client";
import { appSettings, consultantClientHistory, consultantClients } from "../../db/schema";
import { collectObligations, kindsForModules } from "../notifications/obligations";
import { getNotificationSettings, sendSocNotices, type Mailer } from "../notifications/service";
import { managementReport } from "../reports/routes";
import { html as h, printPage } from "../documents/render";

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
  const one = async (co: (typeof cos)[number]): Promise<ConsultantCompanySummary> => {
    const s = await settingsFor(db, null, co.id);
    const mods = s.enabledModules as string[];
    const r = await managementReport(db, co.id);
    const fw = profileOf(s).defaultFramework;
    const comp = r.compliance.find((x) => x.framework === fw) ?? r.compliance[0] ?? null;
    const m = r.extra?.maturity ?? null;
    const obl = await collectObligations(db, { companyIds: [co.id], leadDays: notif.leadDays, kinds: kindsForModules(mods), includeLater: false, now });
    const ev = r.extra?.evidence ?? null;
    return {
      name: co.name,
      profile: r.profileName,
      framework: comp?.name ?? null,
      compliance: comp ? comp.score : null,
      maturity: m ? { current: m.avgCurrent, target: m.avgTarget, assessedOn: m.assessedOn } : null,
      obligations: r.obligations,
      risks: r.risks ? { total: r.risks.total, unacceptable: r.risks.unacceptable, untreated: r.risks.untreated } : null,
      plan: r.plan ? { open: r.plan.open, overdue: r.plan.overdue } : null,
      incidents: r.incidents ? { incidents: r.incidents.incidents, significant: r.incidents.significant, overdueReports: r.incidents.overdueReports } : null,
      evidence: ev ? { kept: ev.kept, empty: ev.empty.length, stale: ev.stale.length } : null,
      nextDeadlines: obl
        .filter((o) => o.due)
        .sort((a, b) => a.due!.localeCompare(b.due!))
        .slice(0, 10)
        .map((o) => ({ kind: o.kind, due: o.due!.slice(0, 10) })),
    };
  };
  // po pěti společnostech souběžně (souhrn skupiny s desítkami společností)
  const companies: ConsultantCompanySummary[] = [];
  for (let i = 0; i < cos.length; i += 5) companies.push(...(await Promise.all(cos.slice(i, i + 5).map(one))));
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

/** Denní bod vývoje klienta (přepisuje se v rámci dne); starší než 400 dní se maže. */
export async function recordConsultantHistory(db: Db, clientId: string, r: ConsultantReport, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  const t = consultantTotals(r);
  const totals: ConsultantHistoryPoint = { day, overdue: t.overdue, soon: t.soon, incidentsOverdue: t.incidentsOverdue, compliance: t.compliance, maturity: consultantMaturity(r) };
  await db
    .insert(consultantClientHistory)
    .values({ clientId, day, totals })
    .onConflictDoUpdate({ target: [consultantClientHistory.clientId, consultantClientHistory.day], set: { totals } });
  const cutoff = new Date(now.getTime() - 400 * DAY).toISOString().slice(0, 10);
  await db.delete(consultantClientHistory).where(and(eq(consultantClientHistory.clientId, clientId), lt(consultantClientHistory.day, cutoff)));
}

/**
 * Upozornění konzultanta (v1.130): klient přešel do stavu „souhrn nepřišel“ nebo „vyžaduje pozornost“ → e-mail
 * správcům (oprávnění admin:settings) jednou za změnu stavu; návrat do „v pořádku“ stav vynuluje.
 */
export async function checkConsultantAlerts(db: Db, config: Config, mailer?: Mailer, now = new Date()): Promise<{ sent: number }> {
  const rows = await db.select().from(consultantClients);
  let sent = 0;
  for (const r of rows) {
    const d = clientDto(r, now);
    const alerting = d.state === "late" || d.state === "attention";
    if (!alerting) {
      if (r.alertState) await db.update(consultantClients).set({ alertState: null }).where(eq(consultantClients.id, r.id));
      continue;
    }
    if (r.alertState === d.state) continue;
    const tot = d.totals;
    const res = await sendSocNotices({ db, config, mailer }, [
      {
        key: `consultant:${r.id}:${d.state}:${now.toISOString().slice(0, 10)}`,
        companyId: ROOT_COMPANY_ID,
        perm: "admin:settings",
        subjectPrefix: "[CONTIX]",
        link: "/admin/consultant",
        title: (t) => t("srv.cons.alertTitle", { name: r.name, state: t.lbl(CONSULTANT_STATE_LABELS[d.state]) }),
        lines: (t) =>
          d.state === "late"
            ? [t("srv.cons.alertLate", { at: d.lastReportAt ? d.lastReportAt.slice(0, 10) : "—" })]
            : [t("srv.cons.alertAttention", { overdue: tot.overdue, incidents: tot.incidentsOverdue })],
      },
    ]);
    sent += res.emails;
    await db.update(consultantClients).set({ alertState: d.state }).where(eq(consultantClients.id, r.id));
  }
  return { sent };
}

export function consultantAdminRoutes(deps: { db: Db; config: Config; fetchImpl?: ConsultantFetch }) {
  const { db, config } = deps;
  const newToken = () => `${CONSULTANT_TOKEN_PREFIX}${randomToken(32)}`;
  async function benchmarkFor(id: string): Promise<ConsultantBenchmark> {
    const rows = await db.select().from(consultantClients);
    const me = rows.find((r) => r.id === id);
    if (!me) throw new HTTPException(404, { message: "Klient nenalezen" });
    const dto = clientDto(me);
    const others = rows.filter((r) => !r.revokedAt).map((r) => clientDto(r));
    return buildConsultantBenchmark(dto, others);
  }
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
      /** Anonymní srovnání klienta s ostatními klienty (v1.237, ADR-309). */
      .get("/clients/:id/benchmark", requirePerm("admin:settings"), async (c) => c.json(await benchmarkFor(c.req.param("id"))))
      /** Jednostránkový výstup srovnání pro klienta (tisk / PDF z prohlížeče). */
      .get("/clients/:id/benchmark.html", requirePerm("admin:settings"), async (c) => {
        const b = await benchmarkFor(c.req.param("id"));
        c.header("content-type", "text/html; charset=utf-8");
        return c.body(benchmarkHtml(b));
      })
      /** Vývoj klienta v čase (v1.130). */
      .get("/clients/:id/history", requirePerm("admin:settings"), async (c) => {
        const rows = await db.select().from(consultantClientHistory).where(eq(consultantClientHistory.clientId, c.req.param("id"))).orderBy(asc(consultantClientHistory.day));
        return c.json(rows.map((x) => ({ ...x.totals, day: x.day })));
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
    await recordConsultantHistory(db, cl.id, parsed.data);
    await audit(db, { c: c as never, action: "consultant.report_received", entityType: "consultant_client", entityId: cl.id, details: { companies: parsed.data.companies.length, version: parsed.data.version } });
    return c.json({ ok: true }, 201);
  });
}

/** Jednostránkové srovnání pro klienta – bez názvů ostatních klientů (v1.237, ADR-309). */
export function benchmarkHtml(b: ConsultantBenchmark): string {
  const fmt = (v: number | null, unit: string) => (v == null ? "—" : `${String(v).replace(".", ",")}${unit ? ` ${unit}` : ""}`);
  const groupText = (co: ConsultantBenchmark["companies"][number]) =>
    co.group === "profile" ? `srovnání se ${co.peers} společnostmi stejného profilu` : co.group === "all" ? `srovnání se všemi ${co.peers} společnostmi ostatních klientů (stejného profilu je méně než ${CONSULTANT_BENCH_MIN_PEERS})` : "málo dat pro srovnání";
  const verdict = (m: ConsultantBenchmark["companies"][number]["metrics"][number]) =>
    m.betterThan == null ? "—" : m.betterThan >= 75 ? `lepší než ${m.betterThan} %` : m.betterThan <= 25 ? `<b>lepší jen než ${m.betterThan} %</b>` : `lepší než ${m.betterThan} %`;
  const sections = b.companies
    .map((co) => {
      const rows = co.metrics
        .map((m) => {
          const def = CONSULTANT_BENCH_METRICS.find((x) => x.key === m.key)!;
          return `<tr><td>${h.esc(def.label)}</td><td>${fmt(m.value, def.unit)}</td><td>${fmt(m.median, def.unit)}</td><td>${m.p25 == null ? "—" : `${fmt(m.p25, def.unit)} – ${fmt(m.p75, def.unit)}`}</td><td>${verdict(m)}</td></tr>`;
        })
        .join("");
      return `<h2>${h.esc(co.name)}</h2><p>${h.esc(co.profile ?? "profil neuveden")} · ${h.esc(groupText(co))}</p>
<table><thead><tr><th>Ukazatel</th><th>Vaše hodnota</th><th>Medián</th><th>Běžné rozpětí (25.–75. percentil)</th><th>Pořadí</th></tr></thead><tbody>${rows}</tbody></table>`;
    })
    .join("");
  const body = `<h1>Srovnání s ostatními klienty – ${h.esc(b.client)}</h1>
<p>Stav k ${h.esc((b.reportAt ?? b.generatedAt).slice(0, 10))} · podklad: ${b.basis.companies} společností u ${b.basis.clients} dalších klientů</p>
${sections || "<p>Klient zatím neposlal souhrn.</p>"}
<p><small>Srovnání je anonymní: neobsahuje názvy ani údaje jednotlivých klientů, jen medián a rozpětí. Ukazatel se srovnává, jen pokud ho má aspoň ${CONSULTANT_BENCH_MIN_PEERS} srovnatelných společností. „Lepší než X %“ = podíl srovnatelných společností s horší hodnotou (u povinností a úkolů po termínu je lepší nižší číslo).</small></p>`;
  return printPage(`Srovnání s ostatními klienty – ${b.client}`, body);
}
