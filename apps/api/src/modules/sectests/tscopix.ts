import { removeSigningKey, retireSigningKey, rotateSigningKey, signJobBody, signingDto } from "./jobSigning";
/* ============================================================
 * TscopiX (v1.153, ADR-243) – samostatný produkt DynamicData, propojený jen přes API (licenční hranice, ADR-003 TscopiX).
 *
 *  1) Evidence (TscopiX → CONTIX): POST /api/v1/evidence:submit podle kontraktu v1 (evidence.schema.json).
 *     Servisní token CONTIXu (ctxt_…) je vázaný na jednu společnost; engagement = rozsah testů s `engagementCode`
 *     a `authorizationRef`. Nálezy jdou do nálezů bezpečnostních testů (stejná pravidla jako sonda a import:
 *     mapování na aktivum, CVE do zranitelností, semafor, úkoly, vazba na opatření).
 *     v1.154 (ADR-244): nález může nést subjekt (účet AD) – uloží se k aktivu cíle a spáruje s účtem v modulu Identity.
 *  2) Ovládání (CONTIX → TscopiX): spustit, sledovat a zrušit běh vektoru přes control API TscopiX.
 * ============================================================ */
import {
  SECTEST_SEVERITIES,
  TSCOPIX_ONLINE_SEC,
  TSCOPIX_STATUS_TIMEOUT_MIN,
  TSCOPIX_TEST_ID,
  TSCOPIX_WAIT_MAX,
  TscopixApprovalInput,
  TscopixConnectionInput,
  TscopixHeartbeat,
  TscopixJobStatus,
  TscopixRunInput,
  TscopixSubmission,
  parseTarget,
  scopeAllows,
  tscopixState,
  type TscopixConnectionDto,
  type TscopixProblem,
  type TscopixSubject,
  excludedAddresses,
  isForeignCname,
  ownDomains,
  TSCOPIX_HOST_ONLY_TOOLS,
  TSCOPIX_INCOMPLETE_REFS,
  SONDA_KEY_ID_HEADER,
  SONDA_SIGNATURE_HEADER,
  TscopixPreflightInput,
  type TscopixPreflightDto,
} from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { createHash, randomBytes } from "node:crypto";
import { and, asc, count, desc, eq, inArray, isNull, lt, max, sql } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { currentUser, requireModule, requirePerm } from "../../auth/middleware";
import { decrypt, encrypt } from "../../auth/crypto";
import { hasPermIn, scopeOf } from "../../auth/scope";
import { audit, type AppEnv } from "../../auth/service";
import { appSecret, type Config } from "../../config";
import type { Db } from "../../db/client";
import { connections, identityAccounts, identitySources, secTestFindings, secTestRuns, secTestScopes, surfaceNames, tscopixSubmissions } from "../../db/schema";
import { companyDomainList, defaultResolve, type DnsResolver } from "../surface/routes";
import type { FetchLike } from "../discovery/connectors/wazuh";
import { recomputeHealth } from "../vulnerabilities/service";
import { hostMatcher } from "../vulnerabilities/scans";
import { mirrorSecTestCves } from "./cves";
import { findingKey, runDtos, scopeStatus } from "./service";
import { catalogForConn, catalogRows, tscopixCatalogRoutes } from "./tscopixCatalog";

const KIND = "tscopix";
export const TSCOPIX_TOKEN_PREFIX = "ctxt_";
const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
const MAX_BYTES = 16 * 1024 * 1024;
type ConnRow = typeof connections.$inferSelect;

/* ---------- připojení ---------- */

export function newTscopixToken() {
  const token = `${TSCOPIX_TOKEN_PREFIX}${randomBytes(24).toString("base64url")}`;
  return { token, hash: sha256(token), prefix: token.slice(0, 12) };
}

type Sonda = { id: string; version: string | null; status: string; vektors: string[]; tools?: string[] | null; catalogVersion?: string | null; lastSeenAt: string };
const cfg = (r: ConnRow) => r.config as { url?: string; insecure?: boolean; tokenHash?: string; tokenPrefix?: string; vektorIds?: string[] | null; sonda?: Sonda; lastWebhookAt?: string };

export async function tscopixDtos(db: Db, companyIds: string[]): Promise<TscopixConnectionDto[]> {
  const rows = await db.select().from(connections).where(and(eq(connections.kind, KIND), inArray(connections.companyId, companyIds.length ? companyIds : ["00000000-0000-0000-0000-000000000000"]))).orderBy(connections.createdAt);
  const subs = rows.length
    ? await db.select({ id: tscopixSubmissions.connectionId, n: count(), last: max(tscopixSubmissions.createdAt) }).from(tscopixSubmissions).where(inArray(tscopixSubmissions.connectionId, rows.map((r) => r.id))).groupBy(tscopixSubmissions.connectionId)
    : [];
  const catalogs = new Map<string, Awaited<ReturnType<typeof catalogRows>>>();
  for (const co of new Set(rows.map((r) => r.companyId!))) catalogs.set(co, await catalogRows(db, co));
  return rows.map((r) => {
    const s = subs.find((x) => x.id === r.id);
    const cat = catalogForConn(r, catalogs.get(r.companyId!) ?? []);
    const sonda = cfg(r).sonda;
    return {
      id: r.id,
      name: r.name,
      companyId: r.companyId!,
      enabled: r.enabled,
      url: cfg(r).url ?? "",
      insecure: !!cfg(r).insecure,
      hasControlToken: !!r.secrets?.controlToken,
      tokenPrefix: cfg(r).tokenPrefix ?? "",
      vektors: cat.vektory.map((v) => ({ id: v.id, name: v.name })),
      vektorIds: cfg(r).vektorIds ?? null,
      lastWebhookAt: cfg(r).lastWebhookAt ?? null,
      catalogVersion: cat.catalogVersion,
      lastSubmissionAt: s?.last ? new Date(s.last).toISOString() : null,
      submissions: s?.n ?? 0,
      mode: cfg(r).url ? "push" : "pull",
      sonda: sonda ? { ...sonda, tools: sonda.tools ?? null, catalogVersion: sonda.catalogVersion ?? null, online: Date.now() - Date.parse(sonda.lastSeenAt) < TSCOPIX_ONLINE_SEC * 1000 } : null,
    };
  });
}

export async function tscopixByToken(db: Db, token: string): Promise<ConnRow | null> {
  if (!token.startsWith(TSCOPIX_TOKEN_PREFIX)) return null;
  const [row] = await db
    .select()
    .from(connections)
    .where(and(eq(connections.kind, KIND), eq(connections.enabled, true), sql`${connections.config}->>'tokenHash' = ${sha256(token)}`));
  return row ?? null;
}

/* ---------- příjem evidence ---------- */

type Reply = { status: 202 | 400 | 401 | 403 | 409 | 422; body: Record<string, unknown> };
const err = (status: Reply["status"], code: string, message: string, extra: Record<string, unknown> = {}): Reply => ({ status, body: { code, message, ...extra } });

