/**
 * Cvičení z vlastních dat (v1.231, ADR-303): návrh tabletop scénáře z dosahu výpadku (ADR-302) a aktuálních
 * hrozeb organizace – skutečná aktiva, procesy s RTO, plány kontinuity a zneužívané zranitelnosti (KEV).
 * Čistá funkce; výsledek je návrh k úpravě, uloží se až jako běžné cvičení.
 */
import type { ImpactDto } from "./impact";

export const EXERCISE_GEN_KINDS = ["outage", "ransomware", "supplier"] as const;
export type ExerciseGenKind = (typeof EXERCISE_GEN_KINDS)[number];

export interface ExerciseGenInput {
  kind: ExerciseGenKind;
  impact: ImpactDto;
  /** Zneužívané zranitelnosti (KEV) na zasažených aktivech – kontext pro ransomware. */
  kev: { cveId: string; assetName: string; ransomware: boolean }[];
  /** Plány kontinuity, které kryjí zasažené procesy nebo aktiva. */
  plans: { id: string; name: string; rtoHours: number | null }[];
}

export interface ExerciseDraft {
  title: string;
  exerciseType: "tabletop";
  scenarioKey: string;
  scenario: string;
  objectives: { text: string }[];
  injects: { offsetMin: number; text: string; expected: string }[];
  planIds: string[];
  /** Na čem návrh stojí (pro náhled). */
  basis: { assets: number; processes: number; minRtoHours: number | null; kev: number; plans: number };
}

const h = (n: number) => (n < 24 ? `${n} h` : `${Math.round((n / 24) * 10) / 10} d`);
const list = (xs: string[], max = 3) => (xs.length <= max ? xs.join(", ") : `${xs.slice(0, max).join(", ")} a další (${xs.length - max})`);

