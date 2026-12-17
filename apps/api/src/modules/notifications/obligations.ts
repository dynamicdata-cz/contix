import type { Config } from "../../config";
import { pendingApprovalsFor } from "../access/routes";
import { guideStepObligations } from "../guides/routes";
import { pendingCertificationsFor } from "../access/review";
import { projectGateItems } from "../projects/routes";
import { projectWorkItems } from "../projects/team";
import { certExpiryItems } from "../assets/certificates";
import { auditRequestItems } from "../audits/requests";
import { policyEffectiveCompanies, daysOverdue, mapProblems, PHYSICAL_CONTROL_LABELS, ROOT_COMPANY_ID, EXCEPTION_LABELS, EXCEPTION_LEAD_DAYS, OBLIGATION_LABELS, type ExceptionDto, type Translate, POLICY_WORKFLOW_ACTIONS, urgencyOf, type ObligationItem, type ObligationKind, triggerDue, RISK_TRIGGER_LABELS, RISK_KRI_FREQ_DAYS, exerciseCode, requestCode } from "@contix/shared";
import { locationsOf } from "../premises/service";
import { qualificationOf, suppliersWithRequirements } from "../suppliers/qualification";
import { vulnRemediationItems } from "../vulnerabilities/remediation";
import { escalationChain, escalationLevel, orgSnapshot, positionOfUser } from "../org/hierarchy";
import { nukibDataReportItems, nukibMeasuresItems, nukibNoticeItems } from "../regulation/registration";
import { and, eq, inArray, isNotNull, isNull, ne, notInArray, sql } from "drizzle-orm";
import { getCompanies, riskPolicies } from "../../auth/scope";
import { activityNextReview } from "../gdpr/routes";
import { aiNextReview } from "../aiact/routes";
import { reportDto } from "../cra/routes";
import { getSettings } from "../../auth/service";
import type { Db } from "../../db/client";
import { infoFeedItems, infoItemReviews, accessReviewItems, accessReviews, legalActs, legalChanges, legalReviews, legalTasks, legalVersions, assessmentCycles, policies, policyEvents, policyVersions, policyCompanies, policyCompanyAdoptions, orgUnits, trainingCourses, auditFindings, audits, changes, continuityPlans, incidents, planTests, positionHolders, positions, risks, riskKris, riskTreatmentActions, supplierContracts, suppliers, controlTests, controls, evidence, processingActivities, dpias, aiSystems, craProducts, craReports, supplierQuestionnaires, supplierReports, tasks, exercises, users, secTestFindings, assets, personCertificates } from "../../db/schema";
import { certDtos } from "../awareness/certificates";
import { loadAudits, loadFindings } from "../audits/routes";
import { cycleStatus } from "../cycles/routes";
import { wombatObligationItems } from "../suppliers/wombat";
import { loadCourses } from "../awareness/routes";
import { loadIncidents } from "../incidents/routes";
import { loadChanges, reviewStatus } from "../isms/routes";
import { loadPolicies } from "../policies/routes";
import { policyInCompanies } from "../policies/sharing";
import { retentionFor } from "../policies/dms";
import { loadActions } from "../risks/routes";
import { riskBaseline, riskTriggers } from "../risks/triggers";
import { loadExceptions } from "../exceptions/service";
import { CS_T } from "../i18n/service";
import { socSlaItems } from "../soc/service";
import { registerEntriesOf } from "../registers/routes";
import { annexGapsByCompany } from "../awareness/routes";
import { REGISTER_KINDS, REGISTER_LINKS, REGISTER_SPEC, committeeNextDue, openMeetingActions } from "@contix/shared";

/* ============================================================
 * Sběr povinností s termíny z celé evidence. Nic se nepersistuje –
 * stejně jako lhůty incidentů se vše počítá z aktuálních dat.
 * ============================================================ */

const addMonths = (d: string, m: number) => {
  const x = new Date(d);
  x.setUTCMonth(x.getUTCMonth() + m);
  return x.toISOString().slice(0, 10);
};

export interface CollectOptions {
  companyIds: string[];
  leadDays: number;
  now?: Date;
  /** Jen tyto druhy (podle zapnutých modulů / oprávnění). */
  kinds?: Set<ObligationKind>;
  /** Zahrnout i položky s termínem „později“ (pro přehled v aplikaci). */
  includeLater?: boolean;
  /** Jazyk textů (titulky, podrobnosti); výchozí čeština. */
  t?: Translate;
  /** Konfigurace – potřebná pro stav zdrojů dat (`data_source`, v1.88); bez ní se druh vynechá. */
  config?: Config;
}

/** Druhy povinností podle zapnutých modulů. */
const kindsMods = new WeakMap<Set<ObligationKind>, Set<string>>();
export function kindsForModules(enabled: string[]): Set<ObligationKind> {
  const m = new Set(enabled);
  const k = new Set<ObligationKind>();
  if (m.has("incidents")) k.add("incident_report");
  // další krok průvodců (v1.44, ADR-141) – moduly hlídá `guideStepObligations`
  k.add("guide_step");
  // ohlášení regulované služby a změn údajů NÚKIB (v1.63, ADR-157)
  k.add("nukib_notice");
  if (m.has("risks")) k.add("risk_action").add("risk_review").add("risk_trigger");
  if (m.has("audits")) k.add("finding").add("audit").add("audit_request");
  if (m.has("isms")) k.add("isms_review").add("change").add("committee_meeting");
  if (m.has("soc")) k.add("rule_review");
  if (m.has("assets")) k.add("key_rotation");
  if (m.has("identity")) k.add("remote_access");
  if (m.has("policies")) k.add("policy_review").add("doc_approval").add("doc_retention").add("policy_adoption");
  if (m.has("continuity")) k.add("plan_test").add("exercise");
  if (m.has("assets")) k.add("cert_expiry").add("premise_revision");
  if (m.has("suppliers")) k.add("contract").add("supplier_questionnaire").add("supplier_report").add("supplier_qualification").add("supplier_access");
  if (m.has("risks") || m.has("continuity")) k.add("assessment_cycle");
  if (m.has("controls")) k.add("control_test").add("evidence_expiry");
  if (m.has("awareness")) k.add("person_cert").add("awareness_topics");
  if (m.has("gdpr")) k.add("processing_review");
  if (m.has("aiact")) k.add("ai_review");
  if (m.has("cra")) k.add("cra_report").add("cra_support");
  if (m.has("identity")) k.add("access_review");
  if (m.has("access")) k.add("access_approval").add("access_certification");
  if (m.has("projects")) k.add("project_gate").add("project_task").add("project_change");
  if (m.has("legislation")) k.add("legal_review").add("legal_task").add("info_assessment");
  if (m.has("identity") || m.has("vulnerabilities") || m.has("soc")) k.add("exception_expiry");
  if (m.has("soc")) k.add("soc_sla");
  if (m.has("vulnerabilities")) k.add("vuln_remediation");
  k.add("task");
  if (m.has("assets") || m.has("soc") || m.has("vulnerabilities")) k.add("data_source");
  kindsMods.set(k, m);
  return k;
}

/** Výjimky s termínem: nálezy identit a SoD (modul identity), zranitelnosti (modul vulnerabilities). */
function exceptionScope(kinds: Set<ObligationKind> | undefined, ids: string[]) {
  const mods = (kinds && kindsMods.get(kinds)) ?? new Set(["identity", "vulnerabilities", "soc"]);
  return { identity_finding: mods.has("identity") ? ids : [], sod_violation: mods.has("identity") ? ids : [], vulnerability: mods.has("vulnerabilities") ? ids : [], soc_suppression: mods.has("soc") ? ids : [], sectest_finding: mods.has("sectests") ? ids : [], host_finding: mods.has("assets") ? ids : [] };
}
const exceptionObligation = (e: ExceptionDto, t: Translate = CS_T): Omit<ObligationItem, "urgency"> => ({
  key: `exception_expiry:${e.key}`,
  kind: "exception_expiry",
  title: e.title,
  detail: `${t.lbl(EXCEPTION_LABELS.kind[e.kind])}${e.reason ? ` · ${e.reason.slice(0, 120)}` : ""}`,
  companyId: e.companyId,
  due: e.until,
  link: e.link,
  ownerPositionId: null,
  ownerName: null,
});

