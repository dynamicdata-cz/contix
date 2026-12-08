/* ============================================================
 * Hierarchie rizik (v1.166, ADR-253): úroveň řízení (strategické → oblastní → provozní), nadřazené riziko
 * a systémy řízení (ISMS, kvalita, životní prostředí, BOZP, energie…). Souhrn se počítá zdola nahoru: každé riziko
 * nese nejhorší úroveň a počty rizik ve své větvi – bez ohledu na stupnici (3×3, 4×4, 5×5, vlastní metodika),
 * protože se sčítají úrovně CONTIX (nízké → kritické), na které se každá stupnice mapuje.
 * ============================================================ */
import type { ManagementSystem } from "./policies";
import { RISK_LEVELS, type RiskLevel } from "./risk";

export const RISK_TIERS = ["strategic", "area", "operational"] as const;
export type RiskTier = (typeof RISK_TIERS)[number];
/** Pořadí úrovně řízení (0 = nejvyšší). Nadřazené riziko musí být na vyšší úrovni než podřízené. */
export const tierRank = (t: RiskTier) => RISK_TIERS.indexOf(t);

/** Systémy řízení, ke kterým se riziko může vztahovat – stejný číselník jako u dokumentů (bez „obecné“). */
export const RISK_SYSTEMS = ["isms", "qms", "ems", "ohs", "enms", "privacy", "bcm"] as const satisfies readonly ManagementSystem[];
export type RiskSystem = (typeof RISK_SYSTEMS)[number];

export type LevelCounts = Record<RiskLevel | "unassessed", number>;
const emptyCounts = (): LevelCounts => ({ low: 0, medium: 0, high: 0, critical: 0, unassessed: 0 });
const worse = (a: RiskLevel | null, b: RiskLevel | null): RiskLevel | null => (!a ? b : !b ? a : RISK_LEVELS.indexOf(b) > RISK_LEVELS.indexOf(a) ? b : a);

export interface RiskTreeInput {
  id: string;
  code: string | null;
  name: string;
  tier: RiskTier;
  parentId: string | null;
  level: RiskLevel | null;
  residualLevel: RiskLevel | null;
  status: string;
  treatment: string | null;
  ownerPositionName: string | null;
  systems: RiskSystem[];
  /** Očekávaná roční ztráta (FAIR, Kč) – jen u kvantifikovaných rizik. */
  ale?: number | null;
}

export interface RiskTreeRollup {
  /** Počet rizik ve větvi bez samotného rizika. */
  descendants: number;
  /** Úrovně rizik ve větvi bez samotného rizika (aktuální hodnocení). */
  counts: LevelCounts;
  /** Nejhorší aktuální a zbytková úroveň ve větvi včetně samotného rizika. */
  worst: RiskLevel | null;
  worstResidual: RiskLevel | null;
  /** Rizika ve větvi (včetně samotného) s úrovní vysoké / kritické bez rozhodnutí o zvládání. */
  untreated: number;
  /** Systémy řízení dotčené ve větvi (včetně samotného rizika). */
  systems: RiskSystem[];
  /** Součet očekávané roční ztráty kvantifikovaných rizik větve (včetně samotného) a jejich počet (v1.167). */
  ale: number;
  quantified: number;
  /** Nejhorší aktuální úroveň mezi riziky pod ním (bez samotného rizika) – návrh hodnocení z větve (v1.168). */
  childWorst: RiskLevel | null;
}

export interface RiskTreeNode extends RiskTreeInput {
  depth: number;
  children: RiskTreeNode[];
  rollup: RiskTreeRollup;
  /** Strategické / oblastní riziko hodnocené níž než nejhorší riziko pod ním (nebo nehodnocené) – v1.168. */
  underrated: boolean;
}

/** Je riziko hodnocené níž, než ukazuje jeho větev? (jen strategická a oblastní rizika s hodnocenými podřízenými) */
export function isUnderrated(tier: RiskTier, level: RiskLevel | null, childWorst: RiskLevel | null): boolean {
  if (tier === "operational" || !childWorst) return false;
  return level == null || RISK_LEVELS.indexOf(level) < RISK_LEVELS.indexOf(childWorst);
}

const severe = (l: RiskLevel | null) => l === "high" || l === "critical";

/**
 * Sestaví strom rizik a spočítá souhrn zdola nahoru. Kořeny jsou rizika bez (dostupného) nadřazeného rizika;
 * odkaz na riziko mimo seznam nebo cyklus se rozpojí (riziko se stane kořenem), aby se nic neztratilo.
 * Řazení: nejhorší úroveň větve, pak úroveň řízení a kód.
 */