/** Zpracuje jednu dávku (po ověření tokenu). Vrací stav a tělo odpovědi podle kontraktu v1. */
export async function processSubmission(db: Db, conn: ConnRow, raw: unknown, key: string | undefined, rawText: string, now = new Date()): Promise<Reply> {
  const companyId = conn.companyId!;
  if (!key || key.length > 200) return err(400, "missing-idempotency-key", "Chybí hlavička Idempotency-Key (nejvýš 200 znaků)");
  const hash = sha256(rawText);
  const [prev] = await db.select().from(tscopixSubmissions).where(and(eq(tscopixSubmissions.connectionId, conn.id), eq(tscopixSubmissions.idempotencyKey, key)));
  if (prev) {
    if (prev.bodyHash !== hash) return err(409, "idempotency-conflict", "Stejný Idempotency-Key s jiným tělem");
    return { status: prev.status as Reply["status"], body: prev.response };
  }
  const p = TscopixSubmission.safeParse(raw);
  if (!p.success) return err(400, "invalid-submission", "Tělo neodpovídá schématu evidence v1", { issues: p.error.issues.slice(0, 20).map((i) => ({ path: i.path.join("."), message: i.message })) });
  const sub = p.data;

  // engagement = schválený rozsah testů společnosti tokenu se stejným ID a dokladem autorizace
  const [scope] = await db.select().from(secTestScopes).where(and(eq(secTestScopes.companyId, companyId), eq(secTestScopes.engagementCode, sub.engagement.id)));
  if (!scope) return err(403, "unknown-engagement", `Engagement ${sub.engagement.id} token nesmí plnit (není v CONTIXu jako rozsah testů)`);
  if ((scope.authorizationRef ?? "") !== sub.engagement.authorizationRef) return err(403, "authorization-mismatch", "authorizationRef neodpovídá dokladu autorizace engagementu v CONTIXu");
  if (scopeStatus(scope) !== "approved") return err(403, "scope-not-approved", "Rozsah testů engagementu není schválený nebo vypršel");
  const day = sub.run.startedAt.slice(0, 10);
  if (day < scope.validFrom || day > scope.validTo) return err(403, "outside-window", `Běh začal mimo platnost rozsahu ${scope.validFrom} – ${scope.validTo}`);

  // mapování: cíl → aktivum (IP, hostname, FQDN, URL), mimo rozsah se neukládá
  const match = await hostMatcher(db, companyId);
  const problems: TscopixProblem[] = [];
  const rows: { f: (typeof sub.findings)[number]; host: string; assetId: string | null }[] = [];
  for (const f of sub.findings) {
    const t = parseTarget(f.target);
    if (!t || scopeAllows({ targets: scope.targets, exclusions: scope.exclusions }, f.target)) {
      problems.push({ findingId: f.id, target: f.target, reason: "out-of-scope" });
      continue;
    }
    const host = t.host;
    const asset = match(host, /^\d+\.\d+\.\d+\.\d+$/.test(host) ? host : null);
    if (!asset) problems.push({ findingId: f.id, target: f.target, reason: "unknown-asset" });
    rows.push({ f, host, assetId: asset?.id ?? null });
  }
  const mapped = rows.filter((r) => r.assetId).length;

  // subjekt (v1.1): účet AD → účet v modulu Identity téže společnosti (sAMAccountName, bez rozlišení velikosti písmen)
  const accountOf = await adAccountMatcher(db, companyId, rows.some((r) => r.f.subject?.kind === "ad-account"));
  for (const r of rows)
    if (r.f.subject?.kind === "ad-account" && !accountOf(r.f.subject.id)) problems.push({ findingId: r.f.id, target: `${r.f.target} · ${r.f.subject.id}`, reason: "unknown-account" });
  // nic nelze napárovat → 422 a nic se neukládá (TscopiX může po doplnění aktiv poslat znovu se stejným klíčem)
  if (sub.findings.length > 0 && mapped === 0)
    return err(422, "unmapped-findings", `${problems.length} ${problems.length === 1 ? "nález nelze" : "nálezy nelze"} namapovat na aktiva`, { problems });

  // běh: spárovat s během spuštěným z CONTIXu (stejné ID v TscopiX), jinak založit
  // v1.241: neprovedený nebo neschválený krok není zranitelnost – běh je „neúplný výsledek“ a nesmí sloužit jako důkaz
  const incomplete = rows.filter((r) => (TSCOPIX_INCOMPLETE_REFS as readonly string[]).includes(r.f.ref ?? "")).length;
  const stats = { findings: rows.length - incomplete, critical: 0, high: 0, medium: 0, low: 0, hosts: new Set(rows.map((r) => r.host.toLowerCase())).size, incomplete };
  for (const r of rows) if (r.f.severity !== "info") stats[r.f.severity as "critical" | "high" | "medium" | "low"]++;
  const values = {
    status: "done",
    error: null,
    startedAt: new Date(sub.run.startedAt),
    finishedAt: new Date(sub.run.finishedAt),
    stats,
    warnings: problems
      .filter((x) => x.reason === "unknown-asset" || x.reason === "unknown-account")
      .map((x) => `${x.target}: ${x.reason === "unknown-asset" ? "aktivum nenalezeno" : "účet není v modulu Identity"} (nález ${x.findingId})`)
      .slice(0, 200),
    // údaje dávky jako „výstup“ běhu (stejný tvar jako u sondy, zobrazí se v detailu běhu)
    outputs: [
      {
        target: `TscopiX ${sub.run.id}`,
        port: null,
        exitCode: 0,
        durationMs: Math.max(0, Date.parse(sub.run.finishedAt) - Date.parse(sub.run.startedAt)),
        stdout: JSON.stringify({ engagement: sub.engagement, toolVersions: sub.run.toolVersions ?? {}, summary: sub.summary, problems }, null, 2).slice(0, 100_000),
        truncated: false,
        stderr: "",
      },
    ] as Record<string, unknown>[],
    updatedAt: now,
  };
  const [existing] = await db.select().from(secTestRuns).where(and(eq(secTestRuns.companyId, companyId), eq(secTestRuns.source, KIND), eq(secTestRuns.externalId, sub.run.id)));
  let runId: string;
  if (existing) {
    await db.update(secTestRuns).set({ ...values, targets: existing.targets.length ? existing.targets : [...new Set(rows.map((r) => r.f.target))].slice(0, 256) }).where(eq(secTestRuns.id, existing.id));
    runId = existing.id;
  } else {
    const [r] = await db
      .insert(secTestRuns)
      .values({ companyId, scopeId: scope.id, testId: TSCOPIX_TEST_ID, source: KIND, externalId: sub.run.id, probeId: conn.id, targets: [...new Set(rows.map((r) => r.f.target))].slice(0, 256), ...values })
      .returning({ id: secTestRuns.id });
    runId = r!.id;
  }

  // nálezy – stejný klíč a pravidla jako u sondy (opravený, který se znovu objeví, se znovu otevře)
  for (const { f, host, assetId } of rows) {
    const testId = `tscopix.${f.tool}`.slice(0, 40);
    const code = (f.ref || f.title).slice(0, 200);
    const sev = (SECTEST_SEVERITIES as readonly string[]).includes(f.severity) ? f.severity : "info";
    const subj = f.subject ?? null;
    const accountId = subj?.kind === "ad-account" ? accountOf(subj.id) : null;
    const v = {
      runId,
      testId,
      code,
      severity: sev,
      title: f.title.slice(0, 500),
      detail: f.description ?? "",
      host: host.slice(0, 300),
      port: null,
      evidence: `TscopiX ${sub.run.id} · ${f.tool} · ${f.target}${subj ? ` · ${subj.id}` : ""} · ${f.observedAt}`,
      assetId,
      subjectKind: subj?.kind ?? null,
      subjectId: subj?.id.slice(0, 300) ?? null,
      identityAccountId: accountId,
      lastSeenAt: new Date(f.observedAt),
      updatedAt: now,
    };
    await db
      .insert(secTestFindings)
      .values({ companyId, key: findingKey(testId, subjectCode(code, subj), host, null), ...v, firstSeenAt: new Date(f.observedAt) })
      .onConflictDoUpdate({
        target: [secTestFindings.companyId, secTestFindings.key],
        set: { ...v, assetId: assetId ?? sql`${secTestFindings.assetId}`, identityAccountId: accountId ?? sql`${secTestFindings.identityAccountId}`, status: sql`case when ${secTestFindings.status} = 'fixed' or (${secTestFindings.status} = 'accepted' and ${secTestFindings.acceptedUntil} < current_date) then 'open' else ${secTestFindings.status} end`, fixedAt: sql`case when ${secTestFindings.status} = 'fixed' then null else ${secTestFindings.fixedAt} end` },
      });
  }
  await mirrorSecTestCves(db, companyId, undefined, now);
  await recomputeHealth(db, now).catch(() => undefined);

  const [s] = await db.insert(tscopixSubmissions).values({ companyId, connectionId: conn.id, idempotencyKey: key, bodyHash: hash, runId, status: 202, response: {} }).returning({ id: tscopixSubmissions.id });
  const body = { submissionId: s!.id, accepted: rows.length, mapped, unmapped: rows.length - mapped, ...(problems.length ? { problems } : {}) };
  await db.update(tscopixSubmissions).set({ response: body }).where(eq(tscopixSubmissions.id, s!.id));
  await audit(db, { action: "sectest.evidence_received", entityType: "sec_test_run", entityId: runId, details: { connection: conn.name, engagement: sub.engagement.id, run: sub.run.id, accepted: rows.length, mapped, problems: problems.length } });
  return { status: 202, body };
}

