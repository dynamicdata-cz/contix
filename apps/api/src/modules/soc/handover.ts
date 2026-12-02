import { SOC_CASE_OPEN, SOC_LABELS, SOC_OPEN_STATUSES, effectiveLevel, extractJson, socSeverity, socSla, type SocHandoverDto, type SocSeverity, type Translate } from "@contix/shared";
import { and, gte, inArray, or } from "drizzle-orm";
import { getCompanies } from "../../auth/scope";
import { getSettings } from "../../auth/service";
import type { Config } from "../../config";
import type { Db } from "../../db/client";
import { alertSuggestions, socCases } from "../../db/schema";
import { clientFor, getAiSettings } from "../ai/service";
import type { FetchLike } from "../discovery/connectors/wazuh";
import { sendSocNotices, type Mailer, type SocNotice, type TeamsPoster } from "../notifications/service";
import { getResponseSettings } from "./response";
import { caseDtos, getSocSettings } from "./service";

/* ============================================================
 * Denní předávka směny SOC (v1.136, ADR-225): za posledních 24 h nové / eskalované / uzavřené alerty,
 * otevřené případy (bez analytika, po lhůtě), nejzávažnější otevřené alerty a doporučené kroky podle pravidel.
 * S AI navíc krátké shrnutí (bez AI se pošle jen přehled). E-mail / Teams jednou denně v nastavenou hodinu.
 * ============================================================ */