export function buildRiskTree(items: RiskTreeInput[]): RiskTreeNode[] {
  const byId = new Map(items.map((x) => [x.id, x]));
  // rozpojení cyklů: riziko, jehož předci se vrací k němu samému, je kořenem
  const parentOf = new Map<string, string | null>();
  for (const x of items) {
    let p = x.parentId && byId.has(x.parentId) ? x.parentId : null;
    for (let cur = p, steps = 0; cur && steps <= items.length; cur = byId.get(cur)?.parentId ?? null, steps++)
      if (cur === x.id) {
        p = null;
        break;
      }
    parentOf.set(x.id, p);
  }
  const kids = new Map<string, RiskTreeInput[]>();
  for (const x of items) {
    const p = parentOf.get(x.id);
    if (p) kids.set(p, [...(kids.get(p) ?? []), x]);
  }
  const order = (a: RiskTreeNode, b: RiskTreeNode) =>
    RISK_LEVELS.indexOf(b.rollup.worst ?? ("" as RiskLevel)) - RISK_LEVELS.indexOf(a.rollup.worst ?? ("" as RiskLevel)) ||
    tierRank(a.tier) - tierRank(b.tier) ||
    (a.code ?? "￿").localeCompare(b.code ?? "￿", "cs", { numeric: true }) ||
    a.name.localeCompare(b.name, "cs");
  const build = (x: RiskTreeInput, depth: number): RiskTreeNode => {
    const children = (kids.get(x.id) ?? []).map((c) => build(c, depth + 1)).sort(order);
    const counts = emptyCounts();
    let descendants = 0;
    let worst = x.level;
    let worstResidual = x.residualLevel;
    let untreated = severe(x.level) && !x.treatment ? 1 : 0;
    const systems = new Set<RiskSystem>(x.systems);
    let ale = x.ale ?? 0;
    let childWorst: RiskLevel | null = null;
    let quantified = x.ale != null ? 1 : 0;
    for (const c of children) {
      descendants += 1 + c.rollup.descendants;
      counts[c.level ?? "unassessed"] += 1;
      for (const k of Object.keys(counts) as (keyof LevelCounts)[]) counts[k] += c.rollup.counts[k];
      worst = worse(worst, c.rollup.worst);
      childWorst = worse(childWorst, c.rollup.worst);
      worstResidual = worse(worstResidual, c.rollup.worstResidual);
      untreated += c.rollup.untreated;
      for (const s of c.rollup.systems) systems.add(s);
      ale += c.rollup.ale;
      quantified += c.rollup.quantified;
    }
    return {
      ...x,
      depth,
      children,
      rollup: { descendants, counts, worst, worstResidual, untreated, systems: RISK_SYSTEMS.filter((s) => systems.has(s)), ale, quantified, childWorst },
      underrated: isUnderrated(x.tier, x.level, childWorst),
    };
  };
  return items
    .filter((x) => !parentOf.get(x.id))
    .map((x) => build(x, 0))
    .sort(order);
}

/** Rozbalí strom zpět na vstupní položky (pro simulaci na klientu). */
export function flattenTree(roots: RiskTreeNode[]): RiskTreeInput[] {
  const out: RiskTreeInput[] = [];
  const walk = (n: RiskTreeNode) => {
    const { children, depth: _d, rollup: _r, underrated: _u, ...x } = n;
    out.push(x);
    children.forEach(walk);
  };
  roots.forEach(walk);
  return out;
}

/** Simulace „co kdyby“ (v1.168): přepsané úrovně se jen dosadí a strom se přepočítá – nic se neukládá. */
export type WhatIfOverrides = Record<string, { level: RiskLevel | null }>;
export function simulateTree(items: RiskTreeInput[], overrides: WhatIfOverrides): RiskTreeNode[] {
  return buildRiskTree(items.map((x) => (overrides[x.id] ? { ...x, level: overrides[x.id]!.level } : x)));
}

/** Rozdíl dvou stromů: rizika, kterým se změnila vlastní úroveň nebo nejhorší úroveň větve. */
export function treeDiff(before: RiskTreeNode[], after: RiskTreeNode[]): Map<string, { level: [RiskLevel | null, RiskLevel | null]; worst: [RiskLevel | null, RiskLevel | null] }> {
  const index = (ns: RiskTreeNode[], m = new Map<string, RiskTreeNode>()) => {
    for (const n of ns) {
      m.set(n.id, n);
      index(n.children, m);
    }
    return m;
  };
  const a = index(before);
  const out = new Map<string, { level: [RiskLevel | null, RiskLevel | null]; worst: [RiskLevel | null, RiskLevel | null] }>();
  for (const [id, n] of index(after)) {
    const o = a.get(id);
    if (o && (o.level !== n.level || o.rollup.worst !== n.rollup.worst)) out.set(id, { level: [o.level, n.level], worst: [o.rollup.worst, n.rollup.worst] });
  }
  return out;
}

/** Kontrola nadřazeného rizika: vyšší úroveň řízení, stejná společnost, bez cyklu. Vrací kód chyby nebo null. */
export function parentProblem(
  child: { id: string | null; tier: RiskTier; companyId: string },
  parent: { id: string; tier: RiskTier; companyId: string } | null,
  ancestorsOfParent: string[],
): "parent_missing" | "parent_company" | "parent_tier" | "parent_cycle" | null {
  if (!parent) return "parent_missing";
  if (parent.companyId !== child.companyId) return "parent_company";
  if (tierRank(parent.tier) >= tierRank(child.tier)) return "parent_tier";
  if (child.id && (parent.id === child.id || ancestorsOfParent.includes(child.id))) return "parent_cycle";
  return null;
}

/** Strom rizik společnosti (GET /api/risks/hierarchy). */
export interface RiskHierarchyDto {
  roots: RiskTreeNode[];
  /** Počty rizik podle úrovně řízení (po filtru systému řízení). */
  tiers: Record<RiskTier, number>;
  /** Strategická / oblastní rizika bez podřízených a oblastní / provozní bez nadřazeného – k doplnění vazeb. */
  unlinked: number;
  /** Strategická a oblastní rizika hodnocená níž než jejich větev (v1.168). */
  underrated: number;
  /** Nejhorší stav ukazatelů rizika (KRI) podle id rizika – jen rizika s ukazateli (v1.170). */
  kri: Record<string, "ok" | "warn" | "alert" | "stale" | "none">;
  /** PDF zprávy pro vedení – je nastavená převodní služba (v1.180). */
  pdfAvailable?: boolean;
}
