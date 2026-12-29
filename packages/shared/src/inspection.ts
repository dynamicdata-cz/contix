import { z } from "zod";
import type { CoverageRow } from "./coverage";
import type { FrameworkId } from "./frameworks";

/* ============================================================
 * Zkušební kontrola (v1.232, ADR-304): „generálka“ před kontrolou NÚKIB nebo auditem. CONTIX jako kontrolor
 * náhodně vybere použitelné požadavky rámce (rovnoměrně z oddílů), ke každému chce důkaz a podle evidence
 * (opatření, míra shody, dokumentace, důkazy a jejich platnost, závažné nálezy) navrhne zjištění. Uživatel
 * zaznamená, co by kontrolorovi předložil, a výsledek potvrdí nebo změní. Výstupem je protokol.
 * ============================================================ */

export const INSPECTION_VERDICTS = ["fulfilled", "partial", "not_fulfilled", "not_evidenced"] as const;
export type InspectionVerdict = (typeof INSPECTION_VERDICTS)[number];
export const INSPECTION_STATUSES = ["running", "done"] as const;
export type InspectionStatus = (typeof INSPECTION_STATUSES)[number];

/** Důvody automatického zjištění (i18n klíče insp.reason.*). */
export const INSPECTION_REASONS = [
  "no_control",
  "no_document",
  "draft_document",
  "not_compliant",
  "partial_compliance",
  "not_assessed",
  "no_evidence",
  "evidence_expired",
  "serious_findings",
  "ai_missing",
  "ai_partial",
  "ok_controls",
  "ok_documents",
  "ok_evidence",
] as const;
export type InspectionReason = (typeof INSPECTION_REASONS)[number];

export const InspectionInput = z.object({
  title: z.string().trim().max(300).optional(),
  sampleSize: z.number().int().min(3).max(60).default(15),
  /** all = náhodně ze všech, weak = přednostně požadavky s mezerami (tvrdší kontrolor). */
  focus: z.enum(["all", "weak"]).default("all"),
  companyId: z.string().uuid().optional(),
});
export type InspectionInput = z.input<typeof InspectionInput>;

export const InspectionItemPatch = z.object({
  verdict: z.enum(INSPECTION_VERDICTS).nullable().optional(),
  /** Co by uživatel kontrolorovi předložil / poznámka. */
  answer: z.string().trim().max(4000).optional(),
});
export type InspectionItemPatch = z.input<typeof InspectionItemPatch>;

export const InspectionFinishInput = z.object({
  /** Vytvořit úkoly k požadavkům se zjištěním „nesplněno“ / „nedoloženo“. */
  createTasks: z.boolean().default(false),
  note: z.string().trim().max(4000).optional(),
});
export type InspectionFinishInput = z.input<typeof InspectionFinishInput>;

export interface InspectionEvidence {
  id: string;
  title: string;
  validUntil: string | null;
}

export interface InspectionAuto {
  verdict: InspectionVerdict;
  reasons: InspectionReason[];
}

/** Návrh zjištění kontrolora z pokrytí požadavku a důkazů (dnešní datum `today` ve tvaru YYYY-MM-DD). */
export function inspectRequirement(row: Pick<CoverageRow, "controls" | "docs" | "docState" | "compliance" | "findingsSerious">, evidence: InspectionEvidence[], today: string): InspectionAuto {
  const reasons: InspectionReason[] = [];
  const hasCtl = row.controls.length > 0;
  const activeDocs = row.docs.filter((d) => d.status === "active");
  const valid = evidence.filter((e) => !e.validUntil || e.validUntil >= today);
  if (!hasCtl) reasons.push("no_control");
  if (!row.docs.length) reasons.push("no_document");
  else if (!activeDocs.length) reasons.push("draft_document");
  if (row.docState === "missing") reasons.push("ai_missing");
  else if (row.docState === "partial") reasons.push("ai_partial");
  if (hasCtl) {
    if (row.compliance === "non_compliant") reasons.push("not_compliant");
    else if (row.compliance === "partial") reasons.push("partial_compliance");
    else if (row.compliance === "not_assessed") reasons.push("not_assessed");
  }
  if (!evidence.length) reasons.push("no_evidence");
  else if (!valid.length) reasons.push("evidence_expired");
  if ((row.findingsSerious ?? 0) > 0) reasons.push("serious_findings");

  let verdict: InspectionVerdict;
  if (!hasCtl && !row.docs.length && !evidence.length) verdict = "not_evidenced";
  else if (row.compliance === "non_compliant" || (!hasCtl && !activeDocs.length)) verdict = "not_fulfilled";
  else if (row.compliance === "compliant" && activeDocs.length > 0 && valid.length > 0 && !(row.findingsSerious ?? 0) && row.docState !== "missing") verdict = "fulfilled";
  else verdict = "partial";

  if (verdict === "fulfilled") {
    reasons.push("ok_controls", "ok_documents", "ok_evidence");
    if (row.docState === "partial") return { verdict: "partial", reasons };
  }
  return { verdict, reasons };
}