const SEV: SocSeverity[] = ["critical", "high", "medium", "low"];
const pragueHour = (d: Date) => Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Europe/Prague" }).format(d)) % 24;
const pragueDay = (d: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" }).format(d);

/** Přehled předávky pro jednu společnost (bez AI). */
export async function buildHandover(db: Db, companyId: string, now = new Date()): Promise<SocHandoverDto> {
  const from = new Date(now.getTime() - 24 * 3600_000);
  const settings = await getSocSettings(db);
  const rows = await db
    .select()
    .from(alertSuggestions)
    .where(and(inArray(alertSuggestions.companyId, [companyId]), or(inArray(alertSuggestions.status, [...SOC_OPEN_STATUSES]), gte(alertSuggestions.decidedAt, from), gte(alertSuggestions.createdAt, from))))
    .limit(5000);
  const sev = (a: (typeof rows)[number]) => socSeverity(effectiveLevel(a.ruleLevel, a.exposure));
  const created = rows.filter((a) => a.createdAt >= from);
  const decided = rows.filter((a) => a.decidedAt && a.decidedAt >= from);
  const open = rows.filter((a) => (SOC_OPEN_STATUSES as readonly string[]).includes(a.status));
  const newBySeverity = Object.fromEntries(SEV.map((s) => [s, created.filter((a) => sev(a) === s).length])) as Record<SocSeverity, number>;
  const openAlertSla = open.map((a) => ({ a, sla: socSla(sev(a), a.createdAt, a.acknowledgedAt, null, settings, now) }));
  const caseRows = await db.select().from(socCases).where(and(inArray(socCases.companyId, [companyId]), or(inArray(socCases.status, [...SOC_CASE_OPEN]), gte(socCases.updatedAt, from))));
  const cases = await caseDtos(db, caseRows, settings, now);
  const openCases = cases.filter((c) => (SOC_CASE_OPEN as readonly string[]).includes(c.status));
  const rank = { critical: 0, high: 1, medium: 2, low: 3 } as const;
  const top = open
    .filter((a) => !a.caseId)
    .sort((x, y) => rank[sev(x)] - rank[sev(y)] || y.lastSeen.getTime() - x.lastSeen.getTime())
    .slice(0, 5)
    .map((a) => ({ id: a.id, title: a.title ?? a.description, severity: sev(a), host: a.agentName, assigned: !!a.assigneeId }));
  const r: SocHandoverDto = {
    companyId,
    from: from.toISOString(),
    to: now.toISOString(),
    newAlerts: created.length,
    newBySeverity,
    escalated: decided.filter((a) => a.status === "accepted").length,
    closedTruePositive: decided.filter((a) => a.status === "dismissed" && a.verdict === "true_positive").length,
    closedFalsePositive: decided.filter((a) => a.status === "dismissed" && (a.verdict === "false_positive" || a.verdict === "benign")).length,
    openAlerts: open.length,
    openAlertsUnassigned: open.filter((a) => !a.assigneeId).length,
    openAlertsBreached: openAlertSla.filter((x) => x.sla.ack === "breached" || x.sla.resolve === "breached").length,
    openCases: openCases.length,
    openCasesUnassigned: openCases.filter((c) => !c.assigneeId).length,
    openCasesBreached: openCases.filter((c) => c.sla.ack === "breached" || c.sla.resolve === "breached").length,
    cases: openCases
      .sort((a, b) => rank[a.severity] - rank[b.severity])
      .slice(0, 5)
      .map((c) => ({ id: c.id, code: c.code, title: c.title, severity: c.severity, assigneeName: c.assigneeName, breached: c.sla.ack === "breached" || c.sla.resolve === "breached" })),
    top,
    steps: [],
    aiSummary: null,
  };
  r.steps = handoverSteps(r);
  return r;
}

/** Doporučené kroky podle pravidel (klíče i18n s parametry) – fungují bez AI. */
export function handoverSteps(r: Pick<SocHandoverDto, "openAlertsBreached" | "openCasesBreached" | "openCasesUnassigned" | "openAlertsUnassigned" | "top" | "newBySeverity" | "openAlerts">): { key: string; params?: Record<string, string | number> }[] {
  const s: { key: string; params?: Record<string, string | number> }[] = [];
  if (r.openCasesBreached) s.push({ key: "srv.handover.step.casesBreached", params: { n: r.openCasesBreached } });
  if (r.openAlertsBreached) s.push({ key: "srv.handover.step.alertsBreached", params: { n: r.openAlertsBreached } });
  const crit = r.top.filter((a) => (a.severity === "critical" || a.severity === "high") && !a.assigned).length;
  if (crit) s.push({ key: "srv.handover.step.assignCritical", params: { n: crit } });
  if (r.openCasesUnassigned) s.push({ key: "srv.handover.step.casesUnassigned", params: { n: r.openCasesUnassigned } });
  if (r.openAlertsUnassigned >= 10) s.push({ key: "srv.handover.step.grouping", params: { n: r.openAlertsUnassigned } });
  if (!s.length) s.push({ key: r.openAlerts ? "srv.handover.step.continue" : "srv.handover.step.calm" });
  return s;
}

/** Krátké shrnutí předávky modelem AI (český text); chyba modelu = bez shrnutí. */
export async function aiHandoverSummary(db: Db, config: Config, r: SocHandoverDto, fetchImpl?: FetchLike): Promise<string | null> {
  const ai = await getAiSettings(db);
  if (!ai.enabled) return null;
  try {
    const data = { ...r, steps: undefined, aiSummary: undefined, companyId: undefined, top: r.top.map((a) => ({ title: a.title, severity: a.severity, host: a.host, assigned: a.assigned })), cases: r.cases.map((c) => ({ code: c.code, title: c.title, severity: c.severity, breached: c.breached, assigned: !!c.assigneeName })) };
    const res = await clientFor(ai, config, fetchImpl, "analysis").chat([
      { role: "system", content: "Jsi vedoucí směny bezpečnostního dohledu (SOC). Píšeš česky, věcně, bez spekulací a bez jmen osob. Odpovídáš jen JSON." },
      { role: "user", content: `Napiš předávku směny SOC za posledních 24 hodin – 3 až 5 vět: co se dělo, na co si má další směna dát pozor a co udělat jako první. Vycházej jen z údajů.\nSchéma: {"summary": "…"}\nÚdaje (JSON):\n${JSON.stringify(data)}` },
    ]);
    const j = extractJson(res.text) as { summary?: unknown } | null;
    const t = typeof j?.summary === "string" ? j.summary : res.text;
    const clean = t.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    return clean ? clean.slice(0, 2000) : null;
  } catch {
    return null;
  }
}

/** Řádky zprávy v jazyce příjemce. */
export function handoverLines(r: SocHandoverDto, t: Translate): string[] {
  const n = r.newBySeverity;
  return [
    ...(r.aiSummary ? [t("srv.handover.ai", { text: r.aiSummary }), ""] : []),
    t("srv.handover.new", { n: r.newAlerts, c: n.critical, h: n.high, m: n.medium, l: n.low }),
    t("srv.handover.decided", { esc: r.escalated, tp: r.closedTruePositive, fp: r.closedFalsePositive }),
    t("srv.handover.openAlerts", { n: r.openAlerts, un: r.openAlertsUnassigned, br: r.openAlertsBreached }),
    t("srv.handover.openCases", { n: r.openCases, un: r.openCasesUnassigned, br: r.openCasesBreached }),
    ...(r.cases.length ? ["", t("srv.handover.casesHead"), ...r.cases.map((c) => `• ${c.code} ${c.title} – ${t.lbl(SOC_LABELS.severity[c.severity])}${c.assigneeName ? ` (${c.assigneeName})` : ` (${t("srv.handover.unassigned")})`}${c.breached ? ` – ${t("srv.handover.breached")}` : ""}`)] : []),
    ...(r.top.length ? ["", t("srv.handover.topHead"), ...r.top.map((a) => `• ${a.title} – ${t.lbl(SOC_LABELS.severity[a.severity])}${a.host ? `, ${a.host}` : ""}${a.assigned ? "" : ` (${t("srv.handover.unassigned")})`}`)] : []),
    "",
    t("srv.handover.stepsHead"),
    ...r.steps.map((s) => `• ${t.dyn(s.key, s.key, s.params)}`),
  ];
}

/**
 * Plánovač: v nastavenou hodinu (Europe/Prague) jednou denně pošle předávku každé aktivní společnosti,
 * kde se za 24 h něco dělo nebo jsou otevřené alerty / případy. Duplicitu hlídá notification_log (klíč s datem).
 */
export async function maybeSendHandover(d: { db: Db; config: Config; mailer?: Mailer; teams?: TeamsPoster; fetchImpl?: FetchLike }, now = new Date(), force = false, onlyCompany?: string) {
  const { db } = d;
  const s = await getResponseSettings(db);
  const out = { sent: 0, emails: 0, teams: 0, errors: [] as string[] };
  if (!force && (s.handoverHour === null || pragueHour(now) < s.handoverHour)) return out;
  if (!((await getSettings(db)).enabledModules as string[]).includes("soc")) return out;
  const day = pragueDay(now);
  const cos = (await getCompanies(db)).filter((c) => c.active && (!onlyCompany || c.id === onlyCompany));
  const notices: SocNotice[] = [];
  for (const co of cos) {
    const r = await buildHandover(db, co.id, now);
    if (!r.newAlerts && !r.openAlerts && !r.openCases && !r.escalated) continue;
    if (s.handoverAi) r.aiSummary = await aiHandoverSummary(db, d.config, r, d.fetchImpl);
    notices.push({
      key: `soc_handover:${co.id}:${day}${force ? `:${now.getTime()}` : ""}`,
      companyId: co.id,
      perm: "soc:read",
      link: "/soc?tab=cases",
      subjectPrefix: "[CONTIX SOC]",
      title: (t) => t("srv.handover.title", { company: co.name, day }),
      lines: (t) => handoverLines(r, t),
    });
  }
  out.sent = notices.length;
  const res = await sendSocNotices(d, notices);
  return { ...out, emails: res.emails, teams: res.teams, errors: res.errors };
}
