/* ============================================================
 * Stroj času (v1.233, ADR-305): stav organizace k libovolnému dni – rizika, opatření, prohlášení o aplikovatelnosti
 * (míra shody požadavků hlavního rámce) a platné dokumenty – a co se od té doby změnilo.
 * Rizika, opatření a SoA z denních snímků (od nasazení v1.233; auditní log ukládá jen nové hodnoty, ne původní
 * stav, takže starší stav nejde spolehlivě dopočítat). Dokumenty přesně z historie verzí.
 * ============================================================ */

import type { Compliance } from "./controls";

export interface StateRisk {
  id: string;
  code: string | null;
  name: string;
  status: string;
  score: number | null;
  level: string | null;
  residualScore: number | null;
  residualLevel: string | null;
  treatment: string | null;
}

export interface StateControl {
  id: string;
  code: string | null;
  name: string;
  status: string;
  effectiveness: string;
}

export interface StateRequirement {
  id: string;
  ref: string;
  applicable: boolean;
  compliance: Compliance;
}

/** Obsah denního snímku. */
export interface StateSnapshotData {
  framework: string | null;
  risks: StateRisk[];
  controls: StateControl[];
  requirements: StateRequirement[];
}

export interface StateDocument {
  id: string;
  code: string | null;
  title: string;
  version: string;
  effectiveFrom: string | null;
  approvedAt: string | null;
}

export type ChangeKind = "added" | "removed" | "changed" | "same";

export interface StateChange<T> {
  kind: ChangeKind;
  then: T | null;
  now: T | null;
  /** Změněná pole (u changed). */
  fields: string[];
}

export interface TimeMachineDto {
  /** Požadovaný den. */
  date: string;
  /** Den snímku, ze kterého se vychází (nejbližší dřívější), nebo null – pro ten den snímek není. */
  snapshotDay: string | null;
  /** Nejstarší dostupný snímek. */
  firstSnapshotDay: string | null;
  framework: string | null;
  risks: StateChange<StateRisk>[];
  controls: StateChange<StateControl>[];
  requirements: StateChange<StateRequirement>[];
  /** Dokumenty platné k danému dni (z historie verzí) a jejich dnešní platná verze. */
  documents: { then: StateDocument | null; now: StateDocument | null; kind: ChangeKind }[];
  summary: {
    risks: Record<ChangeKind, number>;
    controls: Record<ChangeKind, number>;
    requirements: Record<ChangeKind, number>;
    documents: Record<ChangeKind, number>;
    /** Míra shody (splněno / použitelné) tehdy a dnes v %. */
    complianceThen: number | null;
    complianceNow: number | null;
  };
}

const empty = (): Record<ChangeKind, number> => ({ added: 0, removed: 0, changed: 0, same: 0 });

/** Porovnání dvou seznamů podle id; `keys` = sledovaná pole. */
export function diffState<T extends { id: string }>(then: T[], now: T[], keys: (keyof T)[]): StateChange<T>[] {
  const a = new Map(then.map((x) => [x.id, x]));
  const b = new Map(now.map((x) => [x.id, x]));
  const out: StateChange<T>[] = [];
  for (const [id, t] of a) {
    const n = b.get(id) ?? null;
    if (!n) out.push({ kind: "removed", then: t, now: null, fields: [] });
    else {
      const fields = keys.filter((k) => JSON.stringify(t[k] ?? null) !== JSON.stringify(n[k] ?? null)).map(String);
      out.push({ kind: fields.length ? "changed" : "same", then: t, now: n, fields });
    }
  }
  for (const [id, n] of b) if (!a.has(id)) out.push({ kind: "added", then: null, now: n, fields: [] });
  const order: Record<ChangeKind, number> = { changed: 0, added: 1, removed: 2, same: 3 };
  return out.sort((x, y) => order[x.kind] - order[y.kind]);
}

export function countKinds(xs: { kind: ChangeKind }[]): Record<ChangeKind, number> {
  const c = empty();
  for (const x of xs) c[x.kind]++;
  return c;
}

/** Míra shody v %: splněno / použitelné posouzené (bez „nepoužitelné“). */
export function complianceRate(reqs: StateRequirement[]): number | null {
  const app = reqs.filter((r) => r.applicable && r.compliance !== "not_applicable");
  if (!app.length) return null;
  const pts = app.reduce((s, r) => s + (r.compliance === "compliant" ? 1 : r.compliance === "partial" ? 0.5 : 0), 0);
  return Math.round((pts / app.length) * 100);
}

/** Retence denních snímků: posledních 400 dní každý den, starší jen první den v měsíci. */
export function keepSnapshotDay(day: string, today: string): boolean {
  const age = (Date.parse(today) - Date.parse(day)) / 86_400_000;
  return age <= 400 || day.endsWith("-01");
}