/** Deterministický generátor (mulberry32) – výběr jde zopakovat ze stejného semínka. */
export function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Výběr požadavků: rovnoměrně z oddílů (kontrolor projde celou vyhlášku), v oddílu náhodně.
 * `weak` = v oddílu nejdřív požadavky s mezerami (tvrdší kontrolor).
 */
export function sampleRequirements(rows: Pick<CoverageRow, "id" | "section" | "applicable" | "gaps">[], n: number, seed: number, focus: "all" | "weak" = "all"): string[] {
  const rnd = seededRandom(seed);
  const bySection = new Map<string, string[]>();
  const weak = new Set(rows.filter((r) => r.gaps.length > 0).map((r) => r.id));
  for (const r of rows) if (r.applicable) bySection.set(r.section, [...(bySection.get(r.section) ?? []), r.id]);
  const pools = [...bySection.values()].map((ids) => {
    const shuffled = [...ids];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
    }
    return focus === "weak" ? [...shuffled.filter((x) => weak.has(x)), ...shuffled.filter((x) => !weak.has(x))] : shuffled;
  });
  // pořadí oddílů náhodně, pak kolem dokola
  for (let i = pools.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pools[i], pools[j]] = [pools[j]!, pools[i]!];
  }
  const out: string[] = [];
  while (out.length < n && pools.some((p) => p.length)) for (const p of pools) if (p.length && out.length < n) out.push(p.shift()!);
  return out;
}

export interface InspectionItemDto {
  id: string;
  order: number;
  requirementId: string;
  ref: string;
  section: string;
  sectionTitle: string;
  text: string;
  auto: InspectionAuto;
  verdict: InspectionVerdict | null;
  answer: string;
  answeredByName: string | null;
  answeredAt: string | null;
  /** Co CONTIX k požadavku eviduje (podklad pro odpověď). */
  controls: { id: string; code: string | null; name: string }[];
  documents: { id: string; code: string | null; title: string; status: string }[];
  evidence: InspectionEvidence[];
}

export interface InspectionSummary {
  total: number;
  answered: number;
  byVerdict: Record<InspectionVerdict, number>;
  /** Skóre 0–100: splněno 1, částečně 0,5, jinak 0 (z rozhodnutých, jinak z automatických zjištění). */
  score: number | null;
}

export interface InspectionDto {
  id: string;
  code: string;
  companyId: string;
  title: string;
  framework: FrameworkId;
  focus: "all" | "weak";
  status: InspectionStatus;
  seed: number;
  note: string | null;
  createdAt: string;
  createdByName: string | null;
  finishedAt: string | null;
  summary: InspectionSummary;
  items: InspectionItemDto[];
}

export type InspectionListItem = Omit<InspectionDto, "items">;

export function summarizeInspection(items: Pick<InspectionItemDto, "auto" | "verdict">[]): InspectionSummary {
  const byVerdict = Object.fromEntries(INSPECTION_VERDICTS.map((v) => [v, 0])) as Record<InspectionVerdict, number>;
  let pts = 0;
  for (const i of items) {
    const v = i.verdict ?? i.auto.verdict;
    byVerdict[v]++;
    pts += v === "fulfilled" ? 1 : v === "partial" ? 0.5 : 0;
  }
  return { total: items.length, answered: items.filter((i) => i.verdict != null).length, byVerdict, score: items.length ? Math.round((pts / items.length) * 100) : null };
}

export const inspectionCode = (n: number) => `ZK-${String(n).padStart(3, "0")}`;
