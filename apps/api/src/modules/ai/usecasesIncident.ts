import { AI_REPORT_FIELDS, INCIDENT_LABELS, SIGNIFICANCE_AREAS, parseLessonTasks, parseSetFields, parseTextFields, profileOf, type AiItem, type AiUseCase } from "@contix/shared";
import { eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import { assets, incidentAssets, incidents } from "../../db/schema";
import { settingsFor } from "../../auth/scope";
import type { PreparedRequest } from "./service";
import { createLessonTasks, lessonTargets } from "../incidents/lessons";

/* ============================================================
 * Úlohy AI v1.134 (ADR-223): posouzení významnosti incidentu a návrh textů hlášení NÚKIB.
 * Bez AI zůstává ruční kontrolní seznam významnosti a šablona hlášení (buildIncidentReport).
 * Kontext bez jmen osob; výstup se validuje proti výčtům / seznamu polí; aplikace jen po rozhodnutí člověka.
 * ============================================================ */

export const INCIDENT_USE_CASES: AiUseCase[] = ["incident_significance", "incident_report_draft", "incident_lessons"];

const short = (t: string | null | undefined, n = 600) => (t ? (t.length > n ? `${t.slice(0, n)}…` : t) : null);
const msgs = (system: string, user: string): PreparedRequest["messages"] => [
  { role: "system", content: system },
  { role: "user", content: user },
];
const AREA_KEYS = SIGNIFICANCE_AREAS.map((a) => a.key);
const SIGNIFICANCE_SPEC = {
  inScope: { type: "bool" },
  cyberOrigin: { type: "bool" },
  intentExcluded: { type: "bool" },
  toleranceExceeded: { type: "bool" },
  significanceAreas: { type: "list", values: AREA_KEYS },
} as const;

async function facts(db: Db, i: typeof incidents.$inferSelect) {
  const affected = await db.select({ name: assets.name, type: assets.assetType, criticality: assets.criticality }).from(incidentAssets).innerJoin(assets, eq(assets.id, incidentAssets.targetId)).where(eq(incidentAssets.incidentId, i.id));
  return {
    title: i.title,
    kind: INCIDENT_LABELS.kind[i.kind as keyof typeof INCIDENT_LABELS.kind] ?? i.kind,
    category: INCIDENT_LABELS.category[i.category as keyof typeof INCIDENT_LABELS.category] ?? i.category,
    cause: INCIDENT_LABELS.cause[i.cause as keyof typeof INCIDENT_LABELS.cause] ?? i.cause,
    description: short(i.description, 2500),
    indicators: short(i.indicators, 1000),
    impactDescription: short(i.impactDescription, 1200),
    containment: short(i.containment, 1200),
    rootCause: short(i.rootCause, 800),
    lessonsLearned: short(i.lessonsLearned, 800),
    detectedAt: i.detectedAt,
    occurredAt: i.occurredAt,
    resolvedAt: i.resolvedAt,
    downtimeHours: i.downtimeHours,
    affectedUsers: i.affectedUsers,
    financialLoss: i.financialLoss,
    personalDataBreach: i.personalDataBreach,
    suspectedUnlawful: i.suspectedUnlawful,
    crossBorder: i.crossBorder,
    timeline: (i.timeline ?? []).slice(-15).map((x) => ({ at: x.at, text: short(x.text, 300) })),
    affectedAssets: affected,
  };
}

export async function prepareIncident(db: Db, useCase: AiUseCase, entityId: string, system: string, note: string, opts: { note?: string }): Promise<PreparedRequest | null> {
  const [i] = await db.select().from(incidents).where(eq(incidents.id, entityId));
  if (!i) return null;
  const entityName = i.code ? `${i.code} ${i.title}` : i.title;

  /* ---------- posouzení významnosti (§ 15 zákona, čl. 23 NIS2) ---------- */
  if (useCase === "incident_significance") {
    const s = await settingsFor(db, null, i.companyId);
    const areas = (i.significanceAreas ?? {}) as Record<string, boolean>;
    const current = {
      inScope: i.inScope,
      cyberOrigin: i.cyberOrigin,
      intentExcluded: i.intentExcluded,
      toleranceExceeded: i.toleranceExceeded,
      significanceAreas: AREA_KEYS.filter((k) => areas[k]),
    };
    const input = {
      incident: await facts(db, i),
      regime: profileOf(s).incidentRegime,
      tolerance: short(s.incidentTolerance, 2000),
      current,
      significanceAreas: Object.fromEntries(SIGNIFICANCE_AREAS.map((a) => [a.key, a.label])),
    };
    const user = [
      "Posuď významnost kybernetického bezpečnostního incidentu podle § 15 zákona č. 264/2025 Sb. (resp. čl. 23 NIS2):",
      "inScope – týká se regulované služby; cyberOrigin – příčinou je kybernetická hrozba; intentExcluded – jde výhradně o úmyslné jednání oprávněné osoby bez dopadu na službu (vylučuje hlášení);",
      "toleranceExceeded – dopad překročil únosnou míru újmy stanovenou organizací (tolerance); significanceAreas – které oblasti dopadu jsou významné (klíče ze significanceAreas).",
      "Vycházej jen z podkladů. Kde podklady nestačí, pole nenavrhuj a v summary napiš, jaké údaje chybějí (např. doba výpadku, počet uživatelů).",
      "V summary stručně zdůvodni závěr (významný / nevýznamný) a připomeň, že konečné rozhodnutí je na manažerovi kybernetické bezpečnosti.",
      "Schéma odpovědi:",
      '{"summary": "zdůvodnění a chybějící údaje", "significance": {"inScope": true, "cyberOrigin": true, "intentExcluded": false, "toleranceExceeded": true, "significanceAreas": ["operational", "users"]}, "reasons": {"toleranceExceeded": "proč"}}',
      "Incident (JSON):",
      JSON.stringify(input),
      note,
    ].join("\n");
    return {
      companyId: i.companyId,
      entityType: "incident",
      entityName,
      input: { ...input, note: opts.note ?? null },
      messages: msgs(system, user),
      validate: (raw) => {
        const p = parseSetFields(raw, SIGNIFICANCE_SPEC, current, "significance");
        return { summary: p.summary, items: p.items.map((x) => ({ kind: "set" as const, ...x })) };
      },
    };
  }

  /* ---------- návrh textů hlášení NÚKIB (jen prázdná pole) ---------- */
  if (useCase === "incident_report_draft") {
    const empty = AI_REPORT_FIELDS.filter((f) => !String((i as Record<string, unknown>)[f] ?? "").trim());
    const input = { incident: await facts(db, i), missingFields: empty };
    const user = [
      "Připrav podklady pro hlášení kybernetického bezpečnostního incidentu NÚKIB (vyhláška č. 410/2025 Sb.).",
      "Navrhni věcné texty jen pro pole v missingFields: description (popis události – co, kdy, jak zjištěno), impactDescription (dopad na službu, uživatele a data),",
      "containment (přijatá opatření k zvládnutí a obnově), indicators (indikátory kompromitace – jen ty, které jsou v podkladech), rootCause (příčina – jen pokud vyplývá z podkladů), lessonsLearned (poučení – jen u vyřešeného incidentu).",
      "Piš střízlivě, úředním stylem, bez jmen osob a bez spekulací. Co v podkladech není, nedoplňuj – pole vynech.",
      "V summary uveď, které povinné údaje hlášení zůstávají neznámé a je třeba je doplnit ručně.",
      "Schéma odpovědi:",
      '{"summary": "co chybí", "description": "…", "impactDescription": "…", "containment": "…", "indicators": "…", "rootCause": "…", "lessonsLearned": "…"}',
      "Incident (JSON):",
      JSON.stringify(input),
      note,
    ].join("\n");
    return {
      companyId: i.companyId,
      entityType: "incident",
      entityName,
      input: { ...input, note: opts.note ?? null },
      messages: msgs(system, user),
      validate: (raw) => {
        const p = parseTextFields(raw, empty, () => false);
        return { summary: p.summary, items: p.items.map((x) => ({ kind: "text" as const, ...x })) };
      },
    };
  }
  /* ---------- úkoly z poučení (v1.137, ADR-226) ---------- */
  if (useCase === "incident_lessons") {
    const tg = await lessonTargets(db, i.id);
    const targets = new Map<string, { kind: "control" | "risk"; label: string }>([
      ...tg.controls.map((x) => [x.id, { kind: "control" as const, label: `${x.code ? `${x.code} ` : ""}${x.name}` }] as const),
      ...tg.risks.map((x) => [x.id, { kind: "risk" as const, label: `${x.code ? `${x.code} ` : ""}${x.name}` }] as const),
    ]);
    const input = {
      incident: await facts(db, i),
      linkedControls: tg.controls.map((x) => ({ id: x.id, label: targets.get(x.id)!.label })),
      linkedRisks: tg.risks.map((x) => ({ id: x.id, label: targets.get(x.id)!.label })),
    };
    const user = [
      "Z poučení a průběhu incidentu navrhni konkrétní úkoly pro organizaci (§ 14 vyhl. 409/2025 Sb. – poučení a nápravná opatření): změny opatření, technická nastavení, školení, aktualizace postupů, přehodnocení rizik.",
      "Každý úkol: krátký název (sloveso), popis co a proč, priorita (low / medium / high). Pokud se úkol týká navázaného opatření nebo rizika, uveď jeho targetId z nabídky (linkedControls / linkedRisks); jinak targetId vynech.",
      "Navrhuj jen to, co z podkladů vyplývá; max. 8 úkolů. Rozhodnutí, které úkoly založit, je na člověku.",
      "Schéma odpovědi:",
      '{"summary": "hlavní poučení", "tasks": [{"title": "…", "description": "…", "priority": "high", "targetId": "id nebo null"}]}',
      "Incident (JSON):",
      JSON.stringify(input),
      note,
    ].join("\n");
    return {
      companyId: i.companyId,
      entityType: "incident",
      entityName,
      input: { ...input, note: opts.note ?? null },
      messages: msgs(system, user),
      validate: (raw) => {
        const p = parseLessonTasks(raw, i.id, targets);
        return { summary: p.summary, items: p.items.map((x) => ({ kind: "lesson_task" as const, ...x })) };
      },
    };
  }
  return null;
}

/** Aplikace přijatých položek (stejná pravidla jako ruční úprava; texty jen do prázdných polí, jinak se připojí). */
export async function applyIncident(db: Db, useCase: AiUseCase, entityId: string, chosen: AiItem[], userId: string | null = null) {
  if (useCase === "incident_lessons") {
    const items = chosen.filter((x) => x.kind === "lesson_task") as (AiItem & { kind: "lesson_task" })[];
    return { createdTasks: await createLessonTasks(db, entityId, items, userId) };
  }
  const [i] = await db.select().from(incidents).where(eq(incidents.id, entityId));
  if (!i) return {};
  const set: Record<string, unknown> = {};
  if (useCase === "incident_significance") {
    for (const it of chosen) {
      if (it.kind !== "set" || !(it.field in SIGNIFICANCE_SPEC) || it.value === null) continue;
      if (it.field === "significanceAreas") {
        const on = new Set(Array.isArray(it.value) ? it.value : []);
        set.significanceAreas = Object.fromEntries(AREA_KEYS.map((k) => [k, on.has(k)]));
      } else if (typeof it.value === "boolean") set[it.field] = it.value;
    }
  }
  if (useCase === "incident_report_draft") {
    for (const it of chosen) {
      if (it.kind !== "text" || it.field === "summary" || !(AI_REPORT_FIELDS as readonly string[]).includes(it.field)) continue;
      const cur = String((i as Record<string, unknown>)[it.field] ?? "").trim();
      set[it.field] = cur ? `${cur}\n\n${it.text}` : it.text;
    }
  }
  if (Object.keys(set).length) await db.update(incidents).set({ ...set, updatedAt: new Date() }).where(eq(incidents.id, entityId));
  return { updatedFields: Object.keys(set).length };
}