/** Klíč nálezu se subjektem: stejné pravidlo na různých účtech téže domény = různé nálezy. Bez subjektu beze změny (v1.153). */
export const subjectCode = (code: string, subj: TscopixSubject | null) => (subj ? `${code}\u0000${subj.kind}:${subj.id.toLowerCase()}` : code);

/** Účty AD společnosti podle sAMAccountName; stejný login ve více doménách = nejednoznačné (bez vazby). */
async function adAccountMatcher(db: Db, companyId: string, needed: boolean): Promise<(id: string) => string | null> {
  if (!needed) return () => null;
  const rows = await db
    .select({ id: identityAccounts.id, login: identityAccounts.login })
    .from(identityAccounts)
    .innerJoin(identitySources, eq(identitySources.id, identityAccounts.sourceId))
    .where(and(eq(identityAccounts.companyId, companyId), eq(identitySources.kind, "ad"), sql`${identityAccounts.removedAt} is null`));
  const map = new Map<string, string | null>();
  for (const r of rows) {
    const k = r.login.trim().toLowerCase();
    map.set(k, map.has(k) && map.get(k) !== r.id ? null : r.id);
  }
  return (id) => {
    const k = id.trim().toLowerCase();
    return map.get(k.includes("\\") ? k.split("\\").pop()! : k) ?? null;
  };
}

type Ctl = { mode?: "pull" | "push"; sondaId?: string | null; dispatchedAt?: string | null; lastStatusAt?: string | null; state?: string | null; pendingStep?: { id: string; description: string } | null; approvals?: Record<string, { approve: boolean; by: string; note: string | null; at: string }>; cancelRequested?: boolean };
const ctl = (r: typeof secTestRuns.$inferSelect) => (r.control ?? {}) as Ctl;
const TERMINAL = new Set(["done", "failed", "cancelled"]);
const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));
/** Konec platnosti rozsahu pro sondu: 21:59:59 UTC dne `validTo` – vždy před půlnocí v Praze (zimní i letní čas). */
const windowTo = (validTo: string) => `${validTo}T21:59:59Z`;
const vektorOf = (testId: string) => (testId.startsWith(`${TSCOPIX_TEST_ID}:`) ? testId.slice(TSCOPIX_TEST_ID.length + 1) : testId);

/**
 * Výpadek sondy (v1.156, ADR-246): převzatý běh v režimu pull, který neohlásil stav déle než `TSCOPIX_STATUS_TIMEOUT_MIN`,
 * skončí jako selhaný. Volá plánovač a sonda při vyzvedávání úloh.
 */
export async function expireTscopixRuns(db: Db, now = new Date()) {
  const limit = new Date(now.getTime() - TSCOPIX_STATUS_TIMEOUT_MIN * 60_000).toISOString();
  const rows = await db
    .update(secTestRuns)
    .set({ status: "failed", error: `Sonda TscopiX nehlásí stav déle než ${TSCOPIX_STATUS_TIMEOUT_MIN} minut – běh ukončen (výpadek sondy nebo spojení).`, finishedAt: now, updatedAt: now })
    .where(
      and(
        eq(secTestRuns.source, KIND),
        eq(secTestRuns.status, "running"),
        sql`${secTestRuns.control}->>'mode' = 'pull'`,
        sql`${secTestRuns.control}->>'dispatchedAt' is not null`,
        sql`coalesce(${secTestRuns.control}->>'lastStatusAt', ${secTestRuns.control}->>'dispatchedAt') < ${limit}`,
      ),
    )
    .returning({ id: secTestRuns.id, externalId: secTestRuns.externalId });
  for (const r of rows) await audit(db, { action: "sectest.tscopix_run_timeout", entityType: "sec_test_run", entityId: r.id, details: { job: r.externalId } });
  return rows.length;
}

/** Servisní token z hlavičky → připojení (sonda). */
async function sondaOf(db: Db, header: string | undefined) {
  const m = (header ?? "").match(/^Bearer\s+(\S+)$/i);
  const conn = m ? await tscopixByToken(db, m[1]!) : null;
  return conn && conn.companyId ? conn : null;
}
const unauthorized = (c: Context) => {
  c.header("www-authenticate", 'Bearer realm="contix"');
  return c.json({ code: "unauthorized", message: "Neplatný nebo vypnutý servisní token" }, 401);
};
const waitOf = (c: Context) => Math.min(TSCOPIX_WAIT_MAX, Math.max(0, Math.floor(Number(c.req.query("wait") ?? 0) || 0)));

