import type { RiskTrigger } from "@contix/shared";
import { RISK_TRIGGER_DUE_DAYS, riskKriBand, KRI_META, RISK_APPETITE_LABELS, RISK_SCENARIO_LABELS, templateByKey, type KriKey } from "@contix/shared";
import { and, eq, gt, inArray, ne, or, sql } from "drizzle-orm";
import { union } from "drizzle-orm/pg-core";
import type { Db } from "../../db/client";
import {
  riskKris,
  riskKriValues,
  riskProcesses,
  processAssets,
  assetLinks,
  alertSuggestions,
  assets,
  assetVulnerabilities,
  auditFindings,
  changeAssets,
  changeRisks,
  changes,
  controls,
  controlMonitorRuns,
  kriSettings,
  controlMonitors,
  controlTests,
  incidentAssets,
  incidentRisks,
  incidents,
  riskAssets,
  secTestFindings,
  hostFindings,
  hostInventories,
  riskControls,
  riskScenarioProposals,
  risks,
  supplierQuestionnaires,
  supplierRisks,
  suppliers,
  vulnIntel,
} from "../../db/schema";
import { vulnPrioritySql } from "../vulnerabilities/intel";

/* ============================================================
 * Podněty k přehodnocení rizik (ADR-058) – dávkově pro více rizik, počítá se při čtení.
 * Základ = poslední hodnocení nebo rozhodnutí vlastníka (potvrzení beze změny); bez nich založení rizika.
 * ============================================================ */

/** Od kdy se podněty počítají. */
export const riskBaselineSql = sql<Date>`coalesce(greatest(${risks.assessedAt}, ${risks.reviewedAt}), ${risks.createdAt})`;
export const riskBaseline = (r: { assessedAt: Date | null; reviewedAt: Date | null; createdAt: Date }) => {
  const xs = [r.assessedAt, r.reviewedAt].filter((d): d is Date => !!d);
  return xs.length ? new Date(Math.max(...xs.map((d) => d.getTime()))) : r.createdAt;
};

/** Nepřímý podnět (přes podpůrné aktivum nebo proces) – v1.88. */
const ind = (direct: boolean | null | undefined) => (direct ? {} : { indirect: true as const });
/** Jeden záznam na (riziko, id) – přímá vazba má přednost před nepřímou. */
function preferDirect<T extends { riskId: string; id: string; direct: boolean | null }>(rows: T[]): T[] {
  const m = new Map<string, T>();
  for (const r of rows) {
    const k = `${r.riskId}|${r.id}`;
    const cur = m.get(k);
    if (!cur || (!cur.direct && r.direct)) m.set(k, r);
  }
  return [...m.values()];
}

const iso = (d: Date | string | null) => (d == null ? new Date(0).toISOString() : new Date(d).toISOString());

