/* ============================================================
 * Model pro další systémy řízení (v1.179, ADR-266): strom rizik pro kvalitu (ISO 9001), životní prostředí
 * (ISO 14001), BOZP (ISO 45001) a hospodaření s energií (ISO 50001). Strategické riziko systému → oblasti podle
 * kategorií vzorového katalogu (v1.167) → existující rizika systému a nepokryté hrozby katalogu.
 * Stejné akce jako model prostředí (ADR-259): založit / zařadit / už na místě / jinde.
 * ============================================================ */
import { z } from "zod";
import { MS_CATALOG_SETS, type MsCatalogSet } from "./managementThreats";
import type { ModelAction, ModelExisting, ModelNode } from "./riskModel";
import type { RiskLevel } from "./risk";

export const MS_MODEL_SYSTEMS = MS_CATALOG_SETS;
export type MsModelSystem = MsCatalogSet;

export const MS_MODEL_LABELS = {
  root: {
    qms: "Neshoda výrobků a služeb ohrozí zákazníky, zakázky a certifikaci",
    ems: "Činnost organizace poškodí životní prostředí nebo poruší povinnosti k němu",
    ohs: "Pracovní úraz, nemoc z povolání nebo porušení povinností BOZP",
    enms: "Nehospodárné užití energie nebo výpadek jejích dodávek ohrozí provoz a cíle",
  } satisfies Record<MsModelSystem, string>,
  other: "Ostatní rizika systému",
  system: { qms: "Kvalita (ISO 9001)", ems: "Životní prostředí (ISO 14001)", ohs: "BOZP (ISO 45001)", enms: "Hospodaření s energií (ISO 50001)" } satisfies Record<MsModelSystem, string>,
} as const;

/** Klíč uzlu – ukládá se do `risks.model_key` u kořene a oblastí. */
export const msRootKey = (s: MsModelSystem) => `ms:${s}:root`;
export const msSlug = (v: string) =>
  v
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "x";
export const msAreaKey = (s: MsModelSystem, category: string) => `ms:${s}:area:${msSlug(category)}`;
export const msThreatKey = (s: MsModelSystem, code: string) => `ms:${s}:threat:${code}`;

export interface MsModelThreat {
  id: string;
  code: string;
  name: string;
  category: string;
}

export interface MsModelRisk {
  existing: ModelExisting;
  modelKey: string | null;
  systems: string[];
  /** Kód hlavní hrozby z katalogu (pokud je). */
  threatCode: string | null;
  status: string;
}

export interface MsModelDto {
  system: MsModelSystem;
  root: ModelNode | null;
  counts: Record<ModelAction, number>;
  /** Vzorový katalog systému je doplněný (Katalog hrozeb → Systémy řízení). */
  catalogImported: boolean;
  /** Hrozby katalogu bez rizika (návrhy k založení). */
  uncovered: number;
}

const ORDER: (RiskLevel | null)[] = [null, "low", "medium", "high", "critical"];
const worse = (a: RiskLevel | null, b: RiskLevel | null) => (ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a);

const node = (p: Partial<ModelNode> & Pick<ModelNode, "key" | "tier" | "name" | "action">): ModelNode => ({
  area: null,
  proposalId: null,
  templateKey: null,
  assetName: null,
  level: null,
  lowConfidence: false,
  existing: null,
  weakCapabilities: [],
  hits: [],
  children: [],
  ...p,
});

/**
 * Strom systému řízení. Existující provozní riziko systému (bez klíče modelu, neuzavřené) patří do oblasti podle
 * kategorie své hrozby z katalogu, jinak do „Ostatní“; hrozba katalogu, kterou žádné riziko nemá, je návrh k založení.
 */
export function buildMsModelTree(system: MsModelSystem, threats: MsModelThreat[], risks: MsModelRisk[]): ModelNode | null {
  const byKey = new Map(risks.filter((r) => r.modelKey).map((r) => [r.modelKey!, r.existing]));
  const catOf = new Map(threats.map((t) => [t.code, t.category]));
  const covered = new Set(risks.filter((r) => r.threatCode && r.status !== "closed").map((r) => r.threatCode!));
  const groups = new Map<string, ModelNode[]>();
  const push = (cat: string, n: ModelNode) => groups.set(cat, [...(groups.get(cat) ?? []), n]);
  const ops = risks.filter((r) => !r.modelKey && r.status !== "closed" && r.systems.includes(system) && r.existing.tier === "operational");
  for (const r of ops) {
    const cat = (r.threatCode && catOf.get(r.threatCode)) || MS_MODEL_LABELS.other;
    const areaEx = byKey.get(msAreaKey(system, cat));
    const action: ModelAction = r.existing.parentId == null ? "attach" : areaEx && r.existing.parentId === areaEx.id ? "keep" : "elsewhere";
    push(cat, node({ key: `ms:${system}:risk:${r.existing.id}`, tier: "operational", name: r.existing.name, templateKey: r.threatCode, level: r.existing.level, existing: r.existing, action }));
  }
  for (const t of threats) if (!covered.has(t.code)) push(t.category, node({ key: msThreatKey(system, t.code), tier: "operational", name: t.name, templateKey: t.code, action: "create" }));
  if (!groups.size) return null;
  // pořadí oblastí podle katalogu, „Ostatní“ na konec
  const cats = [...new Set(threats.map((t) => t.category))].filter((c) => groups.has(c));
  if (groups.has(MS_MODEL_LABELS.other) && !cats.includes(MS_MODEL_LABELS.other)) cats.push(MS_MODEL_LABELS.other);
  const areas = cats.map((cat) => {
    const children = groups.get(cat)!;
    const ex = byKey.get(msAreaKey(system, cat)) ?? null;
    return node({ key: msAreaKey(system, cat), tier: "area", name: cat, existing: ex, action: ex ? "keep" : "create", level: children.reduce<RiskLevel | null>((m, c) => worse(m, c.level), null), children });
  });
  const rootEx = byKey.get(msRootKey(system)) ?? null;
  return node({ key: msRootKey(system), tier: "strategic", name: MS_MODEL_LABELS.root[system], existing: rootEx, action: rootEx ? "keep" : "create", level: areas.reduce<RiskLevel | null>((m, a) => worse(m, a.level), null), children: areas });
}

export const MsModelApplyInput = z.object({
  system: z.enum(MS_MODEL_SYSTEMS),
  keys: z.array(z.string().max(120)).min(1).max(500),
  ownerPositionId: z.string().uuid().nullable().optional(),
});
export type MsModelApplyInput = z.input<typeof MsModelApplyInput>;