/** Veřejné trasy /api/v1 (servisní token v hlavičce, bez session a CSRF): evidence a pull protokol sondy. */
export function tscopixEvidenceRoutes(db: Db, config: Config) {
  const jobOf = async (conn: ConnRow, jobId: string) => {
    const [r] = await db.select().from(secTestRuns).where(and(eq(secTestRuns.companyId, conn.companyId!), eq(secTestRuns.source, KIND), eq(secTestRuns.externalId, jobId), eq(secTestRuns.probeId, conn.id)));
    return r && ctl(r).mode === "pull" ? r : null;
  };
  const noJob = (c: Context) => c.json({ code: "unknown-job", message: "Úloha neexistuje nebo nepatří této sondě" }, 404);

  /** Převezme nejstarší čekající úlohu sondy; úlohu s neplatným rozsahem ukončí jako selhanou. */
  const claim = async (conn: ConnRow) => {
    for (let i = 0; i < 20; i++) {
      const [r] = await db
        .select()
        .from(secTestRuns)
        .where(and(eq(secTestRuns.probeId, conn.id), eq(secTestRuns.source, KIND), eq(secTestRuns.status, "queued"), sql`${secTestRuns.control}->>'mode' = 'pull'`))
        .orderBy(asc(secTestRuns.createdAt))
        .limit(1);
      if (!r) return null;
      const [scope] = await db.select().from(secTestScopes).where(eq(secTestScopes.id, r.scopeId));
      const day = new Date().toISOString().slice(0, 10);
      const why = !scope
        ? "rozsah testů byl smazán"
        : scopeStatus(scope) !== "approved"
          ? "rozsah testů není schválený nebo vypršel"
          : day < scope.validFrom
            ? `rozsah platí od ${scope.validFrom}`
            : !scope.engagementCode || !scope.authorizationRef
              ? "rozsah nemá ID engagementu a doklad autorizace"
              : r.targets.map((t) => {
                  const no = scopeAllows({ targets: scope.targets, exclusions: scope.exclusions }, t);
                  return no ? `${t}: ${no}` : null;
                }).find(Boolean);
      const now = new Date();
      const cat = catalogForConn(conn, await catalogRows(db, conn.companyId!));
      const vek = vektorOf(r.testId);
      const whyAll = why || (!cat.vektory.some((v) => v.id === vek) ? `vektor ${vek} už není v katalogu sondy (vypnutý, smazaný nebo nepovolený pro připojení)` : null);
      if (whyAll) {
        await db.update(secTestRuns).set({ status: "failed", error: `Úloha nepředána sondě: ${whyAll}`, finishedAt: now, updatedAt: now }).where(and(eq(secTestRuns.id, r.id), eq(secTestRuns.status, "queued")));
        continue;
      }
      const c0 = ctl(r);
      const [taken] = await db
        .update(secTestRuns)
        .set({ status: "running", startedAt: now, updatedAt: now, control: { ...c0, sondaId: cfg(conn).sonda?.id ?? null, dispatchedAt: now.toISOString(), lastStatusAt: now.toISOString(), state: "dispatched" } })
        .where(and(eq(secTestRuns.id, r.id), eq(secTestRuns.status, "queued")))
        .returning();
      if (!taken) continue; // převzala ji souběžná výzva
      await audit(db, { action: "sectest.tscopix_job_dispatched", entityType: "sec_test_run", entityId: r.id, details: { job: r.externalId, sonda: cfg(conn).sonda?.id ?? null, connection: conn.name } });
      const v = cat.vektory.find((x) => x.id === vek)!;
      return { jobId: r.externalId!, engagementId: scope!.engagementCode!, authorizationRef: scope!.authorizationRef!, vektorId: vek, vektorVersion: v.version, catalogVersion: cat.catalogVersion, targets: r.targets, windowTo: windowTo(scope!.validTo) };
    }
    return null;
  };

  return new Hono()
    .post("/evidence:submit", async (c) => {
      const conn = await sondaOf(db, c.req.header("authorization"));
      if (!conn) return unauthorized(c);
      if (Number(c.req.header("content-length") ?? 0) > MAX_BYTES) return c.json({ code: "too-large", message: "Dávka je větší než 16 MB" }, 413);
      const text = await c.req.text();
      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch {
        return c.json({ code: "invalid-json", message: "Neplatný JSON" }, 400);
      }
      const r = await processSubmission(db, conn, raw, c.req.header("idempotency-key")?.trim(), text);
      return c.json(r.body, r.status);
    })
    /* ---- webhook stavu běhu z control API (v1.159, ADR-248): push režim, servisní token připojení ---- */
    .post("/tscopix/runs/webhook", async (c) => {
      const conn = await sondaOf(db, c.req.header("authorization"));
      if (!conn) return unauthorized(c);
      if (Number(c.req.header("content-length") ?? 0) > 65_536) return c.json({ code: "too-large", message: "Tělo webhooku je větší než 64 kB" }, 413);
      const j = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
      if (!j || typeof j.id !== "string" || !j.id || typeof j.state !== "string") return c.json({ code: "invalid-webhook", message: "Tělo neodpovídá stavu běhu (id, state)" }, 400);
      const [r] = await db.select().from(secTestRuns).where(and(eq(secTestRuns.companyId, conn.companyId!), eq(secTestRuns.source, KIND), eq(secTestRuns.externalId, j.id.slice(0, 120)), eq(secTestRuns.probeId, conn.id)));
      if (!r || ctl(r).mode === "pull") return c.json({ code: "unknown-run", message: "Běh neexistuje nebo nepatří tomuto připojení" }, 404);
      await applyPushState(db, r, j);
      await db.update(connections).set({ config: { ...cfg(conn), lastWebhookAt: new Date().toISOString() } }).where(eq(connections.id, conn.id));
      return c.json({ ok: true });
    })
    /* ---- pull protokol sondy (v1.156, ADR-246) ---- */
    .post("/sondy/heartbeat", async (c) => {
      const conn = await sondaOf(db, c.req.header("authorization"));
      if (!conn) return unauthorized(c);
      const p = TscopixHeartbeat.safeParse(await c.req.json().catch(() => null));
      if (!p.success) return c.json({ code: "invalid-heartbeat", message: "Tělo neodpovídá heartbeatu (sondaId, status, vektory)" }, 400);
      const h = p.data;
      const prev = cfg(conn);
      // v1.157: katalog vektorů drží CONTIX; `vektory` od sondy se jen evidují (co má sonda lokálně), `tools` filtrují katalog
      const sonda: Sonda = {
        id: h.sondaId,
        version: h.version ?? null,
        status: h.status,
        vektors: h.vektory ?? prev.sonda?.vektors ?? [],
        tools: h.tools ?? prev.sonda?.tools ?? null,
        catalogVersion: h.catalogVersion ?? null,
        lastSeenAt: new Date().toISOString(),
      };
      const next = { ...conn, config: { ...prev, sonda } };
      await db.update(connections).set({ config: next.config, updatedAt: new Date() }).where(eq(connections.id, conn.id));
      if (!prev.sonda || prev.sonda.id !== h.sondaId) await audit(db, { action: "sectest.tscopix_sonda_registered", entityType: "connection", entityId: conn.id, details: { sonda: h.sondaId, version: h.version, previous: prev.sonda?.id ?? null } });
      if (h.catalogVersion === undefined) return c.json({ ok: true });
      const cat = catalogForConn(next, await catalogRows(db, conn.companyId!));
      return c.json({ ok: true, catalogStale: cat.catalogVersion !== h.catalogVersion });
    })
    /** Katalog vektorů pro sondu (v1.157, ADR-247): ETag = catalogVersion, 304 beze změny. */
    .get("/sondy/vektory", async (c) => {
      const conn = await sondaOf(db, c.req.header("authorization"));
      if (!conn) return unauthorized(c);
      const cat = catalogForConn(conn, await catalogRows(db, conn.companyId!));
      const etag = `"${cat.catalogVersion}"`;
      c.header("etag", etag);
      c.header("cache-control", "no-cache");
      const inm = (c.req.header("if-none-match") ?? "").split(",").map((x) => x.trim().replace(/^W\//, ""));
      if (inm.includes(etag) || inm.includes(cat.catalogVersion) || inm.includes("*")) return c.body(null, 304);
      return c.json(cat);
    })
    .get("/sondy/jobs/next", async (c) => {
      const conn = await sondaOf(db, c.req.header("authorization"));
      if (!conn) return unauthorized(c);
      const deadline = Date.now() + waitOf(c) * 1000;
      await expireTscopixRuns(db).catch(() => undefined);
      for (;;) {
        const job = await claim(conn);
        if (job) {
          // v1.243 (ADR-315): sondaId + issuedAt proti použití u jiné sondy / znovu; podpis přesných bajtů těla
          const body = JSON.stringify({ ...job, sondaId: cfg(conn).sonda?.id ?? null, issuedAt: new Date().toISOString() });
          const sig = await signJobBody(db, appSecret(config), body);
          const headers: Record<string, string> = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
          if (sig) {
            headers[SONDA_SIGNATURE_HEADER] = sig.signature;
            headers[SONDA_KEY_ID_HEADER] = sig.kid;
          }
          return c.body(body, 200, headers);
        }
        if (Date.now() + 1000 > deadline) return c.body(null, 204);
        await sleep(1000);
      }
    })
    .post("/sondy/jobs/:jobId/status", async (c) => {
      const conn = await sondaOf(db, c.req.header("authorization"));
      if (!conn) return unauthorized(c);
      const r = await jobOf(conn, c.req.param("jobId"));
      if (!r) return noJob(c);
      const p = TscopixJobStatus.safeParse(await c.req.json().catch(() => null));
      if (!p.success) return c.json({ code: "invalid-status", message: "Tělo neodpovídá hlášení stavu (state, steps, findings, error, pendingStep)" }, 400);
      const s = p.data;
      const c0 = ctl(r);
      const now = new Date();
      const control: Ctl = { ...c0, lastStatusAt: now.toISOString(), state: s.state, pendingStep: s.state === "awaiting-approval" ? (s.pendingStep ?? c0.pendingStep ?? null) : null };
      const stats = { ...(r.stats as Record<string, number>), ...(s.steps !== undefined ? { steps: s.steps } : {}), ...(s.findings !== undefined ? { reported: s.findings } : {}) };
      // ukončený běh (evidence, zrušení, časový limit) stav sondy nevrací zpět; jen se poznamená poslední hlášení
      const status = TERMINAL.has(r.status) ? r.status : s.state === "awaiting-approval" ? "running" : tscopixState(s.state);
      const ending = !TERMINAL.has(r.status) && TERMINAL.has(status);
      await db
        .update(secTestRuns)
        .set({ status, control, stats, ...(ending ? { finishedAt: now, error: s.state === "failed" ? (s.error ?? "Sonda ohlásila selhání").slice(0, 2000) : s.state === "cancelled" ? "Zrušeno" : null } : {}), updatedAt: now })
        .where(eq(secTestRuns.id, r.id));
      if (s.state === "awaiting-approval" && control.pendingStep && c0.pendingStep?.id !== control.pendingStep.id)
        await audit(db, { action: "sectest.tscopix_step_awaiting", entityType: "sec_test_run", entityId: r.id, details: { job: r.externalId, step: control.pendingStep.id, description: control.pendingStep.description.slice(0, 300) } });
      return c.json({ ok: true, cancelRequested: !!c0.cancelRequested });
    })
    .get("/sondy/jobs/:jobId/approvals/:stepId", async (c) => {
      const conn = await sondaOf(db, c.req.header("authorization"));
      if (!conn) return unauthorized(c);
      const deadline = Date.now() + waitOf(c) * 1000;
      const stepId = c.req.param("stepId");
      for (;;) {
        const r = await jobOf(conn, c.req.param("jobId"));
        if (!r) return noJob(c);
        const c0 = ctl(r);
        const d = c0.approvals?.[stepId];
        if (d) return c.json({ approve: d.approve, by: d.by, ...(d.note ? { note: d.note } : {}) });
        // zrušený nebo ukončený běh: invazivní krok nesmí proběhnout
        if (c0.cancelRequested || TERMINAL.has(r.status)) return c.json({ approve: false, by: "CONTIX", note: c0.cancelRequested ? "Běh byl zrušen" : "Běh už skončil" });
        if (Date.now() + 1000 > deadline) return c.body(null, 204);
        await sleep(1000);
      }
    })
    .get("/sondy/jobs/:jobId/control", async (c) => {
      const conn = await sondaOf(db, c.req.header("authorization"));
      if (!conn) return unauthorized(c);
      const r = await jobOf(conn, c.req.param("jobId"));
      if (!r) return noJob(c);
      return c.json({ cancelRequested: !!ctl(r).cancelRequested || r.status === "cancelled" });
    });
}

/* ---------- ovládání běhů (CONTIX → TscopiX) ---------- */

/**
 * Stav běhu z control API TscopiX (push) – z pollingu (`GET /api/v1/runs/{id}`) i z webhooku (v1.159, ADR-248);
 * oba nesou stejný objekt. Evidence je směrodatná: hotový běh stav z TscopiX nepřepíše. Krok čekající na schválení
 * se uloží do řízení běhu (schvaluje se v CONTIXu, rozhodnutí jde přes control API).
 */
export async function applyPushState(db: Db, r: typeof secTestRuns.$inferSelect, j: Record<string, unknown>) {
  const state = String(j.state ?? "");
  const status = state === "awaiting-approval" ? "running" : tscopixState(state);
  const c0 = ctl(r);
  const ps = j.pendingStep as { id?: unknown; description?: unknown } | undefined;
  const pendingStep = state === "awaiting-approval" && ps && typeof ps.id === "string" && ps.id ? { id: ps.id.slice(0, 120), description: String(ps.description ?? "").slice(0, 1000) } : null;
  const control: Ctl & { evidence?: string | null } = { ...c0, mode: "push", state: state.slice(0, 40) || null, pendingStep, lastStatusAt: new Date().toISOString(), evidence: j.evidence ? String(j.evidence).slice(0, 300) : null };
  const keepDone = r.status === "done" && status !== "done";
  const date = (v: unknown, d: Date | null) => {
    const x = v ? new Date(String(v)) : null;
    return x && !Number.isNaN(x.getTime()) && x.getUTCFullYear() > 1 ? x : d;
  };
  await db
    .update(secTestRuns)
    .set({
      control,
      ...(keepDone || (r.status === "done" && status === "done")
        ? {}
        : {
            status,
            error: j.error ? String(j.error).slice(0, 2000) : null,
            startedAt: date(j.startedAt, r.startedAt),
            finishedAt: date(j.finishedAt, r.finishedAt),
            stats: { ...(r.stats as Record<string, number>), steps: Number(j.steps ?? 0) || 0, reported: Number(j.findings ?? 0) || 0 },
          }),
      updatedAt: new Date(),
    })
    .where(eq(secTestRuns.id, r.id));
  if (pendingStep && c0.pendingStep?.id !== pendingStep.id)
    await audit(db, { action: "sectest.tscopix_step_awaiting", entityType: "sec_test_run", entityId: r.id, details: { run: r.externalId, step: pendingStep.id, description: pendingStep.description.slice(0, 300), mode: "push" } });
}

async function callTscopix(conn: ConnRow, config: Config, fetchImpl: FetchLike, path: string, body?: unknown) {
  const url = (cfg(conn).url ?? "").replace(/\/+$/, "");
  if (!url) throw new HTTPException(400, { message: "U připojení TscopiX chybí adresa control API" });
  let token = "";
  try {
    token = conn.secrets?.controlToken ? decrypt(conn.secrets.controlToken, appSecret(config)) : "";
  } catch {
    throw new HTTPException(400, { message: "Token control API nelze přečíst – zadejte ho znovu" });
  }
  let res: Response;
  try {
    res = await fetchImpl(`${url}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
      ...(cfg(conn).insecure ? { tls: { rejectUnauthorized: false } } : {}),
    });
  } catch (e) {
    throw new HTTPException(502, { message: `TscopiX nedostupný: ${(e as Error).message}` });
  }
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new HTTPException(res.status === 404 ? 404 : 502, { message: `TscopiX ${res.status}: ${String(j.error ?? j.message ?? res.statusText)}` });
  return j;
}

/**
 * Předkontrola cílů běhu (v1.241, ADR-313, handoff TscopiX „povrch útoku“): DNS překlad jmen, přeložené adresy
 * proti výjimkám rozsahu, CNAME na cizí infrastrukturu, jméno z CT bez aktiva, nástroj jen pro jména serverů.
 */
export async function preflightTargets(
  db: Db,
  resolve: DnsResolver,
  scope: typeof secTestScopes.$inferSelect,
  steps: { tool: string }[],
  targets: string[],
): Promise<TscopixPreflightDto> {
  const own = ownDomains(await companyDomainList(db, scope.companyId), scope.targets);
  const hostOnly = steps.some((s) => (TSCOPIX_HOST_ONLY_TOOLS as readonly string[]).includes(s.tool));
  const parsed = targets.map((t) => ({ t, p: parseTarget(t) }));
  const hosts = [...new Set(parsed.filter((x) => x.p && (x.p.kind === "host" || x.p.kind === "url")).map((x) => x.p!.host))];
  const ct = hosts.length ? await db.select({ name: surfaceNames.name, status: surfaceNames.status }).from(surfaceNames).where(and(eq(surfaceNames.companyId, scope.companyId), inArray(surfaceNames.name, hosts))) : [];
  const ctNew = new Set(ct.filter((x) => x.status !== "matched").map((x) => x.name));
  const out: TscopixPreflightDto = { targets: [], foreign: [], blocked: false };
  for (const { t, p } of parsed) {
    const isHost = !!p && (p.kind === "host" || p.kind === "url");
    const dns = isHost ? await resolve(p!.host).catch(() => ({ status: "error" as const, a: [], aaaa: [], cname: null })) : null;
    const excluded = dns ? excludedAddresses(scope.exclusions, dns.a) : [];
    const foreign = !!dns && isForeignCname(dns.cname, own);
    const row = { target: t, host: isHost ? p!.host : null, dns, excluded, foreign, unknownAsset: isHost && ctNew.has(p!.host), hostRequired: hostOnly && !!p && (p.kind === "ip" || p.kind === "cidr") };
    out.targets.push(row);
    if (foreign) out.foreign.push({ target: t, cname: dns!.cname! });
    if (excluded.length || row.hostRequired) out.blocked = true;
  }
  return out;
}

export function tscopixRoutes(deps: { db: Db; config: Config; fetchImpl?: FetchLike; resolve?: DnsResolver }) {
  const { db, config } = deps;
  const fetchImpl: FetchLike = deps.fetchImpl ?? ((u, i) => fetch(u, i as RequestInit));
  const resolve: DnsResolver = deps.resolve ?? defaultResolve;
  type Ctx = Context<AppEnv>;
  const ids = (c: Ctx) => scopeOf(c).ids;
  const connRow = async (c: Ctx, id: string, perm: "admin:settings" | "sectests:run" | "sectests:read") => {
    const [r] = await db.select().from(connections).where(and(eq(connections.id, id), eq(connections.kind, KIND)));
    if (!r || !r.companyId || !hasPermIn(c, perm, r.companyId)) throw new HTTPException(404, { message: "Připojení TscopiX nenalezeno" });
    return r;
  };
  const runRow = async (c: Ctx, id: string) => {
    const [r] = await db.select().from(secTestRuns).where(and(eq(secTestRuns.id, id), eq(secTestRuns.source, KIND)));
    if (!r || !hasPermIn(c, "sectests:run", r.companyId)) throw new HTTPException(404, { message: "Běh nenalezen" });
    if (!r.probeId || !r.externalId) throw new HTTPException(400, { message: "Běh nevznikl z CONTIXu – stav v TscopiX nelze zjistit" });
    return { r, conn: await connRow(c, r.probeId, "sectests:run") };
  };
  const refresh = async (r: typeof secTestRuns.$inferSelect, conn: ConnRow) => {
    // pull: stav hlásí sonda sama, CONTIX jen ukončí běh, který se dlouho neozval
    if (ctl(r).mode === "pull") return void (await expireTscopixRuns(db));
    const j = await callTscopix(conn, config, fetchImpl, `/api/v1/runs/${encodeURIComponent(r.externalId!)}`);
    await applyPushState(db, r, j);
  };

  /** Výběr vektorů pro připojení: jen ID z katalogu společnosti; null = všechny zapnuté. */
  const checkVektorIds = async (companyId: string, ids: string[] | null | undefined) => {
    if (!ids) return null;
    const known = new Set((await catalogRows(db, companyId)).map((r) => r.vektorId));
    const bad = ids.filter((x) => !known.has(x));
    if (bad.length) throw new HTTPException(400, { message: `Vektor není v katalogu společnosti: ${bad.join(", ")}` });
    return [...new Set(ids)];
  };

  return (
    new Hono<AppEnv>()
      .use("*", requireModule(db, "sectests"))
      /* ---- katalog vektorů (v1.157, ADR-247) ---- */
      .route("/vektors", tscopixCatalogRoutes(db))
      /* ---- připojení (správce) ---- */
      .get("/connections", requirePerm("sectests:read"), async (c) => c.json(await tscopixDtos(db, ids(c))))
      /* ---- podpis úloh pro sondy (v1.243, ADR-315): jeden klíč instance, soukromá část jen šifrovaně ---- */
      .get("/signing", requirePerm("sectests:read"), async (c) => c.json(await signingDto(db)))
      .post("/signing/keys", requirePerm("admin:settings"), async (c) => {
        const r = await rotateSigningKey(db, appSecret(config), currentUser(c).id);
        await audit(db, { c, user: currentUser(c), action: "sectest.tscopix_signing_key_created", details: { kid: r.kid, retired: r.retired } });
        return c.json(await signingDto(db), 201);
      })
      .post("/signing/disable", requirePerm("admin:settings"), async (c) => {
        const kid = await retireSigningKey(db);
        if (kid) await audit(db, { c, user: currentUser(c), action: "sectest.tscopix_signing_disabled", details: { kid } });
        return c.json(await signingDto(db));
      })
      .delete("/signing/keys/:kid", requirePerm("admin:settings"), async (c) => {
        const kid = c.req.param("kid");
        const r = await removeSigningKey(db, kid);
        if (r === "missing") throw new HTTPException(404, { message: "Klíč nenalezen" });
        if (r === "active") throw new HTTPException(400, { message: "Aktivní klíč nejde odebrat – nejdřív vytvořte nový nebo podepisování vypněte." });
        await audit(db, { c, user: currentUser(c), action: "sectest.tscopix_signing_key_removed", details: { kid } });
        return c.json(await signingDto(db));
      })
      .post("/connections", requirePerm("admin:settings"), zValidator("json", TscopixConnectionInput), async (c) => {
        const i = c.req.valid("json");
        if (!hasPermIn(c, "admin:settings", i.companyId)) throw new HTTPException(404, { message: "Společnost nenalezena" });
        const t = newTscopixToken();
        const [r] = await db
          .insert(connections)
          .values({
            kind: KIND,
            name: i.name,
            enabled: i.enabled,
            companyId: i.companyId,
            config: { url: i.url, insecure: i.insecure, vektorIds: await checkVektorIds(i.companyId, i.vektorIds), tokenHash: t.hash, tokenPrefix: t.prefix },
            secrets: i.controlToken ? { controlToken: encrypt(i.controlToken, appSecret(config)) } : {},
          })
          .returning({ id: connections.id });
        await audit(db, { c, user: currentUser(c), action: "sectest.tscopix_connection_created", entityType: "connection", entityId: r!.id, details: { name: i.name, url: i.url } });
        return c.json({ connection: (await tscopixDtos(db, [i.companyId])).find((x) => x.id === r!.id), token: t.token }, 201);
      })
      .put("/connections/:id", requirePerm("admin:settings"), zValidator("json", TscopixConnectionInput), async (c) => {
        const cur = await connRow(c, c.req.param("id"), "admin:settings");
        const i = c.req.valid("json");
        if (i.companyId !== cur.companyId) throw new HTTPException(400, { message: "Společnost připojení nelze změnit – token je vázaný na ni" });
        await db
          .update(connections)
          .set({
            name: i.name,
            enabled: i.enabled,
            config: { ...cfg(cur), url: i.url, insecure: i.insecure, vektorIds: await checkVektorIds(cur.companyId!, i.vektorIds) },
            secrets: i.controlToken ? { ...cur.secrets, controlToken: encrypt(i.controlToken, appSecret(config)) } : cur.secrets,
            updatedAt: new Date(),
          })
          .where(eq(connections.id, cur.id));
        await audit(db, { c, user: currentUser(c), action: "sectest.tscopix_connection_updated", entityType: "connection", entityId: cur.id, details: { name: i.name, url: i.url, controlToken: i.controlToken ? "změněn" : undefined } });
        return c.json((await tscopixDtos(db, [cur.companyId!])).find((x) => x.id === cur.id));
      })
      .post("/connections/:id/token", requirePerm("admin:settings"), async (c) => {
        const cur = await connRow(c, c.req.param("id"), "admin:settings");
        const t = newTscopixToken();
        await db.update(connections).set({ config: { ...cfg(cur), tokenHash: t.hash, tokenPrefix: t.prefix }, updatedAt: new Date() }).where(eq(connections.id, cur.id));
        await audit(db, { c, user: currentUser(c), action: "sectest.tscopix_token_rotated", entityType: "connection", entityId: cur.id });
        return c.json({ token: t.token });
      })
      .delete("/connections/:id", requirePerm("admin:settings"), async (c) => {
        const cur = await connRow(c, c.req.param("id"), "admin:settings");
        // běhy a nálezy zůstávají (evidence); jen se zruší vazba na připojení
        await db.update(secTestRuns).set({ probeId: null }).where(eq(secTestRuns.probeId, cur.id));
        await db.delete(connections).where(eq(connections.id, cur.id));
        await audit(db, { c, user: currentUser(c), action: "sectest.tscopix_connection_deleted", entityType: "connection", entityId: cur.id, details: { name: cur.name } });
        return c.body(null, 204);
      })
      .get("/submissions", requirePerm("sectests:read"), async (c) => {
        const rows = await db.select().from(tscopixSubmissions).where(inArray(tscopixSubmissions.companyId, ids(c).length ? ids(c) : ["00000000-0000-0000-0000-000000000000"])).orderBy(desc(tscopixSubmissions.createdAt)).limit(100);
        return c.json(rows.map((r) => ({ id: r.id, connectionId: r.connectionId, idempotencyKey: r.idempotencyKey, runId: r.runId, status: r.status, response: r.response, createdAt: r.createdAt.toISOString() })));
      })

      /* ---- běhy ---- */
      /** Předkontrola cílů před spuštěním (v1.241): DNS, výjimky podle IP, cizí infrastruktura, jména z CT bez aktiva. */
      .post("/runs/preflight", requirePerm("sectests:run"), zValidator("json", TscopixPreflightInput), async (c) => {
        const i = c.req.valid("json");
        const conn = await connRow(c, i.connectionId, "sectests:run");
        const [scope] = await db.select().from(secTestScopes).where(eq(secTestScopes.id, i.scopeId));
        if (!scope || scope.companyId !== conn.companyId || !hasPermIn(c, "sectests:run", scope.companyId)) throw new HTTPException(404, { message: "Rozsah testů nenalezen (musí patřit společnosti připojení)" });
        const vek = catalogForConn(conn, await catalogRows(db, conn.companyId!)).vektory.find((v) => v.id === i.vektorId);
        if (!vek) throw new HTTPException(400, { message: `Vektor ${i.vektorId} není v katalogu připojení` });
        const pre = await preflightTargets(db, resolve, scope, vek.steps, i.targets);
        const scopeReasons = Object.fromEntries(i.targets.map((t) => [t, scopeAllows({ targets: scope.targets, exclusions: scope.exclusions }, t)]));
        return c.json({ ...pre, scopeReasons, blocked: pre.blocked || Object.values(scopeReasons).some(Boolean) });
      })
      .post("/runs", requirePerm("sectests:run"), zValidator("json", TscopixRunInput), async (c) => {
        const i = c.req.valid("json");
        const conn = await connRow(c, i.connectionId, "sectests:run");
        if (!conn.enabled) throw new HTTPException(400, { message: "Připojení TscopiX je vypnuté" });
        const [scope] = await db.select().from(secTestScopes).where(eq(secTestScopes.id, i.scopeId));
        if (!scope || scope.companyId !== conn.companyId || !hasPermIn(c, "sectests:run", scope.companyId)) throw new HTTPException(404, { message: "Rozsah testů nenalezen (musí patřit společnosti připojení)" });
        if (!scope.engagementCode || !scope.authorizationRef) throw new HTTPException(400, { message: "Rozsah nemá vyplněné ID engagementu a doklad autorizace (LOA) pro TscopiX" });
        if (scopeStatus(scope) !== "approved") throw new HTTPException(400, { message: "Rozsah není schválený nebo vypršel" });
        const today = new Date().toISOString().slice(0, 10);
        if (today < scope.validFrom) throw new HTTPException(400, { message: `Rozsah platí od ${scope.validFrom}` });
        for (const t of i.targets) {
          const why = scopeAllows({ targets: scope.targets, exclusions: scope.exclusions }, t);
          if (why) throw new HTTPException(400, { message: `${t}: ${why}` });
        }
        const vek = catalogForConn(conn, await catalogRows(db, conn.companyId!)).vektory.find((v) => v.id === i.vektorId);
        if (!vek) throw new HTTPException(400, { message: `Vektor ${i.vektorId} není v katalogu připojení` });
        // v1.241 (ADR-313): výjimky i podle přeložené IP, cizí infrastruktura jen s potvrzením, dnscheck jen na jména
        const pre = await preflightTargets(db, resolve, scope, vek.steps, i.targets);
        for (const x of pre.targets) {
          if (x.hostRequired) throw new HTTPException(400, { message: `${x.target}: vektor obsahuje nástroj, který testuje jen jméno serveru (IP a rozsah adres nejsou dovolené)` });
          if (x.excluded.length) throw new HTTPException(400, { message: `${x.target}: jméno vede na adresu ve výjimkách rozsahu (${x.excluded.join(", ")})` });
        }
        const unconfirmed = pre.foreign.filter((f) => !i.confirmForeign.includes(f.target));
        if (unconfirmed.length || (pre.foreign.length && i.foreignNote.length < 5))
          return c.json({ error: "foreign-infrastructure", message: "Cíl vede přes CNAME na cizí infrastrukturu – potvrďte, že test je dovolený, a uveďte zdůvodnění.", foreign: pre.foreign }, 409);
        const foreignAudit = pre.foreign.length ? { foreign: pre.foreign, foreignNote: i.foreignNote } : {};
        // pull (v1.156, ADR-246): bez adresy control API úlohu vydá CONTIX a sonda si ji vyzvedne sama
        if (!cfg(conn).url) {
          const jobId = `JOB-${randomBytes(8).toString("hex").toUpperCase()}`;
          const [r] = await db
            .insert(secTestRuns)
            .values({ companyId: scope.companyId, scopeId: scope.id, testId: `${TSCOPIX_TEST_ID}:${i.vektorId}`.slice(0, 40), targets: i.targets, source: KIND, externalId: jobId, probeId: conn.id, status: "queued", requestedById: currentUser(c).id, control: { mode: "pull", approvals: {}, cancelRequested: false, vektorVersion: vek.version } })
            .returning({ id: secTestRuns.id });
          await audit(db, { c, user: currentUser(c), action: "sectest.tscopix_job_queued", entityType: "sec_test_run", entityId: r!.id, details: { vektor: i.vektorId, engagement: scope.engagementCode, targets: i.targets.slice(0, 20), job: jobId, connection: conn.name, ...foreignAudit } });
          if (pre.foreign.length) await audit(db, { c, user: currentUser(c), action: "sectest.tscopix_foreign_confirmed", entityType: "sec_test_run", entityId: r!.id, details: { engagement: scope.engagementCode, ...foreignAudit } });
          return c.json((await runDtos(db, eq(secTestRuns.id, r!.id), 1))[0], 201);
        }
        const j = await callTscopix(conn, config, fetchImpl, "/api/v1/runs", { engagementId: scope.engagementCode, authorizationRef: scope.authorizationRef, vektorId: i.vektorId, targets: i.targets });
        const extId = String(j.runId ?? "");
        if (!extId) throw new HTTPException(502, { message: "TscopiX nevrátil ID běhu" });
        const [r] = await db
          .insert(secTestRuns)
          .values({ companyId: scope.companyId, scopeId: scope.id, testId: `${TSCOPIX_TEST_ID}:${i.vektorId}`.slice(0, 40), targets: i.targets, source: KIND, externalId: extId, probeId: conn.id, status: tscopixState(String(j.state ?? "pending")), startedAt: new Date(), requestedById: currentUser(c).id })
          .onConflictDoUpdate({ target: [secTestRuns.companyId, secTestRuns.source, secTestRuns.externalId], set: { status: tscopixState(String(j.state ?? "pending")), updatedAt: new Date() } })
          .returning({ id: secTestRuns.id });
        await audit(db, { c, user: currentUser(c), action: "sectest.tscopix_run_started", entityType: "sec_test_run", entityId: r!.id, details: { vektor: i.vektorId, engagement: scope.engagementCode, targets: i.targets.slice(0, 20), externalId: extId, ...foreignAudit } });
        if (pre.foreign.length) await audit(db, { c, user: currentUser(c), action: "sectest.tscopix_foreign_confirmed", entityType: "sec_test_run", entityId: r!.id, details: { engagement: scope.engagementCode, ...foreignAudit } });
        return c.json((await runDtos(db, eq(secTestRuns.id, r!.id), 1))[0], 201);
      })
      .post("/runs/:id/refresh", requirePerm("sectests:run"), async (c) => {
        const { r, conn } = await runRow(c, c.req.param("id"));
        await refresh(r, conn);
        return c.json((await runDtos(db, eq(secTestRuns.id, r.id), 1))[0]);
      })
      .post("/runs/:id/cancel", requirePerm("sectests:run"), async (c) => {
        const { r, conn } = await runRow(c, c.req.param("id"));
        if (r.status !== "queued" && r.status !== "running") throw new HTTPException(400, { message: "Běh už skončil" });
        if (ctl(r).mode === "pull") {
          const now = new Date();
          // nevyzvednutá úloha se zruší hned, převzatou zastaví sonda (vidí cancelRequested a ohlásí cancelled)
          if (r.status === "queued") await db.update(secTestRuns).set({ status: "cancelled", error: "Zrušeno před převzetím sondou", finishedAt: now, control: { ...ctl(r), cancelRequested: true }, updatedAt: now }).where(eq(secTestRuns.id, r.id));
          else await db.update(secTestRuns).set({ control: { ...ctl(r), cancelRequested: true }, updatedAt: now }).where(eq(secTestRuns.id, r.id));
          await audit(db, { c, user: currentUser(c), action: "sectest.tscopix_run_cancelled", entityType: "sec_test_run", entityId: r.id, details: { job: r.externalId, mode: "pull", dispatched: r.status !== "queued" } });
          return c.json((await runDtos(db, eq(secTestRuns.id, r.id), 1))[0]);
        }
        await callTscopix(conn, config, fetchImpl, `/api/v1/runs/${encodeURIComponent(r.externalId!)}/cancel`, {});
        await audit(db, { c, user: currentUser(c), action: "sectest.tscopix_run_cancelled", entityType: "sec_test_run", entityId: r.id, details: { externalId: r.externalId } });
        await refresh(r, conn).catch(() => undefined);
        return c.json((await runDtos(db, eq(secTestRuns.id, r.id), 1))[0]);
      })
      /** Schválení invazivního kroku (pull, v1.156): rozhoduje kdo smí schvalovat rozsah testů; sonda si rozhodnutí vyzvedne. */
      .post("/runs/:id/approvals/:stepId", requirePerm("sectests:approve"), zValidator("json", TscopixApprovalInput), async (c) => {
        const [r] = await db.select().from(secTestRuns).where(and(eq(secTestRuns.id, c.req.param("id")), eq(secTestRuns.source, KIND)));
        if (!r || !hasPermIn(c, "sectests:approve", r.companyId)) throw new HTTPException(404, { message: "Běh nenalezen" });
        const c0 = ctl(r);
        const stepId = c.req.param("stepId");
        if (r.status !== "running" || c0.state !== "awaiting-approval" || c0.pendingStep?.id !== stepId) throw new HTTPException(409, { message: "Tento krok na schválení nečeká" });
        if (c0.approvals?.[stepId]) throw new HTTPException(409, { message: "O kroku už je rozhodnuto" });
        const i = c.req.valid("json");
        const user = currentUser(c);
        const decision = { approve: i.approve, by: user.displayName, note: i.note || null, at: new Date().toISOString() };
        // push (v1.159): rozhodnutí jde hned do control API TscopiX; uloží se, jen když ho TscopiX přijal
        if (c0.mode !== "pull") {
          const [conn] = r.probeId ? await db.select().from(connections).where(and(eq(connections.id, r.probeId), eq(connections.kind, KIND))) : [];
          if (!conn) throw new HTTPException(409, { message: "Připojení TscopiX k běhu už neexistuje" });
          await callTscopix(conn, config, fetchImpl, `/api/v1/runs/${encodeURIComponent(r.externalId!)}/approvals/${encodeURIComponent(stepId)}`, { approve: i.approve, by: user.displayName, note: i.note ?? "" });
        }
        await db.update(secTestRuns).set({ control: { ...c0, approvals: { ...(c0.approvals ?? {}), [stepId]: decision } }, updatedAt: new Date() }).where(eq(secTestRuns.id, r.id));
        await audit(db, { c, user, action: i.approve ? "sectest.tscopix_step_approved" : "sectest.tscopix_step_rejected", entityType: "sec_test_run", entityId: r.id, details: { job: r.externalId, step: stepId, description: c0.pendingStep.description.slice(0, 300), note: i.note } });
        return c.json((await runDtos(db, eq(secTestRuns.id, r.id), 1))[0]);
      })
  );
}