export async function collectObligations(db: Db, o: CollectOptions): Promise<ObligationItem[]> {
  const now = o.now ?? new Date();
  const t = o.t ?? CS_T;
  const ids = o.companyIds.length ? o.companyIds : ["00000000-0000-0000-0000-000000000000"];
  const want = (k: ObligationKind) => !o.kinds || o.kinds.has(k);
  const out: ObligationItem[] = [];
  const push = (x: Omit<ObligationItem, "urgency"> & { urgency?: ObligationItem["urgency"] }) => {
    const urgency = x.urgency ?? urgencyOf(x.due, o.leadDays, now);
    if (!o.includeLater && urgency === "later") return;
    out.push({ ...x, urgency });
  };
  const posNames = new Map((await db.select({ id: positions.id, name: positions.name }).from(positions)).map((p) => [p.id, p.name]));
  const owner = (id: string | null | undefined) => ({ ownerPositionId: id ?? null, ownerName: id ? (posNames.get(id) ?? null) : null });

  // incidenty – nejbližší lhůta hlášení (24 h / 72 h / 30 dnů)
  if (want("incident_report")) {
    const list = await loadIncidents(db, and(inArray(incidents.companyId, ids), notInArray(incidents.status, ["closed"])));
    const rows = await db.select({ id: incidents.id, owner: incidents.ownerPositionId }).from(incidents).where(inArray(incidents.companyId, ids));
    const ownerOf = new Map(rows.map((r) => [r.id, r.owner]));
    for (const i of list) {
      const d = i.nextDeadline;
      if (!d?.due || d.submittedAt) continue;
      push({
        key: `incident_report:${i.id}:${d.type}`,
        kind: "incident_report",
        title: `${t.lbl(d.label)} – ${i.code ? `${i.code} ` : ""}${i.title}`,
        detail: d.legal,
        companyId: i.companyId,
        due: d.due,
        link: `/incidents/${i.id}`,
        ...owner(ownerOf.get(i.id)),
      });
    }
  }

  // akce plánu zvládání rizik
  if (want("risk_action")) {
    const pol = await riskPolicies(db, await getSettings(db));
    const acts = await loadActions(db, pol, and(inArray(risks.companyId, ids), inArray(riskTreatmentActions.status, ["planned", "in_progress"]), isNotNull(riskTreatmentActions.dueDate)));
    const co = new Map((await db.select({ id: risks.id, c: risks.companyId }).from(risks).where(inArray(risks.companyId, ids))).map((r) => [r.id, r.c]));
    for (const a of acts)
      push({
        key: `risk_action:${a.id}`,
        kind: "risk_action",
        title: a.title,
        detail: t("srv.obl.riskDetail", { name: `${a.riskCode ? `${a.riskCode} ` : ""}${a.riskName}` }),
        companyId: co.get(a.riskId)!,
        due: a.dueDate,
        link: `/risks/${a.riskId}`,
        ...owner(a.ownerPositionId),
      });
  }

  // pravidelné přehodnocení rizik (§ 8 odst. 1 písm. c)
  if (want("risk_review")) {
    const pol = await riskPolicies(db, await getSettings(db));
    const rs = await db.select().from(risks).where(and(inArray(risks.companyId, ids), ne(risks.status, "closed"), isNotNull(risks.assessedAt)));
    for (const r of rs) {
      const months = pol.get(r.companyId)?.reviewMonths ?? 12;
      // potvrzení beze změny (ADR-058) se počítá jako pravidelné hodnocení
      const last = riskBaseline(r).toISOString().slice(0, 10);
      push({
        key: `risk_review:${r.id}`,
        kind: "risk_review",
        title: t("srv.obl.reassessRisk", { name: `${r.code ? `${r.code} ` : ""}${r.name}` }),
        detail: t("srv.obl.lastAssessed", { date: last }),
        companyId: r.companyId,
        due: addMonths(last, months),
        link: `/risks/${r.id}`,
        ...owner(r.ownerPositionId),
      });
    }
  }

  // zdroje dat (v1.88, ADR-183): uzly mapy propojení ve stavu chyba / varování – agent, koncentrátor, sběrač, Wazuh,
  // konektory, nespárované servery. Systémová věc → položka kořenové společnosti (bezpečnostní tým, správci).
  if (want("data_source") && o.config && ids.includes(ROOT_COMPANY_ID)) {
    const { loadIntegrationMap } = await import("../integrations/routes");
    const map = await loadIntegrationMap(db, o.config, { admin: true, scope: null }).catch(() => null);
    const today = now.toISOString().slice(0, 10);
    for (const n of map ? mapProblems(map) : []) {
      const reasons = n.reasons.filter((r) => r.level === "error" || r.level === "warn");
      if (!reasons.length) continue;
      push({
        key: `data_source:${n.id}:${n.status}`,
        kind: "data_source",
        title: t("srv.obl.dataSource", { name: n.title }),
        detail: reasons.map((r) => t.dyn(`imap.r.${r.code}`, r.code, (r.params ?? {}) as never)).join(" · ").slice(0, 400),
        companyId: ROOT_COMPANY_ID,
        due: today,
        urgency: n.status === "error" ? "overdue" : "today",
        link: "/discovery/map",
        ownerPositionId: null,
        ownerName: null,
      });
    }
  }

  // měření ukazatelů rizik (v1.175, ADR-262): ruční ukazatel bez hodnoty za periodu → vlastník rizika
  if (want("kri_measure")) {
    const ks = await db
      .select({ k: riskKris, riskId: risks.id, code: risks.code, rname: risks.name, companyId: risks.companyId, ownerPositionId: risks.ownerPositionId, last: sql<string | null>`(select max(v.measured_at)::text from risk_kri_values v where v.kri_id = ${riskKris.id})` })
      .from(riskKris)
      .innerJoin(risks, eq(risks.id, riskKris.riskId))
      .where(and(inArray(risks.companyId, ids), ne(risks.status, "closed"), eq(riskKris.source, "manual")));
    for (const x of ks) {
      const from = x.last ?? x.k.createdAt.toISOString().slice(0, 10);
      const due = new Date(Date.parse(`${from}T00:00:00Z`) + RISK_KRI_FREQ_DAYS[x.k.frequency] * 86_400_000).toISOString().slice(0, 10);
      push({
        key: `kri_measure:${x.k.id}:${from}`,
        kind: "kri_measure",
        title: t("srv.obl.kriMeasure", { name: x.k.name }),
        detail: t("srv.obl.riskDetail", { name: `${x.code ? `${x.code} ` : ""}${x.rname}` }),
        companyId: x.companyId,
        due,
        link: `/risks/${x.riskId}?tab=kri`,
        ...owner(x.ownerPositionId),
      });
    }
  }

  // podněty k přehodnocení rizika – incidenty, zjištění, změny, SOC, zranitelnosti… (ADR-058)
  if (want("risk_trigger")) {
    const rs = await db.select({ id: risks.id, code: risks.code, name: risks.name, companyId: risks.companyId, ownerPositionId: risks.ownerPositionId }).from(risks).where(and(inArray(risks.companyId, ids), ne(risks.status, "closed")));
    const trig = await riskTriggers(db, rs.map((r) => r.id), now);
    for (const r of rs) {
      const l = trig.get(r.id);
      if (!l?.length) continue;
      push({
        key: `risk_trigger:${r.id}`,
        kind: "risk_trigger",
        title: t("srv.obl.riskTrigger", { name: `${r.code ? `${r.code} ` : ""}${r.name}` }),
        detail: t("srv.obl.riskTriggerDetail", { n: l.length, kinds: [...new Set(l.map((x) => t.lbl(RISK_TRIGGER_LABELS.kind[x.kind])))].join(", ") }),
        companyId: r.companyId,
        due: triggerDue(l),
        link: `/risks/${r.id}`,
        ...owner(r.ownerPositionId),
      });
    }
  }

  // plánovaná cvičení (ADR-066)
  if (want("exercise")) {
    const ex = await db.select().from(exercises).where(and(inArray(exercises.companyId, ids), inArray(exercises.status, ["planned", "running"]), isNotNull(exercises.plannedAt)));
    for (const e of ex)
      push({
        key: `exercise:${e.id}`,
        kind: "exercise",
        title: t("srv.obl.exercise", { name: `${exerciseCode(e.seq)} ${e.title}` }),
        detail: t(e.status === "running" ? "srv.obl.exerciseRunning" : "srv.obl.exercisePlanned"),
        companyId: e.companyId,
        due: e.plannedAt,
        link: `/continuity/exercises/${e.id}`,
        ...owner(e.facilitatorPositionId),
      });
  }

  // certifikáty před vypršením (ADR-070)
  if (want("cert_expiry")) {
    const warn = (await getSettings(db)).tlsPolicy.warnDays;
    for (const e of await certExpiryItems(db, ids, Math.max(warn, o.leadDays)))
      push({
        key: `cert_expiry:${e.id}`,
        kind: "cert_expiry",
        title: t("srv.obl.certExpiry", { host: `${e.host}:${e.port}` }),
        detail: t("srv.obl.certExpiryDetail"),
        companyId: e.companyId,
        due: e.notAfter!.toISOString().slice(0, 10),
        link: "/assets/certificates",
        ...owner(null),
      });
  }

  // požadavky na podklady pro audit (ADR-071) – vlastník požadavku
  if (want("audit_request")) {
    for (const r of await auditRequestItems(db, ids))
      if (r.dueDate)
        push({
          key: `audit_request:${r.id}`,
          kind: "audit_request",
          title: t("srv.obl.auditRequest", { code: requestCode(r.seq), title: r.title }),
          detail: t(r.status === "returned" ? "srv.obl.auditRequestReturned" : "srv.obl.auditRequestOpen", { audit: r.auditTitle }),
          companyId: r.companyId,
          due: r.dueDate,
          link: `/audits/${r.auditId}`,
          ...owner(r.ownerPositionId),
        });
  }

  // nápravná opatření z auditů
  if (want("finding")) {
    const fs = await loadFindings(db, and(inArray(audits.companyId, ids), inArray(auditFindings.status, ["open", "in_progress"]), isNotNull(auditFindings.dueDate)));
    const co = new Map((await db.select({ id: audits.id, c: audits.companyId }).from(audits).where(inArray(audits.companyId, ids))).map((a) => [a.id, a.c]));
    for (const f of fs)
      push({
        key: `finding:${f.id}`,
        kind: "finding",
        title: `${f.code ? `${f.code} ` : ""}${f.title}`,
        detail: t("srv.obl.auditDetail", { name: f.auditCode ?? f.auditTitle }),
        companyId: co.get(f.auditId)!,
        due: f.dueDate,
        link: `/audits/${f.auditId}`,
        ...owner(f.ownerPositionId),
      });
  }

  // plánované audity
  if (want("audit")) {
    const as = await loadAudits(db, and(inArray(audits.companyId, ids), eq(audits.status, "planned")));
    for (const a of as)
      if (a.plannedStart)
        push({
          key: `audit:${a.id}`,
          kind: "audit",
          title: `${a.code ? `${a.code} ` : ""}${a.title}`,
          detail: t("srv.obl.auditStart"),
          companyId: a.companyId,
          due: a.plannedStart,
          link: `/audits/${a.id}`,
          ...owner(a._row.auditorPositionId),
        });
  }

  // přezkoumání ISMS (1× ročně)
  if (want("isms_review"))
    for (const id of o.companyIds) {
      const s = await reviewStatus(db, id);
      push({
        key: `isms_review:${id}`,
        kind: "isms_review",
        title: t("srv.obl.ismsReview"),
        detail: s.lastReview ? t("srv.obl.lastApproved", { date: s.lastReview.approvedAt.slice(0, 10) }) : t("srv.obl.neverDone"),
        companyId: id,
        due: s.nextReviewDue,
        urgency: s.lastReview ? undefined : "overdue",
        link: "/isms",
        ...owner(null),
      });
    }

  // významné změny před plánovaným nasazením s nesplněnými kroky § 11
  if (want("change")) {
    const cs = await loadChanges(db, and(inArray(changes.companyId, ids), notInArray(changes.status, ["closed", "rejected", "rolled_back", "implemented"])));
    for (const ch of cs)
      if (ch.significant && ch.plannedAt && ch.gaps.length)
        push({
          key: `change:${ch.id}`,
          kind: "change",
          title: `${ch.code ? `${ch.code} ` : ""}${ch.title}`,
          detail: t.lbl(ch.gaps[0] ?? null),
          companyId: ch.companyId,
          due: ch.plannedAt,
          link: `/isms/changes/${ch.id}`,
          ...owner(ch._row.ownerPositionId),
        });
  }

  // přezkum bezpečnostní dokumentace (§ 6 odst. 3)
  if (want("policy_review")) {
    const ps = await loadPolicies(db, and(inArray(policies.companyId, ids), ne(policies.status, "retired")), { withAck: false });
    for (const p of ps)
      if (p.item.nextReviewDue || !p.item.currentVersion)
        push({
          key: `policy_review:${p.item.id}`,
          kind: "policy_review",
          title: `${p.item.code ? `${p.item.code} ` : ""}${p.item.title}`,
          detail: p.item.currentVersion ? t("srv.obl.currentVersion", { version: p.item.currentVersion }) : t("srv.obl.noApprovedVersion"),
          companyId: p.item.companyId,
          due: p.item.nextReviewDue,
          urgency: p.item.currentVersion ? undefined : "soon",
          link: `/policies/${p.item.id}`,
          ...owner(p.item.ownerPositionId),
        });
  }

  // dokumenty v oběhu: věcná kontrola (vlastník procesu), schválení (schvalovatel), vrácené k přepracování (gestor)
  if (want("doc_approval")) {
    const rows = await db
      .select({ v: policyVersions, p: policies })
      .from(policyVersions)
      .innerJoin(policies, eq(policies.id, policyVersions.policyId))
      .where(and(inArray(policies.companyId, ids), inArray(policyVersions.status, ["draft", "review", "approval"])));
    // poslední akce ve workflow každé verze (vrácená verze čeká na gestora)
    const lastAction = new Map<string, string>();
    if (rows.length)
      for (const e of await db
        .select({ versionId: policyEvents.versionId, action: policyEvents.action })
        .from(policyEvents)
        .where(and(inArray(policyEvents.versionId, rows.map((r) => r.v.id)), inArray(policyEvents.action, [...POLICY_WORKFLOW_ACTIONS])))
        .orderBy(policyEvents.at))
        lastAction.set(e.versionId, e.action);
    for (const { v, p } of rows) {
      const name = t("srv.obl.docVersion", { name: `${p.code ? `${p.code} ` : ""}${p.title}`, version: v.version });
      const sent = v.submittedAt ? v.submittedAt.toISOString().slice(0, 10) : null;
      if (v.status === "review")
        push({ key: `doc_approval:${v.id}:review`, kind: "doc_approval", title: name, detail: t("srv.obl.docReview"), companyId: p.companyId, due: sent, urgency: "soon", link: `/policies/${p.id}`, ...owner(p.reviewerPositionId) });
      else if (v.status === "approval")
        push({ key: `doc_approval:${v.id}:approval`, kind: "doc_approval", title: name, detail: t("srv.obl.docApproval"), companyId: p.companyId, due: sent, urgency: "soon", link: `/policies/${p.id}`, ...owner(p.approverPositionId) });
      else if (lastAction.get(v.id) === "return")
        push({ key: `doc_approval:${v.id}:returned`, kind: "doc_approval", title: name, detail: t("srv.obl.docReturned"), companyId: p.companyId, due: null, urgency: "soon", link: `/policies/${p.id}`, ...owner(p.ownerPositionId) });
    }
  }

  // dokumenty skupiny platné ve společnosti bez zaevidovaného přijetí nebo s přijetím starší verze (ADR-283, fáze 4)
  // jedna položka za společnost pro manažera kybernetické bezpečnosti té společnosti
  if (want("policy_adoption")) {
    const cos = await getCompanies(db);
    const shared = await db.select().from(policies).where(and(await policyInCompanies(db, ids), eq(policies.status, "active"), isNull(policies.disposedAt)));
    const foreign = shared.filter((p) => !ids.includes(p.companyId) || ids.length > 1);
    if (foreign.length) {
      const pids = foreign.map((p) => p.id);
      const [rows, adopted, current] = await Promise.all([
        db.select({ p: policyCompanies.policyId, c: policyCompanies.companyId }).from(policyCompanies).where(inArray(policyCompanies.policyId, pids)),
        db.select().from(policyCompanyAdoptions).where(inArray(policyCompanyAdoptions.policyId, pids)),
        db.select({ id: policyVersions.id, policyId: policyVersions.policyId }).from(policyVersions).where(and(inArray(policyVersions.policyId, pids), eq(policyVersions.status, "approved"))),
      ]);
      const mgr = await db
        .select({ id: positions.id, companyId: orgUnits.companyId })
        .from(positions)
        .innerJoin(orgUnits, eq(orgUnits.id, positions.orgUnitId))
        .where(sql`${positions.securityRoles} && array['Manažer kybernetické bezpečnosti']::text[]`)
        .orderBy(positions.name);
      const pending = new Map<string, string[]>();
      for (const p of foreign) {
        const eff = policyEffectiveCompanies(cos, p, rows.filter((r) => r.p === p.id).map((r) => r.c));
        const cur = current.find((v) => v.policyId === p.id)?.id;
        for (const x of eff) {
          if (!ids.includes(x)) continue;
          const a = adopted.find((r) => r.policyId === p.id && r.companyId === x);
          if (a && (!a.adoptedVersionId || a.adoptedVersionId === cur)) continue;
          pending.set(x, [...(pending.get(x) ?? []), p.code ?? p.title]);
        }
      }
      for (const [x, codes] of pending)
        push({
          key: `policy_adoption:${x}`,
          kind: "policy_adoption",
          title: t("srv.obl.adoptionTitle", { n: codes.length }),
          detail: codes.slice(0, 6).join(", ") + (codes.length > 6 ? "…" : ""),
          companyId: x,
          due: null,
          urgency: "soon",
          link: "/policies",
          ...owner(mgr.find((m) => m.companyId === x)?.id),
        });
    }
  }

  // skartační lhůty zrušených dokumentů (gestor / správce dokumentace) – připomíná se před uplynutím lhůty
  if (want("doc_retention")) {
    const rows = await db.select().from(policies).where(and(inArray(policies.companyId, ids), eq(policies.status, "retired"), isNull(policies.disposedAt)));
    for (const p of rows) {
      const r = retentionFor(p);
      if (!r.dueAt) continue;
      push({
        key: `doc_retention:${p.id}`,
        kind: "doc_retention",
        title: `${p.code ? `${p.code} ` : ""}${p.title}`,
        detail: t(r.mark === "A" ? "srv.obl.retentionArchive" : r.mark === "V" ? "srv.obl.retentionSelect" : "srv.obl.retentionShred", { mark: r.mark, years: r.years }),
        companyId: p.companyId,
        due: r.dueAt,
        link: `/policies/${p.id}`,
        ...owner(p.ownerPositionId),
      });
    }
  }

  // přezkum přístupů – jedna povinnost na kampaň a funkční místo recenzenta s nerozhodnutými položkami
  if (want("access_review")) {
    const rows = await db
      .select({ id: accessReviews.id, name: accessReviews.name, companyId: accessReviews.companyId, due: accessReviews.dueDate, pos: accessReviewItems.reviewerPositionId, n: sql<number>`count(*)::int` })
      .from(accessReviewItems)
      .innerJoin(accessReviews, eq(accessReviews.id, accessReviewItems.reviewId))
      .where(and(inArray(accessReviews.companyId, ids), eq(accessReviews.status, "active"), eq(accessReviewItems.decision, "pending")))
      .groupBy(accessReviews.id, accessReviews.name, accessReviews.companyId, accessReviews.dueDate, accessReviewItems.reviewerPositionId);
    for (const r of rows)
      push({
        key: `access_review:${r.id}:${r.pos ?? "none"}`,
        kind: "access_review",
        title: r.name,
        detail: t("srv.obl.accessReview", { n: r.n }),
        companyId: r.companyId,
        due: r.due,
        link: `/identity/reviews/${r.id}`,
        ...owner(r.pos),
      });
  }

  // legislativa – posouzení dopadu nových znění a úkoly z nich
  if (want("legal_review")) {
    const rows = await db
      .select({ id: legalReviews.id, companyId: legalReviews.companyId, due: legalReviews.dueDate, pos: legalReviews.ownerPositionId, code: legalActs.code, to: legalVersions.versionKey })
      .from(legalReviews)
      .innerJoin(legalChanges, eq(legalChanges.id, legalReviews.changeId))
      .innerJoin(legalActs, eq(legalActs.id, legalChanges.actId))
      .innerJoin(legalVersions, eq(legalVersions.id, legalChanges.toVersionId))
      .where(and(inArray(legalReviews.companyId, ids), inArray(legalReviews.status, ["new", "in_review"])));
    for (const r of rows)
      push({
        key: `legal_review:${r.id}`,
        kind: "legal_review",
        title: t("srv.obl.legalChange", { code: r.code }),
        detail: t("srv.obl.legalReview", { version: r.to }),
        companyId: r.companyId,
        due: r.due,
        link: `/legislation/reviews/${r.id}`,
        ...owner(r.pos),
      });
  }
  if (want("legal_task")) {
    const rows = await db.select().from(legalTasks).where(and(inArray(legalTasks.companyId, ids), eq(legalTasks.status, "open")));
    for (const lt of rows)
      push({
        key: `legal_task:${lt.id}`,
        kind: "legal_task",
        title: lt.title,
        detail: t("srv.obl.legalTask"),
        companyId: lt.companyId,
        due: lt.dueDate,
        link: lt.reviewId ? `/legislation/reviews/${lt.reviewId}` : "/legislation",
        ...owner(lt.ownerPositionId),
      });
  }

  // informační servis (ADR-088) – posouzení varování / upozornění NÚKIB s odpovědným místem a termínem
  if (want("info_assessment")) {
    const rows = await db
      .select({ id: infoItemReviews.id, companyId: infoItemReviews.companyId, due: infoItemReviews.dueDate, pos: infoItemReviews.ownerPositionId, title: infoFeedItems.title })
      .from(infoItemReviews)
      .innerJoin(infoFeedItems, eq(infoFeedItems.id, infoItemReviews.itemId))
      .where(and(inArray(infoItemReviews.companyId, ids), inArray(infoItemReviews.status, ["assessing", "affected"]), isNotNull(infoItemReviews.dueDate)));
    for (const r of rows)
      push({
        key: `info_assessment:${r.id}`,
        kind: "info_assessment",
        title: r.title.slice(0, 200),
        detail: t("srv.obl.infoAssessment"),
        companyId: r.companyId,
        due: r.due,
        link: "/infoservice",
        ...owner(r.pos),
      });
  }

  // výjimky s termínem (nálezy identit, SoD, zranitelnosti) – blížící se / uplynulý konec platnosti
  if (want("exception_expiry")) {
    // okno „brzy vyprší“ alespoň 30 dnů (prodloužení výjimky potřebuje čas na nové posouzení)
    for (const e of await loadExceptions(db, exceptionScope(o.kinds, ids)))
      if (e.until) push({ ...exceptionObligation(e, t), urgency: urgencyOf(e.until, Math.max(o.leadDays, EXCEPTION_LEAD_DAYS + 1), now) });
  }

  // testy plánů kontinuity
  if (want("plan_test")) {
    const ps = await db.select().from(continuityPlans).where(and(inArray(continuityPlans.companyId, ids), eq(continuityPlans.status, "approved")));
    if (ps.length) {
      const last = await db
        .select({ planId: planTests.planId, at: sql<string>`max(${planTests.testedAt})::text` })
        .from(planTests)
        .where(inArray(planTests.planId, ps.map((p) => p.id)))
        .groupBy(planTests.planId);
      const lastBy = new Map(last.map((l) => [l.planId, l.at]));
      for (const p of ps) {
        const base = lastBy.get(p.id) ?? p.approvedAt?.toISOString().slice(0, 10);
        if (!base) continue;
        push({
          key: `plan_test:${p.id}`,
          kind: "plan_test",
          title: `${p.code ? `${p.code} ` : ""}${p.name}`,
          detail: lastBy.get(p.id) ? t("srv.obl.lastTest", { date: lastBy.get(p.id)! }) : t("srv.obl.neverTested"),
          companyId: p.companyId,
          due: addMonths(base, p.testIntervalMonths),
          link: `/continuity/plans/${p.id}`,
          ...owner(p.ownerPositionId),
        });
      }
    }
  }

  // konec platnosti smluv s dodavateli
  if (want("contract")) {
    const rows = await db
      .select({ k: supplierContracts, s: suppliers })
      .from(supplierContracts)
      .innerJoin(suppliers, eq(suppliers.id, supplierContracts.supplierId))
      .where(and(inArray(suppliers.companyId, ids), isNotNull(supplierContracts.validTo), eq(suppliers.status, "active")));
    for (const { k, s } of rows)
      push({
        key: `contract:${k.id}`,
        kind: "contract",
        title: `${s.name} – ${k.title}`,
        detail: k.number ? t("srv.obl.contractNo", { number: k.number }) : null,
        companyId: s.companyId,
        due: k.validTo,
        link: `/suppliers/${s.id}`,
        ...owner(null),
      });
  }

  // bezpečnostní dotazníky dodavatelů: čeká na dodavatele (termín = platnost odkazu), vyplněno = k vyhodnocení
  if (want("supplier_questionnaire")) {
    const rows = await db
      .select({ q: supplierQuestionnaires, s: suppliers })
      .from(supplierQuestionnaires)
      .innerJoin(suppliers, eq(suppliers.id, supplierQuestionnaires.supplierId))
      .where(and(inArray(supplierQuestionnaires.companyId, ids), inArray(supplierQuestionnaires.status, ["sent", "submitted"])));
    for (const { q, s } of rows) {
      const submitted = q.status === "submitted";
      push({
        key: `supplier_questionnaire:${q.id}:${q.status}`,
        kind: "supplier_questionnaire",
        title: `${s.name} – ${q.title}`,
        detail: t(submitted ? "srv.obl.sqEvaluate" : "srv.obl.sqWaiting"),
        companyId: q.companyId,
        due: submitted ? q.submittedAt!.toISOString().slice(0, 10) : q.expiresAt.toISOString().slice(0, 10),
        ...(submitted ? { urgency: "soon" as const } : {}),
        link: `/suppliers/${s.id}`,
        ...owner(null),
      });
    }
  }

  // platnost zpráv o ujištění dodavatelů (ADR-098) – jen nejnovější zpráva dodavatele daného druhu
  if (want("supplier_report")) {
    const rows = await db
      .select({ r: supplierReports, s: suppliers })
      .from(supplierReports)
      .innerJoin(suppliers, eq(suppliers.id, supplierReports.supplierId))
      .where(and(inArray(supplierReports.companyId, ids), isNotNull(supplierReports.validUntil), eq(suppliers.status, "active")));
    const latest = new Map<string, (typeof rows)[number]>();
    for (const x of rows) {
      const k = `${x.r.supplierId}|${x.r.kind}`;
      const prev = latest.get(k);
      if (!prev || (x.r.validUntil ?? "") > (prev.r.validUntil ?? "")) latest.set(k, x);
    }
    for (const { r, s } of latest.values())
      push({
        key: `supplier_report:${r.id}`,
        kind: "supplier_report",
        title: `${s.name} – ${r.title}`,
        detail: t("srv.obl.supplierReport"),
        companyId: r.companyId,
        due: r.validUntil!,
        link: `/suppliers/reports/${r.id}`,
        ...owner(null),
      });
  }

  // důkazy přístupů dodavatele z Wombatu (v1.140, ADR-230): nový manifest k ověření, kontroly „nedoloženo“, chyba napojení
  if (want("supplier_access"))
    for (const x of await wombatObligationItems(db, ids))
      push({
        key: x.key,
        kind: "supplier_access",
        title: x.name,
        detail: x.kind === "manifest" ? t("srv.obl.wombatManifest") : x.kind === "undocumented" ? t("srv.obl.wombatUndocumented", { ids: (x.ids ?? []).join(", ") }) : t("srv.obl.wombatError", { error: x.error ?? "" }),
        companyId: x.companyId,
        due: x.due,
        link: `/suppliers/${x.supplierId}?tab=access`,
        ...owner(null),
      });

  // lhůty SOC (ADR-047) – převzetí a vyřešení otevřených alertů a případů
  if (want("vuln_remediation"))
    for (const { assigneeUserIds: _o, ...i } of await vulnRemediationItems(db, o.companyIds, t)) {
      const urgency = urgencyOf(i.due, o.leadDays, now);
      if (o.includeLater || urgency !== "later") out.push({ ...i, urgency });
    }
  if (want("soc_sla"))
    for (const { assigneeId: _a, ...i } of await socSlaItems(db, o.companyIds, o.leadDays, now, t)) if (o.includeLater || i.urgency !== "later") out.push(i);

  // úkoly (ADR-043) – nedokončené s termínem, odpovídá funkční místo vlastníka
  if (want("task")) {
    const rows = await db
      .select()
      .from(tasks)
      .where(and(inArray(tasks.companyId, ids), inArray(tasks.status, ["open", "in_progress"]), isNotNull(tasks.dueDate)));
    // úkol přidělený přímo osobě bez funkčního místa (v1.62) – jméno osoby
    const asg = [...new Set(rows.filter((r) => !r.ownerPositionId && r.assigneeUserId).map((r) => r.assigneeUserId!))];
    const asgName = new Map(asg.length ? (await db.select({ id: users.id, name: users.displayName }).from(users).where(inArray(users.id, asg))).map((u) => [u.id, u.name]) : []);
    // úkoly z nálezů bezpečnostních testů vidí i zástupce technického garanta aktiva
    const secIds = rows.filter((r) => r.sourceKind === "sectest_finding" && r.sourceId).map((r) => r.sourceId!);
    const deputyOf = new Map(
      secIds.length
        ? (
            await db
              .select({ id: secTestFindings.id, d: assets.technicalDeputyUserId })
              .from(secTestFindings)
              .innerJoin(assets, eq(assets.id, secTestFindings.assetId))
              .where(inArray(secTestFindings.id, secIds))
          ).map((x) => [x.id, x.d])
        : [],
    );
    for (const r of rows)
      push({
        key: `task:${r.id}`,
        kind: "task",
        title: r.title,
        detail: t("srv.obl.taskDetail", { code: `#${r.seq}` }),
        companyId: r.companyId,
        due: r.dueDate,
        link: `/actions?task=${r.id}`,
        ...owner(r.ownerPositionId),
        ...(!r.ownerPositionId && r.assigneeUserId ? { ownerName: asgName.get(r.assigneeUserId) ?? null } : {}),
        assigneeUserId: r.assigneeUserId,
        deputyUserId: r.sourceId ? (deputyOf.get(r.sourceId) ?? null) : null,
        action: { type: "task_done", taskId: r.id },
      });
  }

  // pravidelné (roční) hodnocení rizik a BIA
  if (want("assessment_cycle")) {
    const mods = o.kinds ? kindsMods.get(o.kinds) : undefined;
    const kinds: ("risk" | "bia")[] = [];
    if (!mods || mods.has("risks")) kinds.push("risk");
    if (!mods || mods.has("continuity")) kinds.push("bia");
    for (const id of o.companyIds)
      for (const kind of kinds) {
        const st = await cycleStatus(db, id, kind);
        const label = kind === "risk" ? t("srv.obl.cycleRisk") : t("srv.obl.cycleBia");
        if (st.runningId) {
          const [cy] = await db.select().from(assessmentCycles).where(eq(assessmentCycles.id, st.runningId));
          push({
            key: `assessment_cycle:${cy!.id}`,
            kind: "assessment_cycle",
            title: cy!.title,
            detail: t(cy!.status === "review" ? "srv.obl.cycleAwaiting" : "srv.obl.cycleRunning", { label }),
            companyId: id,
            due: cy!.dueDate,
            link: `/${kind === "bia" ? "bia" : "risks"}/cycles/${cy!.id}`,
            ...owner(cy!.leaderPositionId),
          });
        } else
          push({
            key: `assessment_cycle:${id}:${kind}`,
            kind: "assessment_cycle",
            title: label,
            detail: st.lastApprovedAt ? t("srv.obl.lastApproved", { date: st.lastApprovedAt.slice(0, 10) }) : t("srv.obl.neverDone"),
            companyId: id,
            due: st.nextDue,
            urgency: st.lastApprovedAt ? undefined : "overdue",
            link: kind === "risk" ? "/risks/cycles" : "/bia/cycles",
            ...owner(null),
          });
      }
  }

  // plánované testy opatření
  if (want("control_test")) {
    const rows = await db
      .select({ t: controlTests, c: controls })
      .from(controlTests)
      .innerJoin(controls, eq(controls.id, controlTests.controlId))
      .where(and(inArray(controlTests.companyId, ids), inArray(controlTests.status, ["planned", "in_progress"]), isNotNull(controlTests.dueDate)));
    for (const { t: ct, c } of rows)
      push({
        key: `control_test:${ct.id}`,
        kind: "control_test",
        title: `${c.code ? `${c.code} ` : ""}${c.name}`,
        detail: `${ct.kind === "design" ? t("srv.obl.testDesign") : t("srv.obl.testOperating")}${ct.tester ? ` · ${ct.tester}` : ""}`,
        companyId: ct.companyId,
        due: ct.dueDate,
        link: `/controls/tests/${ct.id}`,
        ...owner(c.ownerPositionId),
      });
  }

  // pravidelný přezkum činností zpracování (GDPR) a DPIA
  if (want("processing_review")) {
    const rows = await db
      .select()
      .from(processingActivities)
      .where(and(inArray(processingActivities.companyId, ids), inArray(processingActivities.status, ["active", "draft"])));
    const dp = rows.length ? await db.select().from(dpias).where(inArray(dpias.activityId, rows.map((r) => r.id))) : [];
    for (const a of rows) {
      push({
        key: `processing_review:${a.id}`,
        kind: "processing_review",
        title: `${a.code ? `${a.code} ` : ""}${a.name}`,
        detail: a.lastReviewedAt ? t("srv.obl.lastReviewed", { date: a.lastReviewedAt }) : t("srv.obl.neverReviewed"),
        companyId: a.companyId,
        due: activityNextReview(a),
        link: `/gdpr/${a.id}`,
        ...owner(a.ownerPositionId),
      });
      const d = dp.find((x) => x.activityId === a.id);
      if (d?.nextReview)
        push({
          key: `processing_review:dpia:${d.id}`,
          kind: "processing_review",
          title: `DPIA – ${a.name}`,
          detail: t("srv.obl.dpiaReview"),
          companyId: a.companyId,
          due: d.nextReview,
          link: `/gdpr/${a.id}`,
          ...owner(a.ownerPositionId),
        });
    }
  }

  // přezkum AI systémů a FRIA (AI Act, ADR-090)
  if (want("ai_review")) {
    const rows = await db
      .select()
      .from(aiSystems)
      .where(and(inArray(aiSystems.companyId, ids), inArray(aiSystems.status, ["proposed", "approved", "in_use"])));
    for (const a of rows) {
      const due = aiNextReview(a);
      if (due && a.status !== "proposed")
        push({
          key: `ai_review:${a.id}`,
          kind: "ai_review",
          title: `${a.code ? `${a.code} ` : ""}${a.name}`,
          detail: a.lastReviewedAt ? t("srv.obl.lastReviewed", { date: a.lastReviewedAt }) : t("srv.obl.neverReviewed"),
          companyId: a.companyId,
          due,
          link: `/aiact/${a.id}`,
          ...owner(a.ownerPositionId),
        });
      const fr = a.fria as { nextReview?: string | null } | null;
      if (a.friaStatus === "completed" && fr?.nextReview)
        push({
          key: `ai_review:fria:${a.id}`,
          kind: "ai_review",
          title: `FRIA – ${a.name}`,
          detail: t("srv.obl.friaReview"),
          companyId: a.companyId,
          due: fr.nextReview,
          link: `/aiact/${a.id}`,
          ...owner(a.ownerPositionId),
        });
    }
  }

  // CRA: lhůty hlášení čl. 14 a konec podpůrného období (ADR-092)
  if (want("cra_report")) {
    const rows = await db
      .select({ r: craReports, p: craProducts })
      .from(craReports)
      .innerJoin(craProducts, eq(craProducts.id, craReports.productId))
      .where(and(inArray(craReports.companyId, ids), eq(craReports.closed, false)));
    for (const { r, p } of rows) {
      const next = reportDto(r, p.name).deadlines.find((d) => !d.doneAt && d.due);
      if (!next) continue;
      push({
        key: `cra_report:${r.id}`,
        kind: "cra_report",
        title: `${p.name} – ${r.title}`,
        detail: t(`srv.obl.cra.${next.stage}` as "srv.obl.cra.early"),
        companyId: r.companyId,
        due: next.due!.slice(0, 10),
        link: `/cra/${p.id}`,
        ...owner(p.ownerPositionId),
      });
    }
  }
  if (want("cra_support")) {
    const rows = await db
      .select()
      .from(craProducts)
      .where(and(inArray(craProducts.companyId, ids), eq(craProducts.status, "on_market"), isNotNull(craProducts.supportUntil)));
    for (const p of rows)
      push({
        key: `cra_support:${p.id}`,
        kind: "cra_support",
        title: `${p.name}${p.version ? ` ${p.version}` : ""}`,
        detail: t("srv.obl.craSupport"),
        companyId: p.companyId,
        due: p.supportUntil!,
        link: `/cra/${p.id}`,
        ...owner(p.ownerPositionId),
      });
  }

  // konec platnosti důkazů
  if (want("evidence_expiry")) {
    const rows = await db
      .select()
      .from(evidence)
      .where(and(inArray(evidence.companyId, ids), isNotNull(evidence.validUntil)));
    for (const e of rows)
      push({
        key: `evidence_expiry:${e.id}`,
        kind: "evidence_expiry",
        title: e.title,
        detail: t("srv.obl.evidenceRenew"),
        companyId: e.companyId,
        due: e.validUntil,
        link: `/controls/evidence/${e.id}`,
        ...owner(null),
      });
  }

  // platnost certifikátů a osvědčení osob (v1.105, ADR-199)
  if (want("person_cert")) {
    const rows = await db
      .select()
      .from(personCertificates)
      .where(and(inArray(personCertificates.companyId, ids), isNotNull(personCertificates.validUntil)));
    for (const x of await certDtos(db, rows))
      push({
        key: `person_cert:${x.id}`,
        kind: "person_cert",
        title: `${x.name} – ${x.holder.name}`,
        detail: t("srv.obl.personCert", { holder: [x.holder.name, x.supplier?.name].filter(Boolean).join(", ") }),
        companyId: x.companyId,
        due: x.validUntil,
        link: "/awareness/certs",
        ...owner(null),
      });
  }

  // požadovaná kvalifikace pracovníků dodavatele (v1.112): nesplněno = dnes, jinak den, kdy přestane platit
  if (want("supplier_qualification")) {
    const sups = await suppliersWithRequirements(db, o.companyIds);
    const q = await qualificationOf(db, sups.map((s) => s.id), now.toISOString().slice(0, 10));
    for (const s of sups)
      for (const it of q.get(s.id)?.items ?? []) {
        if (it.ok && !it.until) continue;
        push({
          key: `supplier_qualification:${s.id}:${it.name.toLowerCase()}`,
          kind: "supplier_qualification",
          title: `${s.name} – ${it.name}`,
          detail: it.ok ? t("srv.obl.supQualEnds", { n: it.min }) : t("srv.obl.supQualMissing", { have: it.holders.length, n: it.min }),
          companyId: s.companyId,
          due: it.ok ? it.until! : now.toISOString().slice(0, 10),
          link: `/suppliers/${s.id}`,
          ...owner(null),
        });
      }
  }

  // revize prvků fyzické bezpečnosti lokalit (v1.111)
  if (want("premise_revision"))
    for (const companyId of o.companyIds) {
      const { nodes } = await locationsOf(db, companyId, now);
      for (const n of nodes)
        for (const r of n.revisions)
          push({
            key: `premise_revision:${n.id}:${r.control}`,
            kind: "premise_revision",
            title: `${PHYSICAL_CONTROL_LABELS[r.control]} – ${n.name}`,
            detail: t("srv.obl.premRevision", { path: [...n.path.map((x) => x.name), n.name].join(" › "), last: r.lastAt }),
            companyId,
            due: r.due,
            link: `/assets/locations?id=${n.id}`,
            ...owner(null),
          });
    }

  // evidence bez vlastního modulu (v1.116, ADR-207): Výbor, revize pravidel, klíče, vzdálené přístupy
  {
    const today = now.toISOString().slice(0, 10);
    const KIND_OF = { committee_meeting: "committee_meeting", rule_review: "rule_review", crypto_key: "key_rotation", remote_access: "remote_access" } as const;
    for (const rk of REGISTER_KINDS) {
      const ok = KIND_OF[rk];
      if (!want(ok)) continue;
      const spec = REGISTER_SPEC[rk];
      const link = REGISTER_LINKS[rk];
      const entries = await registerEntriesOf(db, rk, o.companyIds);
      for (const e of entries)
        if (e.due)
          push({
            key: `${ok}:${e.id}`,
            kind: ok,
            title: `${e.code ? `${e.code} ` : ""}${e.title}`,
            detail: t.lbl(e.due.what),
            companyId: e.companyId,
            due: e.due.date,
            link,
            ...owner(e.ownerPositionId),
          });
      if (rk === "committee_meeting") {
        // jen společnosti, které evidenci Výboru vedou (Výbor je povinný jen v režimu vyšších povinností)
        for (const companyId of new Set(entries.map((e) => e.companyId))) {
          const next = committeeNextDue(entries.filter((e) => e.companyId === companyId), today);
          push({ key: `committee_meeting:${companyId}`, kind: ok, title: t.lbl(spec.title), detail: t.lbl(next.what), companyId, due: next.date, link, ...owner(null) });
        }
        for (const e of entries)
          for (const [i, a] of openMeetingActions(e).entries())
            // bod se sledovaným úkolem (v1.129) hlídá úkol sám – tady by byl dvakrát
            if (a.due && !a.taskId)
              push({ key: `committee_meeting:${e.id}:${i}`, kind: ok, title: a.title, detail: `${e.title}${a.owner ? ` – ${a.owner}` : ""}`, companyId: e.companyId, due: a.due, link, ...owner(e.ownerPositionId) });
      }
    }
  }

  // témata povědomí podle přílohy č. 6 vyhl. 409 / č. 3 vyhl. 410 (v1.118, ADR-209)
  if (want("awareness_topics"))
    for (const g of await annexGapsByCompany(db, o.companyIds))
      push({
        key: `awareness_topics:${g.companyId}`,
        kind: "awareness_topics",
        title: t("srv.obl.awrTopics", { n: g.missing.length }),
        detail: t("srv.obl.awrTopicsDetail", { keys: g.missing.map((k) => `${k})`).join(", ") }),
        companyId: g.companyId,
        due: now.toISOString().slice(0, 10),
        link: "/awareness/topics",
        ...owner(null),
      });

  // další krok postupu u průvodců s garantem (v1.44, ADR-141)
  if (want("guide_step")) for (const x of await guideStepObligations(db, o.companyIds, t)) out.push(x);
  if (want("nukib_notice"))
    for (const n of await nukibNoticeItems(db, o.companyIds))
      push({
        key: `nukib_notice:${n.companyId}`,
        kind: "nukib_notice",
        title: n.status === "to_notify" ? t("srv.obl.nukibNotice") : t("srv.obl.nukibChange", { n: n.changes }),
        detail: t("srv.obl.nukibDetail"),
        companyId: n.companyId,
        due: n.due,
        link: registrationLink(n.companyId),
        ...owner(n.positionId),
      });
  // hlášení kontaktních a doplňujících údajů do 30 dnů od doručení rozhodnutí (§ 11 odst. 1, v1.138.1)
  if (want("nukib_notice"))
    for (const m of await nukibDataReportItems(db, o.companyIds))
      push({
        key: `nukib_data_report:${m.companyId}`,
        kind: "nukib_notice",
        title: t("srv.obl.nukibDataReport"),
        detail: t("srv.obl.nukibDataReportDetail"),
        companyId: m.companyId,
        due: m.due,
        link: registrationLink(m.companyId),
        ...owner(m.positionId),
      });
  // zavedení bezpečnostních opatření do 1 roku od doručení rozhodnutí o registraci (v1.94)
  if (want("nukib_notice"))
    for (const m of await nukibMeasuresItems(db, o.companyIds, o.now))
      push({
        key: `nukib_measures:${m.companyId}`,
        kind: "nukib_notice",
        title: t("srv.obl.nukibMeasures"),
        detail: t("srv.obl.nukibMeasuresDetail"),
        companyId: m.companyId,
        due: m.due,
        link: registrationLink(m.companyId),
        ...owner(m.positionId),
      });

  const order = { overdue: 0, today: 1, soon: 2, later: 3 } as const;
  return out.sort((a, b) => order[a.urgency] - order[b.urgency] || (a.due ?? "9").localeCompare(b.due ?? "9"));
}