/** Podněty pro zadaná rizika (uzavřená rizika se přeskočí). Výsledek: riskId → podněty seřazené od nejnovějšího. */
export async function riskTriggers(db: Db, riskIds: string[], now = new Date()): Promise<Map<string, RiskTrigger[]>> {
  const out = new Map<string, RiskTrigger[]>();
  if (!riskIds.length) return out;
  const add = (riskId: string, t: RiskTrigger) => {
    const l = out.get(riskId) ?? [];
    l.push(t);
    out.set(riskId, l);
  };
  const inRisks = and(inArray(risks.id, riskIds), ne(risks.status, "closed"));
  const base = riskBaselineSql;
  // Aktiva rizika (v1.88, ADR-183): přímo navázaná + podpůrná aktiva navázaných primárních aktiv + aktiva navázaných
  // procesů (a jejich podpůrná) – technické podněty z podpůrných serverů dojdou i k riziku nad informací nebo procesem.
  const ra = union(
    db.select({ riskId: riskAssets.riskId, assetId: riskAssets.assetId, direct: sql<boolean>`true`.as("direct") }).from(riskAssets).where(inArray(riskAssets.riskId, riskIds)),
    db
      .select({ riskId: riskAssets.riskId, assetId: assetLinks.supportingId, direct: sql<boolean>`false`.as("direct") })
      .from(riskAssets)
      .innerJoin(assetLinks, eq(assetLinks.primaryId, riskAssets.assetId))
      .where(inArray(riskAssets.riskId, riskIds)),
    db
      .select({ riskId: riskProcesses.riskId, assetId: processAssets.assetId, direct: sql<boolean>`false`.as("direct") })
      .from(riskProcesses)
      .innerJoin(processAssets, eq(processAssets.processId, riskProcesses.processId))
      .where(inArray(riskProcesses.riskId, riskIds)),
    db
      .select({ riskId: riskProcesses.riskId, assetId: assetLinks.supportingId, direct: sql<boolean>`false`.as("direct") })
      .from(riskProcesses)
      .innerJoin(processAssets, eq(processAssets.processId, riskProcesses.processId))
      .innerJoin(assetLinks, eq(assetLinks.primaryId, processAssets.assetId))
      .where(inArray(riskProcesses.riskId, riskIds)),
  ).as("ra");
  const idList = sql.join(riskIds.map((i) => sql`${i}`), sql`, `);
  const raSql = sql`(
    select risk_id, asset_id, true as direct from ${riskAssets} where risk_id in (${idList})
    union select r.risk_id, l.supporting_id, false from ${riskAssets} r join ${assetLinks} l on l.primary_id = r.asset_id where r.risk_id in (${idList})
    union select rp.risk_id, pa.asset_id, false from ${riskProcesses} rp join ${processAssets} pa on pa.process_id = rp.process_id where rp.risk_id in (${idList})
    union select rp.risk_id, l.supporting_id, false from ${riskProcesses} rp join ${processAssets} pa on pa.process_id = rp.process_id join ${assetLinks} l on l.primary_id = pa.asset_id where rp.risk_id in (${idList})
  )`;

  const [incDirect, incAsset, findings, chDirect, chAsset, soc, vulns, tests, expired, quest, scen, mons, kris] = await Promise.all([
    // incidenty navázané na riziko
    db
      .select({ riskId: risks.id, id: incidents.id, code: incidents.code, title: incidents.title, kind: incidents.kind, at: incidents.detectedAt })
      .from(incidentRisks)
      .innerJoin(incidents, eq(incidents.id, incidentRisks.incidentId))
      .innerJoin(risks, eq(risks.id, incidentRisks.targetId))
      .where(and(inRisks, ne(incidents.kind, "event"), gt(incidents.detectedAt, base))),
    // incidenty na aktivech rizika
    db
      .select({ riskId: risks.id, id: incidents.id, code: incidents.code, title: incidents.title, kind: incidents.kind, at: incidents.detectedAt, direct: ra.direct })
      .from(ra)
      .innerJoin(risks, eq(risks.id, ra.riskId))
      .innerJoin(incidentAssets, eq(incidentAssets.targetId, ra.assetId))
      .innerJoin(incidents, and(eq(incidents.id, incidentAssets.incidentId), eq(incidents.companyId, risks.companyId)))
      .where(and(inRisks, ne(incidents.kind, "event"), gt(incidents.detectedAt, base))),
    // zjištění auditů (závažná a méně závažná neshoda)
    db
      .select({ riskId: risks.id, id: auditFindings.id, auditId: auditFindings.auditId, code: auditFindings.code, title: auditFindings.title, severity: auditFindings.severity, at: auditFindings.createdAt })
      .from(auditFindings)
      .innerJoin(risks, eq(risks.id, auditFindings.riskId))
      .where(and(inRisks, inArray(auditFindings.severity, ["major", "minor"]), gt(auditFindings.createdAt, base))),
    // významné změny navázané na riziko
    db
      .select({ riskId: risks.id, id: changes.id, code: changes.code, title: changes.title, at: sql<Date>`coalesce(${changes.implementedAt}::timestamptz, ${changes.approvedAt})` })
      .from(changeRisks)
      .innerJoin(changes, eq(changes.id, changeRisks.changeId))
      .innerJoin(risks, eq(risks.id, changeRisks.targetId))
      .where(and(inRisks, eq(changes.significant, true), inArray(changes.status, ["approved", "implemented", "closed"]), gt(sql`coalesce(${changes.implementedAt}::timestamptz, ${changes.approvedAt})`, base))),
    // významné změny aktiv rizika
    db
      .select({ riskId: risks.id, id: changes.id, code: changes.code, title: changes.title, at: sql<Date>`coalesce(${changes.implementedAt}::timestamptz, ${changes.approvedAt})`, direct: ra.direct })
      .from(ra)
      .innerJoin(risks, eq(risks.id, ra.riskId))
      .innerJoin(changeAssets, eq(changeAssets.targetId, ra.assetId))
      .innerJoin(changes, and(eq(changes.id, changeAssets.changeId), eq(changes.companyId, risks.companyId)))
      .where(and(inRisks, eq(changes.significant, true), inArray(changes.status, ["approved", "implemented", "closed"]), gt(sql`coalesce(${changes.implementedAt}::timestamptz, ${changes.approvedAt})`, base))),
    // signály SOC: eskalované, potvrzené nebo pokus o zneužití na aktivech rizika
    db
      .select({
        riskId: risks.id,
        n: sql<number>`count(distinct ${alertSuggestions.id})::int`,
        at: sql<Date>`max(${alertSuggestions.lastSeen})`,
        exploit: sql<boolean>`bool_or(coalesce((${alertSuggestions.exposure}->>'exploit')::boolean, false))`,
        escalated: sql<number>`count(distinct ${alertSuggestions.id}) filter (where ${alertSuggestions.status} = 'accepted')::int`,
        direct: sql<boolean>`bool_or(${ra.direct})`,
      })
      .from(ra)
      .innerJoin(risks, eq(risks.id, ra.riskId))
      .innerJoin(alertSuggestions, and(eq(alertSuggestions.assetId, ra.assetId), eq(alertSuggestions.companyId, risks.companyId)))
      .where(
        and(
          inRisks,
          gt(alertSuggestions.lastSeen, base),
          or(eq(alertSuggestions.status, "accepted"), eq(alertSuggestions.verdict, "true_positive"), sql`coalesce((${alertSuggestions.exposure}->>'exploit')::boolean, false)`),
        ),
      )
      .groupBy(risks.id),
    // nové otevřené zranitelnosti P1 (KEV / vysoké EPSS) na aktivech rizika
    db
      .select({
        riskId: risks.id,
        n: sql<number>`count(distinct ${assetVulnerabilities.id})::int`,
        at: sql<Date>`max(greatest(${assetVulnerabilities.firstSeenAt}, ${vulnIntel.kevDateAdded}::timestamptz))`,
        cves: sql<string[]>`(array_agg(distinct ${assetVulnerabilities.cveId}))[1:5]`,
        direct: sql<boolean>`bool_or(${ra.direct})`,
      })
      .from(ra)
      .innerJoin(risks, eq(risks.id, ra.riskId))
      .innerJoin(assets, eq(assets.id, ra.assetId))
      .innerJoin(assetVulnerabilities, eq(assetVulnerabilities.assetId, ra.assetId))
      .leftJoin(vulnIntel, eq(vulnIntel.cveId, assetVulnerabilities.cveId))
      .where(and(inRisks, eq(assetVulnerabilities.status, "open"), sql`${vulnPrioritySql} = 1`, sql`greatest(${assetVulnerabilities.firstSeenAt}, ${vulnIntel.kevDateAdded}::timestamptz) > ${base}`))
      .groupBy(risks.id),
    // testy navázaných opatření s výsledkem neúčinné / účinné s výjimkami
    db
      .select({ riskId: risks.id, id: controlTests.id, title: controlTests.title, code: controls.code, name: controls.name, result: controlTests.result, at: controlTests.performedAt })
      .from(riskControls)
      .innerJoin(risks, eq(risks.id, riskControls.riskId))
      .innerJoin(controls, eq(controls.id, riskControls.controlId))
      .innerJoin(controlTests, eq(controlTests.controlId, riskControls.controlId))
      .where(and(inRisks, eq(controlTests.status, "completed"), inArray(controlTests.result, ["ineffective", "effective_with_exceptions"]), sql`${controlTests.performedAt}::timestamptz > ${base}`)),
    // prošlé výjimky zranitelností na aktivech rizika
    db
      .select({ riskId: risks.id, id: assetVulnerabilities.id, cveId: assetVulnerabilities.cveId, asset: assets.name, assetId: assets.id, until: assetVulnerabilities.acceptedUntil, direct: ra.direct })
      .from(ra)
      .innerJoin(risks, eq(risks.id, ra.riskId))
      .innerJoin(assets, eq(assets.id, ra.assetId))
      .innerJoin(assetVulnerabilities, eq(assetVulnerabilities.assetId, ra.assetId))
      .where(and(inRisks, eq(assetVulnerabilities.status, "accepted"), sql`${assetVulnerabilities.acceptedUntil} < current_date`, sql`${assetVulnerabilities.acceptedUntil}::timestamptz > ${base}`)),
    // vyhodnocené dotazníky dodavatelů (navázané na riziko nebo dodavatele rizika) s odpověďmi „ne“
    db
      .select({ riskId: risks.id, id: supplierQuestionnaires.id, supplierId: suppliers.id, supplier: suppliers.name, title: supplierQuestionnaires.title, answers: supplierQuestionnaires.answers, at: supplierQuestionnaires.evaluatedAt })
      .from(supplierQuestionnaires)
      .innerJoin(suppliers, eq(suppliers.id, supplierQuestionnaires.supplierId))
      .innerJoin(
        risks,
        or(eq(risks.id, supplierQuestionnaires.riskId), sql`exists (select 1 from ${supplierRisks} sr where sr.supplier_id = ${suppliers.id} and sr.risk_id = ${risks.id})`),
      )
      .where(and(inRisks, eq(risks.companyId, suppliers.companyId), sql`${supplierQuestionnaires.evaluatedAt} > ${base}`)),
    // přijaté / navázané scénáře z dat, jejichž doložené skutečnosti se po rozhodnutí změnily (v1.18, ADR-115)
    db
      .select({
        riskId: risks.id,
        template: riskScenarioProposals.templateKey,
        asset: assets.name,
        at: riskScenarioProposals.fingerprintChangedAt,
        higher: sql<boolean>`(${riskScenarioProposals.impact} * ${riskScenarioProposals.likelihood}) > coalesce(${risks.impact} * ${risks.likelihood}, 0)`,
        pImpact: riskScenarioProposals.impact,
        pLikelihood: riskScenarioProposals.likelihood,
      })
      .from(riskScenarioProposals)
      .innerJoin(risks, eq(risks.id, riskScenarioProposals.riskId))
      .innerJoin(assets, eq(assets.id, riskScenarioProposals.primaryAssetId))
      .where(
        and(
          inRisks,
          inArray(riskScenarioProposals.status, ["accepted", "linked"]),
          sql`${riskScenarioProposals.decidedFingerprint} is not null and ${riskScenarioProposals.decidedFingerprint} <> ${riskScenarioProposals.fingerprint}`,
          gt(riskScenarioProposals.fingerprintChangedAt, base),
        ),
      ),
    // nesplněné průběžné monitory navázaných opatření – poslední běh nesplněn a nesplnění po základu (v1.20, ADR-117)
    db
      .select({
        riskId: risks.id,
        monitorId: controlMonitors.id,
        monitor: controlMonitors.name,
        controlId: controls.id,
        code: controls.code,
        name: controls.name,
        effectiveness: controls.effectiveness,
        summary: controlMonitors.lastSummary,
        at: sql<Date>`(select max(${controlMonitorRuns.runAt}) from ${controlMonitorRuns} where ${controlMonitorRuns.monitorId} = ${controlMonitors.id} and ${controlMonitorRuns.result} = 'fail')`,
      })
      .from(riskControls)
      .innerJoin(risks, eq(risks.id, riskControls.riskId))
      .innerJoin(controls, eq(controls.id, riskControls.controlId))
      .innerJoin(controlMonitors, eq(controlMonitors.controlId, riskControls.controlId))
      .where(
        and(
          inRisks,
          eq(controlMonitors.enabled, true),
          eq(controlMonitors.lastResult, "fail"),
          sql`exists (select 1 from ${controlMonitorRuns} where ${controlMonitorRuns.monitorId} = ${controlMonitors.id} and ${controlMonitorRuns.result} = 'fail' and ${controlMonitorRuns.runAt} > ${base})`,
        ),
      ),
    // překročené KRI, které sledují schopnost přijatého / navázaného scénáře rizika (v1.23, ADR-120)
    db
      .select({ riskId: risks.id, template: riskScenarioProposals.templateKey, key: kriSettings.key, at: kriSettings.breachedSince })
      .from(riskScenarioProposals)
      .innerJoin(risks, eq(risks.id, riskScenarioProposals.riskId))
      .innerJoin(kriSettings, and(eq(kriSettings.companyId, risks.companyId), eq(kriSettings.enabled, true), sql`${kriSettings.breachedSince} is not null`))
      .where(and(inRisks, inArray(riskScenarioProposals.status, ["accepted", "linked"]), gt(kriSettings.breachedSince, base))),
  ]);

  for (const i of preferDirect([...incDirect.map((x) => ({ ...x, direct: true })), ...incAsset]))
    add(i.riskId, { kind: "incident", at: iso(i.at), link: `/incidents/${i.id}`, title: `${i.code ? `${i.code} ` : ""}${i.title}`, detail: i.kind, count: 1, strong: i.kind === "incident" && i.direct, ...ind(i.direct) });
  for (const f of findings)
    add(f.riskId, { kind: "audit_finding", at: iso(f.at), link: `/audits/${f.auditId}`, title: `${f.code ? `${f.code} ` : ""}${f.title}`, detail: f.severity, count: 1, strong: f.severity === "major" });
  for (const ch of preferDirect([...chDirect.map((x) => ({ ...x, direct: true })), ...chAsset]))
    add(ch.riskId, { kind: "change", at: iso(ch.at), link: `/isms/changes/${ch.id}`, title: `${ch.code ? `${ch.code} ` : ""}${ch.title}`, detail: null, count: 1, strong: false, ...ind(ch.direct) });
  for (const s of soc)
    add(s.riskId, { kind: "soc", at: iso(s.at), link: null, title: "", detail: s.exploit ? "exploit" : s.escalated ? "escalated" : "true_positive", count: s.n, strong: s.exploit || s.escalated > 0, ...ind(s.direct) });
  for (const v of vulns) add(v.riskId, { kind: "vuln", at: iso(v.at), link: null, title: "", detail: (v.cves ?? []).join(", "), count: v.n, strong: true, ...ind(v.direct) });
  for (const ct of tests)
    add(ct.riskId, { kind: "control_test", at: iso(ct.at), link: `/controls/tests/${ct.id}`, title: `${ct.code ? `${ct.code} ` : ""}${ct.name}${ct.title ? ` – ${ct.title}` : ""}`, detail: ct.result, count: 1, strong: ct.result === "ineffective" });
  for (const e of preferDirect(expired)) add(e.riskId, { kind: "exception", at: iso(e.until), link: `/assets/${e.assetId}`, title: `${e.cveId} · ${e.asset}`, detail: e.until, count: 1, strong: false, ...ind(e.direct) });
  const seenQ = new Set<string>();
  for (const q of quest) {
    if (seenQ.has(`${q.riskId}|${q.id}`)) continue;
    seenQ.add(`${q.riskId}|${q.id}`);
    const no = Object.values(q.answers ?? {}).filter((a) => a?.value === "no").length;
    if (!no) continue;
    add(q.riskId, { kind: "supplier", at: iso(q.at), link: `/suppliers/${q.supplierId}`, title: `${q.supplier} – ${q.title}`, detail: String(no), count: no, strong: false });
  }
  for (const x of scen)
    add(x.riskId, {
      kind: "scenario",
      at: iso(x.at),
      link: "/risks/scenarios?tab=decided",
      title: `${RISK_SCENARIO_LABELS.template[x.template as keyof typeof RISK_SCENARIO_LABELS.template] ?? x.template}: ${x.asset}`,
      detail: `${x.pImpact}×${x.pLikelihood}`,
      count: 1,
      strong: !!x.higher,
    });
  for (const m of mons)
    add(m.riskId, {
      kind: "control_monitor",
      at: iso(m.at),
      link: `/controls/${m.controlId}`,
      title: `${m.code ? `${m.code} ` : ""}${m.name}${m.monitor ? ` – ${m.monitor}` : ""}`,
      detail: m.summary,
      count: 1,
      strong: m.effectiveness === "effective",
    });
  const seenKri = new Set<string>();
  for (const k of kris) {
    const meta = KRI_META[k.key as KriKey];
    if (!meta?.capability || !templateByKey(k.template)?.capabilities.includes(meta.capability) || seenKri.has(`${k.riskId}|${k.key}`)) continue;
    seenKri.add(`${k.riskId}|${k.key}`);
    add(k.riskId, { kind: "kri", at: iso(k.at), link: "/risks/appetite", title: RISK_APPETITE_LABELS.kri[k.key as KriKey], detail: k.key, count: 1, strong: false });
  }
  // ukazatele u rizika (v1.170, ADR-257): poslední hodnota ve varování / překročení, zapsaná po posledním hodnocení
  const kriRows = await db.execute(sql`
    select distinct on (k.id) k.risk_id, k.id, k.name, k.unit, k.direction, k.warn, k.alert, v.value, v.measured_at::text as measured_at, v.created_at,
      coalesce(greatest(r.assessed_at, r.reviewed_at), r.created_at) as baseline
    from ${riskKris} k join ${risks} r on r.id = k.risk_id join ${riskKriValues} v on v.kri_id = k.id
    where k.risk_id in (${idList}) and r.status <> 'closed'
    order by k.id, v.measured_at desc, v.created_at desc`);
  for (const k of kriRows as unknown as { risk_id: string; name: string; unit: string | null; direction: "max" | "min"; warn: number; alert: number; value: number; created_at: Date; baseline: Date }[]) {
    const band = riskKriBand(k, k.value);
    if (band === "ok") continue;
    const value = `${k.value}${k.unit ? ` ${k.unit}` : ""}`;
    if (new Date(k.created_at) > new Date(k.baseline)) add(k.risk_id, { kind: "kri", at: iso(new Date(k.created_at)), link: `/risks/${k.risk_id}?tab=kri`, title: k.name, detail: value, count: 1, strong: band === "alert" });
    else {
      // překročení trvá i po rozhodnutí vlastníka – po 30 dnech nový podnět (v1.175, ADR-262)
      const again = new Date(new Date(k.baseline).getTime() + RISK_TRIGGER_DUE_DAYS * 86_400_000);
      if (again <= now) add(k.risk_id, { kind: "kri", at: iso(again), link: `/risks/${k.risk_id}?tab=kri`, title: k.name, detail: `${value} (≥ ${RISK_TRIGGER_DUE_DAYS} d)`, count: 1, strong: band === "alert" });
    }
  }
  // otevřené nálezy bezpečnostních testů (střední a vyšší) na aktivech rizika nebo u navázaných opatření (v1.63, ADR-157)
  const secRows = await db.execute<{ risk_id: string; n: number; high: number; at: Date; titles: string[]; direct: boolean }>(sql`
    select x.risk_id, count(distinct f.id)::int as n,
      count(distinct f.id) filter (where f.severity in ('critical','high'))::int as high,
      max(f.first_seen_at) as at, (array_agg(distinct f.title))[1:3] as titles, bool_or(x.direct) as direct
    from (
      select ra.risk_id, f.id as fid, ra.direct from ${raSql} ra join ${secTestFindings} f on f.asset_id = ra.asset_id
      union
      select rc.risk_id, f.id, true from ${riskControls} rc join ${secTestFindings} f on f.control_id = rc.control_id
    ) x
    join ${secTestFindings} f on f.id = x.fid
    join ${risks} r on r.id = x.risk_id
    where x.risk_id in (${sql.join(riskIds.map((i) => sql`${i}`), sql`, `)}) and r.status <> 'closed'
      and f.status = 'open' and f.severity in ('critical','high','medium')
      and f.first_seen_at > coalesce(greatest(r.assessed_at, r.reviewed_at), r.created_at)
    group by x.risk_id`);
  for (const s of secRows as unknown as { risk_id: string; n: number; high: number; at: Date; titles: string[]; direct: boolean }[])
    add(s.risk_id, { kind: "sectest", at: iso(s.at), link: "/security-tests", title: (s.titles ?? []).join(" · "), detail: `${s.n} (${s.high} krit./vys.)`, count: s.n, strong: s.high > 0, ...ind(s.direct) });
  // otevřené vysoké a střední nálezy konfigurace serverů ze sběrače na aktivech rizika (v1.65, ADR-158)
  const hostRows = await db.execute<{ risk_id: string; n: number; high: number; at: Date; host: string; direct: boolean }>(sql`
    select ra.risk_id, count(distinct f.id)::int as n,
      count(distinct f.id) filter (where f.severity = 'high')::int as high,
      max(f.first_seen_at) as at, min(i.hostname) as host, bool_or(ra.direct) as direct
    from ${raSql} ra
    join ${hostFindings} f on f.asset_id = ra.asset_id
    join ${hostInventories} i on i.id = f.inventory_id
    join ${risks} r on r.id = ra.risk_id
    where ra.risk_id in (${sql.join(riskIds.map((i) => sql`${i}`), sql`, `)}) and r.status <> 'closed'
      and f.status = 'open' and f.severity in ('high','medium')
      and f.first_seen_at > coalesce(greatest(r.assessed_at, r.reviewed_at), r.created_at)
    group by ra.risk_id`);
  for (const s of hostRows as unknown as { risk_id: string; n: number; high: number; at: Date; host: string; direct: boolean }[])
    add(s.risk_id, { kind: "host_finding", at: iso(s.at), link: "/findings?source=host", title: s.host, detail: `${s.n} (${s.high} vys.)`, count: s.n, strong: s.high > 0, ...ind(s.direct) });
  // zranitelnosti vlastních produktů (CRA) navázané na riziko: dotčené nebo v šetření, změněné po základu (v1.88, ADR-183)
  const craRows = await db.execute<{ risk_id: string; n: number; affected: number; at: Date; ids: string[]; product_id: string }>(sql`
    select f.risk_id, count(*)::int as n, count(*) filter (where f.status = 'affected')::int as affected,
      max(f.updated_at) as at, (array_agg(distinct f.vuln_id))[1:5] as ids, min(f.product_id::text) as product_id
    from cra_findings f join ${risks} r on r.id = f.risk_id
    where f.risk_id in (${sql.join(riskIds.map((i) => sql`${i}`), sql`, `)}) and r.status <> 'closed' and not f.gone
      and f.status in ('affected','under_investigation')
      and f.updated_at > coalesce(greatest(r.assessed_at, r.reviewed_at), r.created_at)
    group by f.risk_id`);
  for (const s of craRows as unknown as { risk_id: string; n: number; affected: number; at: Date; ids: string[]; product_id: string }[])
    add(s.risk_id, { kind: "cra_finding", at: iso(s.at), link: `/cra/${s.product_id}`, title: (s.ids ?? []).join(", "), detail: `${s.n} (${s.affected} dotčeno)`, count: s.n, strong: s.affected > 0 });
  for (const l of out.values()) l.sort((a, b) => b.at.localeCompare(a.at));
  return out;
}
