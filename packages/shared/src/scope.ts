import type { AssetClass, ScopeState } from "./asset";

/**
 * Stanovený rozsah řízení kybernetické bezpečnosti (§ 12 zákona č. 264/2025 Sb., v1.138, ADR-227).
 *
 * Primární aktivum se posoudí (`in_scope` / `excluded` s důvodem); neposouzené se podle § 12 odst. 4 počítá do rozsahu.
 * Podpůrné aktivum je v rozsahu, když podporuje (vazba `asset_links`) aspoň jedno primární aktivum v rozsahu;
 * podpůrné aktivum bez vazby ještě nebylo určeno, a proto se podle § 12 odst. 4 také počítá do rozsahu.
 * Přehled se počítá při čtení, nepersistuje se.
 */

/** Rozsah se přezkoumává pravidelně (§ 12 odst. 5) – CONTIX upozorní po 12 měsících od posledního posouzení. */
export const SCOPE_REVIEW_MONTHS = 12;

const INACTIVE = new Set(["retired", "disposed"]);

export interface ScopeAssetInput {
  id: string;
  name: string;
  assetType: string;
  assetClass: AssetClass;
  criticality: string;
  lifecycleStatus: string;
  scopeState: ScopeState;
  scopeReason: string | null;
  scopeReviewedAt: string | null;
}

export interface ScopeLinkInput {
  primaryId: string;
  supportingId: string;
}

/** Podpůrné aktivum: `in_scope` = podporuje primární aktivum v rozsahu, `unlinked` = bez vazby (počítá se do rozsahu), `outside` = jen vyjmutá primární aktiva. */
export type SupportingScope = "in_scope" | "unlinked" | "outside";

export interface ScopePrimaryRow {
  id: string;
  name: string;
  assetType: string;
  criticality: string;
  scopeState: ScopeState;
  scopeReason: string | null;
  scopeReviewedAt: string | null;
  /** Počet určených podpůrných aktiv (aktivních). */
  supportingCount: number;
}

export interface ScopeSupportingRow {
  id: string;
  name: string;
  assetType: string;
  criticality: string;
  state: SupportingScope;
  /** Názvy primárních aktiv, která podporuje. */
  primaries: string[];
}

export const SCOPE_GAP_KINDS = ["unassessed", "excluded_no_reason", "no_supporting", "unlinked_supporting", "review_due"] as const;
export type ScopeGapKind = (typeof SCOPE_GAP_KINDS)[number];

export interface ScopeOverview {
  counts: {
    primaryInScope: number;
    primaryExcluded: number;
    primaryUnassessed: number;
    supportingInScope: number;
    supportingUnlinked: number;
    supportingOutside: number;
    /** Aktiva, která jsou ve stanoveném rozsahu včetně neposouzených a neurčených (§ 12 odst. 4). */
    totalInScope: number;
  };
  primary: ScopePrimaryRow[];
  supporting: ScopeSupportingRow[];
  gaps: { kind: ScopeGapKind; n: number }[];
  /** Poslední posouzení rozsahu u primárního aktiva. */
  lastReviewedAt: string | null;
  reviewDue: boolean;
}

function monthsBefore(d: Date, months: number): Date {
  const x = new Date(d);
  x.setMonth(x.getMonth() - months);
  return x;
}