/** Sestaví návrh cvičení. Texty česky (jako šablony scénářů v češtině). */
export function buildExerciseDraft(i: ExerciseGenInput): ExerciseDraft {
  const im = i.impact;
  const src = im.source.name;
  const affected = im.assets.filter((a) => a.depth > 0).map((a) => a.name);
  const procs = im.processes;
  const noPlan = procs.filter((p) => !p.plan).map((p) => p.name);
  const kev = i.kev.slice(0, 3);
  const planNames = i.plans.map((p) => p.name);

  const title =
    i.kind === "ransomware" ? `Ransomware: ${src}` : i.kind === "supplier" ? `Výpadek dodavatele ${src}` : `Výpadek: ${src}`;

  const opening =
    i.kind === "ransomware"
      ? `Útočník zašifroval ${src}${kev.length ? ` – pravděpodobně přes zneužívanou zranitelnost ${kev.map((k) => k.cveId).join(", ")}` : ""}.`
      : i.kind === "supplier"
        ? `Dodavatel ${src} je bez varování nedostupný a neuvádí odhad obnovy.`
        : `${src} neočekávaně přestal fungovat a příčina zatím není známá.`;
  const scenario = [
    opening,
    affected.length ? `Na výpadku závisí ${affected.length} dalších aktiv (${list(affected)}).` : "Podle evidence na něm další aktiva nezávisí – ověřte, zda evidence odpovídá skutečnosti.",
    procs.length
      ? `Zasažené procesy: ${procs.map((p) => `${p.name}${p.rtoHours != null ? ` (RTO ${h(p.rtoHours)})` : ""}`).join(", ")}.`
      : "Procesy s analýzou dopadů (BIA) zasaženy nejsou nebo nejsou k dispozici.",
    planNames.length ? `K dispozici jsou plány: ${list(planNames, 5)}.` : "Pro zasažené procesy není evidovaný plán kontinuity.",
    noPlan.length ? `Bez plánu: ${list(noPlan)}.` : null,
  ]
    .filter(Boolean)
    .join(" ");

  const objectives: { text: string }[] = [];
  for (const p of procs.filter((x) => x.rtoHours != null).slice(0, 2)) objectives.push({ text: `Obnovit proces ${p.name} do RTO ${h(p.rtoHours!)}` });
  if (planNames.length) objectives.push({ text: `Ověřit postup podle plánu ${planNames[0]}` });
  for (const p of noPlan.slice(0, 2)) objectives.push({ text: `Najít náhradní postup pro proces ${p}, který nemá plán kontinuity` });
  if (im.summary.reportHint) objectives.push({ text: "Rozhodnout o významnosti incidentu a hlášení NÚKIB v zákonné lhůtě" });
  if (i.kind === "supplier") objectives.push({ text: `Eskalovat výpadek u dodavatele ${src} podle smlouvy a ověřit kontakty` });
  if (i.kind === "ransomware") objectives.push({ text: "Izolovat zasažené systémy a ověřit dostupnost offline záloh" });
  objectives.push({ text: "Ověřit krizovou komunikaci s vedením a zaměstnanci" });

  const injects: ExerciseDraft["injects"] = [];
  injects.push({
    offsetMin: 0,
    text:
      i.kind === "ransomware"
        ? `Uživatelé hlásí zašifrované soubory a výkupní zprávu na ${src}.`
        : i.kind === "supplier"
          ? `Služby dodavatele ${src} nereagují, linka podpory nebere telefon.`
          : `Monitoring hlásí nedostupnost ${src}.`,
    expected: "Zapsat událost do evidence incidentů, aktivovat tým, určit vedoucího řešení.",
  });
  if (affected.length)
    injects.push({
      offsetMin: 15,
      text: `Přestávají fungovat i ${list(affected)}.`,
      expected: "Určit rozsah dopadu podle vazeb aktiv a procesů, informovat vlastníky procesů.",
    });
  if (i.kind === "ransomware")
    injects.push({
      offsetMin: 30,
      text: `Útočník e-mailem žádá výkupné a hrozí zveřejněním dat.${kev.some((k) => k.ransomware) ? " Zranitelnost je známá z ransomwarových kampaní." : ""}`,
      expected: "Nevyjednávat bez vedení, izolace, zajištění stop, posouzení úniku osobních údajů (GDPR), kontakt s policií.",
    });
  if (i.kind === "supplier")
    injects.push({
      offsetMin: 30,
      text: `Dodavatel ${src} odpoví, že obnova potrvá nejméně 48 hodin.`,
      expected: "Eskalace podle smlouvy, aktivace náhradního řešení, rozhodnutí vedení.",
    });
  injects.push({ offsetMin: 60, text: "Vedení chce vědět, kdy bude provoz obnoven a co to znamená pro zákazníky.", expected: "Odhad obnovy podle plánu a RTO, návrh komunikace." });
  if (im.summary.reportHint)
    injects.push({
      offsetMin: 120,
      text: "Uplynuly 2 hodiny od zjištění. Je to významný incident?",
      expected: "Posoudit významnost podle dopadu; při významném incidentu prvotní hlášení NÚKIB do 24 hodin od zjištění.",
    });
  for (const t of im.timeline.slice(0, 4)) {
    const names = t.processIds.map((id) => procs.find((p) => p.id === id)?.name).filter(Boolean) as string[];
    injects.push({
      offsetMin: Math.min(t.hours * 60, 60 * 24 * 7),
      text: `Uplynulo ${h(t.hours)} od výpadku – překročeno RTO procesu ${list(names)}.`,
      expected: "Náhradní postup podle plánu, rozhodnutí vedení o dalším postupu, záznam do průběhu.",
    });
  }
  injects.sort((a, b) => a.offsetMin - b.offsetMin);

  return {
    title: title.slice(0, 300),
    exerciseType: "tabletop",
    scenarioKey: `gen_${i.kind}`,
    scenario: scenario.slice(0, 10000),
    objectives: objectives.slice(0, 30).map((o) => ({ text: o.text.slice(0, 500) })),
    injects: injects.slice(0, 60).map((x) => ({ ...x, text: x.text.slice(0, 2000), expected: x.expected.slice(0, 2000) })),
    planIds: i.plans.map((p) => p.id).slice(0, 30),
    basis: { assets: im.assets.length, processes: procs.length, minRtoHours: im.summary.minRtoHours, kev: i.kev.length, plans: i.plans.length },
  };
}