/** Odkaz rovnou na kartu ohlášení NÚKIB vybrané společnosti (v1.139, ADR-229). */
const registrationLink = (companyId: string) => `/admin/companies?company=${companyId}#registrace`;

const ackDue = (approvedAt: string, days: number) => {
  const d = new Date(approvedAt);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Osobní povinnosti: položky odpovědných míst uživatele + seznámení s dokumenty + školení. */
export async function personalObligations(db: Db, userId: string, leadDays: number, enabled: string[], now = new Date(), includeLater = true, t: Translate = CS_T): Promise<ObligationItem[]> {
  const mine = await db.select({ p: positionHolders.positionId }).from(positionHolders).where(eq(positionHolders.userId, userId));
  const myPos = new Set(mine.map((m) => m.p));
  const all = (await getCompanies(db)).filter((c) => c.active).map((c) => c.id);
  const kinds = kindsForModules(enabled);
  // úkoly přidělené přímo osobě (v1.62) – i bez funkčního místa
  const [assigned] = await db.select({ n: sql<number>`count(*)::int` }).from(tasks).where(and(eq(tasks.assigneeUserId, userId), inArray(tasks.status, ["open", "in_progress"])));
  const [deputy] = await db.select({ n: sql<number>`count(*)::int` }).from(assets).where(eq(assets.technicalDeputyUserId, userId));
  const collected = myPos.size || assigned!.n || deputy!.n ? await collectObligations(db, { companyIds: all, leadDays, now, kinds, includeLater, t }) : [];
  const owned = collected.filter((x) => (x.ownerPositionId && myPos.has(x.ownerPositionId)) || x.assigneeUserId === userId || x.deputyUserId === userId);
  const out = [...owned];
  // eskalace v hierarchii (v1.60): položky podřízených funkcí po termínu – týden po termínu vedoucí útvaru, pak výš;
  // úkol přidělený osobě bez funkce eskaluje od funkce této osoby (v1.62)
  const snapP = myPos.size ? orgSnapshot(db) : null;
  const late = myPos.size ? collected.filter((x) => x.urgency === "overdue" && x.assigneeUserId !== userId && (x.ownerPositionId ? !myPos.has(x.ownerPositionId) : !!x.assigneeUserId)) : [];
  if (late.length) {
    const snap = (await snapP)!;
    for (const x of late) {
      const base = x.ownerPositionId ?? positionOfUser(snap, x.assigneeUserId, x.companyId);
      if (!base || myPos.has(base)) continue;
      const days = daysOverdue(x.due, now);
      const chain = escalationChain(snap, base);
      const lvl = escalationLevel(days, chain.length);
      const at = chain.slice(0, lvl).findIndex((p) => myPos.has(p));
      if (at >= 0) out.push({ ...x, key: `${x.key}:esc`, action: null, escalation: { level: at + 1, daysOverdue: days } });
    }
  }
  // výjimky, které uživatel udělil – upozornění před koncem platnosti
  if (kinds.has("exception_expiry"))
    for (const e of await loadExceptions(db, exceptionScope(kinds, all))) {
      if (!e.until || e.acceptedById !== userId) continue;
      const urgency = urgencyOf(e.until, Math.max(leadDays, EXCEPTION_LEAD_DAYS + 1), now);
      if (urgency !== "later") out.push({ ...exceptionObligation(e, t), urgency });
    }
  // opravy zranitelností na aktivech, jejichž je uživatel garantem (vlastníkem)
  if (kinds.has("vuln_remediation"))
    for (const { assigneeUserIds, ...i } of await vulnRemediationItems(db, all, t)) {
      if (!assigneeUserIds.includes(userId)) continue;
      const urgency = urgencyOf(i.due, leadDays, now);
      if (includeLater || urgency !== "later") out.push({ ...i, urgency });
    }
  // žádosti o přístup, kde je uživatel na řadě se schválením (v1.26, ADR-123) – lhůta 2 pracovní dny od podání
  if (kinds.has("access_approval"))
    for (const x of await pendingApprovalsFor(db, userId)) {
      const due = new Date(x.created.getTime() + 2 * 86_400_000).toISOString().slice(0, 10);
      out.push({
        key: `access_approval:${x.requestId}`,
        kind: "access_approval",
        title: t("srv.obl.accessApproval", { person: x.person, resource: x.resource }),
        detail: t("srv.obl.accessApprovalDetail"),
        companyId: x.companyId,
        due,
        urgency: urgencyOf(due, leadDays, now) === "later" ? "soon" : urgencyOf(due, leadDays, now),
        link: `/access?request=${x.requestId}`,
        ownerPositionId: null,
        ownerName: null,
        action: { type: "access_decide", requestId: x.requestId },
      });
    }
  // recertifikace oprávnění – položky k posouzení (v1.27, ADR-124)
  if (kinds.has("access_certification"))
    for (const x of await pendingCertificationsFor(db, userId)) {
      const urgency = urgencyOf(x.cert.dueDate, leadDays, now);
      out.push({
        key: `access_certification:${x.cert.id}`,
        kind: "access_certification",
        title: t("srv.obl.accessCert", { name: x.cert.name }),
        detail: t("srv.obl.accessCertDetail", { n: x.n }),
        companyId: x.cert.companyId,
        due: x.cert.dueDate,
        urgency: urgency === "later" ? "soon" : urgency,
        link: `/access?tab=reviews&cert=${x.cert.id}`,
        ownerPositionId: null,
        ownerName: null,
      });
    }
  // projekty: sponzor – brána připravená ke schválení; manažer – termín aktuální fáze (v1.31, ADR-128)
  if (kinds.has("project_gate"))
    for (const x of await projectGateItems(db, userId)) {
      const urgency = x.role === "sponsor" ? "soon" : urgencyOf(x.due, leadDays, now);
      if (!includeLater && urgency === "later") continue;
      out.push({
        key: `project_gate:${x.projectId}:${x.role}`,
        kind: "project_gate",
        title: t(x.role === "sponsor" ? "srv.obl.projectGateReady" : "srv.obl.projectGateDue", { name: x.name, phase: x.phase }),
        detail: t(x.role === "sponsor" ? "srv.obl.projectGateReadyDetail" : "srv.obl.projectGateDueDetail"),
        companyId: x.companyId,
        due: x.due,
        urgency: x.role === "sponsor" && x.due && x.due < now.toISOString().slice(0, 10) ? "overdue" : urgency,
        link: `/projects/${x.projectId}`,
        ownerPositionId: null,
        ownerName: null,
      });
    }
  // projekty: úkoly řešitele, žádosti o změnu ke schválení sponzorem (v1.35, ADR-132)
  if (kinds.has("project_task") || kinds.has("project_change")) {
    const w = await projectWorkItems(db, userId);
    if (kinds.has("project_task"))
      for (const x of w.tasks) {
        const urgency = x.blocked ? "soon" : urgencyOf(x.due, leadDays, now);
        if (!includeLater && urgency === "later") continue;
        out.push({
          key: `project_task:${x.id}`,
          kind: "project_task",
          title: x.title,
          detail: t("srv.obl.projectTaskDetail", { name: x.project }),
          companyId: x.companyId,
          due: x.due,
          urgency: x.due && x.due < now.toISOString().slice(0, 10) ? "overdue" : urgency,
          link: `/projects/${x.projectId}?tab=tasks`,
          ownerPositionId: null,
          ownerName: null,
          action: { type: "project_task_done", projectId: x.projectId, taskId: x.id },
        });
      }
    if (kinds.has("project_change"))
      for (const x of w.changes)
        out.push({
          key: `project_change:${x.id}`,
          kind: "project_change",
          title: t("srv.obl.projectChange", { name: x.project, n: x.number, title: x.title }),
          detail: t("srv.obl.projectChangeDetail"),
          companyId: x.companyId,
          due: null,
          urgency: "soon",
          link: `/projects/${x.projectId}?tab=changes`,
          ownerPositionId: null,
          ownerName: null,
          action: { type: "project_change", projectId: x.projectId, changeId: x.id },
        });
  }
  // alerty a případy SOC přidělené uživateli
  if (kinds.has("soc_sla")) for (const { assigneeId, ...i } of await socSlaItems(db, all, leadDays, now, t)) if (assigneeId === userId) out.push(i);
  if (enabled.includes("policies")) {
    for (const p of await loadPolicies(db, and(eq(policies.status, "active"), eq(policies.requireAcknowledgement, true)))) {
      if (!p.current || p.ackSet.has(userId) || !p.members.some((m) => m.userId === userId)) continue;
      out.push({
        key: `policy_ack:${p.current.v.id}:${userId}`,
        kind: "policy_ack",
        title: t("srv.obl.docVersion", { name: `${p.item.code ? `${p.item.code} ` : ""}${p.item.title}`, version: p.current.v.version }),
        detail: t("srv.obl.ackConfirm"),
        companyId: p.item.companyId,
        due: p.item.approvedAt ? ackDue(p.item.approvedAt, p.row.ackDueDays) : null,
        urgency: p.item.approvedAt && ackDue(p.item.approvedAt, p.row.ackDueDays) < now.toISOString().slice(0, 10) ? "overdue" : "soon",
        link: `/docs/${p.item.id}`,
        ownerPositionId: null,
        ownerName: null,
      });
    }
  }
  if (enabled.includes("awareness")) {
    // vlastní certifikáty před vypršením (v1.105)
    const mineCerts = await db.select().from(personCertificates).where(and(eq(personCertificates.userId, userId), isNotNull(personCertificates.validUntil)));
    for (const x of await certDtos(db, mineCerts)) {
      const urgency = urgencyOf(x.validUntil, leadDays, now);
      if (!includeLater && urgency === "later") continue;
      out.push({ key: `person_cert:${x.id}`, kind: "person_cert", title: x.name, detail: t("srv.obl.personCert", { holder: x.holder.name }), companyId: x.companyId, due: x.validUntil, urgency, link: "/awareness/certs", ownerPositionId: null, ownerName: null });
    }
    for (const c of await loadCourses(db, eq(trainingCourses.active, true))) {
      const me = c.people.find((p) => p.userId === userId);
      if (!me || me.state === "ok") continue;
      const urgency = urgencyOf(me.dueDate, leadDays, now);
      out.push({
        key: `training:${c.row.id}:${userId}`,
        kind: "training",
        title: `${c.row.code ? `${c.row.code} ` : ""}${c.row.title}`,
        detail: me.lastCompleted ? t("srv.obl.lastCompleted", { date: me.lastCompleted }) : t("srv.obl.neverCompleted"),
        companyId: c.row.companyId,
        due: me.dueDate,
        urgency: me.state === "overdue" ? "overdue" : urgency === "later" ? "soon" : urgency,
        link: "/my",
        ownerPositionId: null,
        ownerName: null,
      });
    }
  }
  const order = { overdue: 0, today: 1, soon: 2, later: 3 } as const;
  return out.sort((a, b) => order[a.urgency] - order[b.urgency]);
}

export const kindLabel = (k: ObligationKind) => OBLIGATION_LABELS[k];