/** Přehled stanoveného rozsahu nad aktivními aktivy společnosti. */
export function scopeOverview(assets: ScopeAssetInput[], links: ScopeLinkInput[], now = new Date()): ScopeOverview {
  const active = assets.filter((a) => !INACTIVE.has(a.lifecycleStatus));
  const byId = new Map(active.map((a) => [a.id, a]));
  const primaries = active.filter((a) => a.assetClass === "primary");
  const supportingAssets = active.filter((a) => a.assetClass === "supporting");
  const validLinks = links.filter((l) => byId.get(l.primaryId)?.assetClass === "primary" && byId.get(l.supportingId)?.assetClass === "supporting");

  const supportOf = new Map<string, number>();
  const primariesOf = new Map<string, string[]>();
  for (const l of validLinks) {
    supportOf.set(l.primaryId, (supportOf.get(l.primaryId) ?? 0) + 1);
    primariesOf.set(l.supportingId, [...(primariesOf.get(l.supportingId) ?? []), l.primaryId]);
  }

  const primary: ScopePrimaryRow[] = primaries
    .map((a) => ({
      id: a.id,
      name: a.name,
      assetType: a.assetType,
      criticality: a.criticality,
      scopeState: a.scopeState,
      scopeReason: a.scopeReason,
      scopeReviewedAt: a.scopeReviewedAt,
      supportingCount: supportOf.get(a.id) ?? 0,
    }))
    .sort((x, y) => x.name.localeCompare(y.name, "cs"));

  const supporting: ScopeSupportingRow[] = supportingAssets
    .map((a) => {
      const pIds = primariesOf.get(a.id) ?? [];
      const state: SupportingScope = !pIds.length ? "unlinked" : pIds.some((p) => byId.get(p)?.scopeState !== "excluded") ? "in_scope" : "outside";
      return {
        id: a.id,
        name: a.name,
        assetType: a.assetType,
        criticality: a.criticality,
        state,
        primaries: pIds.map((p) => byId.get(p)?.name ?? "").filter(Boolean).sort((x, y) => x.localeCompare(y, "cs")),
      };
    })
    .sort((x, y) => x.name.localeCompare(y.name, "cs"));

  const n = (pred: (x: ScopePrimaryRow) => boolean) => primary.filter(pred).length;
  const s = (st: SupportingScope) => supporting.filter((x) => x.state === st).length;
  const counts = {
    primaryInScope: n((x) => x.scopeState === "in_scope"),
    primaryExcluded: n((x) => x.scopeState === "excluded"),
    primaryUnassessed: n((x) => x.scopeState === "unassessed"),
    supportingInScope: s("in_scope"),
    supportingUnlinked: s("unlinked"),
    supportingOutside: s("outside"),
    totalInScope: 0,
  };
  counts.totalInScope = counts.primaryInScope + counts.primaryUnassessed + counts.supportingInScope + counts.supportingUnlinked;

  const reviewed = primary.map((x) => x.scopeReviewedAt).filter((x): x is string => !!x).sort();
  const lastReviewedAt = reviewed.length ? reviewed[reviewed.length - 1]! : null;
  const reviewDue = primary.length > 0 && (!lastReviewedAt || new Date(lastReviewedAt) < monthsBefore(now, SCOPE_REVIEW_MONTHS));

  const gapCounts: Record<ScopeGapKind, number> = {
    unassessed: counts.primaryUnassessed,
    excluded_no_reason: n((x) => x.scopeState === "excluded" && !x.scopeReason?.trim()),
    no_supporting: n((x) => x.scopeState !== "excluded" && x.supportingCount === 0),
    unlinked_supporting: counts.supportingUnlinked,
    review_due: reviewDue ? 1 : 0,
  };
  const gaps = SCOPE_GAP_KINDS.filter((k) => gapCounts[k] > 0).map((kind) => ({ kind, n: gapCounts[kind] }));

  return { counts, primary, supporting, gaps, lastReviewedAt, reviewDue };
}

/** Vyjmutí z rozsahu musí mít důvod (§ 12 odst. 3) – vrací chybovou zprávu, nebo null. */
export function scopeInputProblem(assetClass: AssetClass, state: ScopeState | undefined, reason: string | null | undefined): string | null {
  if (state === undefined) return null;
  if (assetClass !== "primary" && state !== "unassessed") return "Stanovený rozsah se posuzuje jen u primárních aktiv";
  if (state === "excluded" && !reason?.trim()) return "U aktiva vyjmutého ze stanoveného rozsahu uveďte důvod vyjmutí";
  return null;
}
