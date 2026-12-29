/**
 * Dosah výpadku (v1.230, ADR-302): co všechno se zastaví, když vypadne aktivum nebo dodavatel.
 *
 * Čistý výpočet nad grafem závislostí (hrana „zdroj závisí na cíli“ – vazby primární → podpůrné aktivum,
 * technické závislosti, proces → aktivum). Od výchozích aktiv jde proti směru hran: kdo na nich (tranzitivně)
 * závisí. U procesů s BIA řekne, kdy se překročí RTO, a zda je kryje plán kontinuity.
 * Nic neukládá; posouzení hlášení je jen upozornění – rozhoduje člověk podle zákona.
 */
import type { Criticality } from "./asset";

export interface ImpactAssetNode {
  id: string;
  name: string;
  criticality: Criticality | null;
  redundant: boolean;
}

export interface ImpactProcessNode {
  id: string;
  name: string;
  rtoHours: number | null;
  rpoHours: number | null;
}

export interface ImpactInput {
  assets: ImpactAssetNode[];
  processes: ImpactProcessNode[];
  /** Zdroj závisí na cíli (id aktiv nebo procesů). */
  edges: { from: string; to: string }[];
  /** Výchozí body výpadku: aktiva (a u dodavatele i procesy, které přímo zajišťuje). */
  start: string[];
  /** Nejkratší cílové RTO plánu kontinuity, který kryje aktivum nebo proces (null = plán bez RTO). */
  plans: Map<string, number | null>;
}

export interface ImpactAsset extends ImpactAssetNode {
  /** Vzdálenost od výpadku (0 = vypadlé aktivum). */
  depth: number;
  /** Přes co se výpadek k aktivu dostal (název předchozího uzlu). */
  via: string | null;
  /** Na cestě je redundantní aktivum – výpadek jedné instance by se nemusel projevit. */
  mitigated: boolean;
}

export interface ImpactProcess extends ImpactProcessNode {
  depth: number;
  via: string | null;
  mitigated: boolean;
  /** Plán kontinuity kryje proces nebo některé jeho zasažené aktivum. */
  plan: boolean;
  planRtoHours: number | null;
}

export type ImpactSeverity = "critical" | "high" | "medium" | "low";

export interface ImpactDto {
  source: { kind: "asset" | "supplier"; id: string; name: string };
  assets: ImpactAsset[];
  processes: ImpactProcess[];
  /** Časová osa: po kolika hodinách se překročí RTO kterého procesu (vzestupně). */
  timeline: { hours: number; processIds: string[] }[];
  summary: {
    assets: number;
    criticalAssets: number;
    processes: number;
    minRtoHours: number | null;
    withoutPlan: number;
    severity: ImpactSeverity;
    /** Upozornit na posouzení hlášení (zasažen kritický proces nebo aktivum). */
    reportHint: boolean;
  };
  /** BIA se nezobrazuje (vypnutý modul nebo chybí oprávnění). */
  biaHidden: boolean;
}

/** Výpočet dosahu výpadku. */
export function analyzeImpact(input: ImpactInput, source: ImpactDto["source"], biaHidden = false): ImpactDto {
  const assetById = new Map(input.assets.map((a) => [a.id, a]));
  const procById = new Map(input.processes.map((p) => [p.id, p]));
  // kdo závisí na uzlu: obrácené hrany
  const dependents = new Map<string, string[]>();
  for (const e of input.edges) dependents.set(e.to, [...(dependents.get(e.to) ?? []), e.from]);

  const seen = new Map<string, { depth: number; via: string | null; mitigated: boolean }>();
  const queue: string[] = [];
  for (const s of input.start) {
    if (seen.has(s) || (!assetById.has(s) && !procById.has(s))) continue;
    seen.set(s, { depth: 0, via: null, mitigated: assetById.get(s)?.redundant ?? false });
    queue.push(s);
  }
  // BFS = nejkratší cesta, tedy nejbližší „přes co“
  while (queue.length) {
    const cur = queue.shift()!;
    const st = seen.get(cur)!;
    const curName = assetById.get(cur)?.name ?? procById.get(cur)?.name ?? null;
    for (const d of dependents.get(cur) ?? []) {
      if (seen.has(d) || (!assetById.has(d) && !procById.has(d))) continue;
      seen.set(d, { depth: st.depth + 1, via: curName, mitigated: st.mitigated || (assetById.get(d)?.redundant ?? false) });
      queue.push(d);
    }
  }

  const rank: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
  const assets: ImpactAsset[] = [...seen]
    .filter(([id]) => assetById.has(id))
    .map(([id, s]) => ({ ...assetById.get(id)!, ...s }))
    .sort((a, b) => a.depth - b.depth || (rank[b.criticality ?? ""] ?? 0) - (rank[a.criticality ?? ""] ?? 0) || a.name.localeCompare(b.name, "cs"));

  const affectedAssets = new Set(assets.map((a) => a.id));
  const processes: ImpactProcess[] = [...seen]
    .filter(([id]) => procById.has(id))
    .map(([id, s]) => {
      // plán kryje proces přímo, nebo jeho zasažené aktivum
      const direct = input.plans.has(id) ? [input.plans.get(id) ?? null] : [];
      const viaAssets = input.edges.filter((e) => e.from === id && affectedAssets.has(e.to) && input.plans.has(e.to)).map((e) => input.plans.get(e.to) ?? null);
      const all = [...direct, ...viaAssets];
      const rtos = all.filter((x): x is number => x != null);
      return { ...procById.get(id)!, ...s, plan: all.length > 0, planRtoHours: rtos.length ? Math.min(...rtos) : null };
    })
    .sort((a, b) => (a.rtoHours ?? Infinity) - (b.rtoHours ?? Infinity) || a.name.localeCompare(b.name, "cs"));

  const byHours = new Map<number, string[]>();
  for (const p of processes) if (p.rtoHours != null) byHours.set(p.rtoHours, [...(byHours.get(p.rtoHours) ?? []), p.id]);
  const timeline = [...byHours].sort((a, b) => a[0] - b[0]).map(([hours, processIds]) => ({ hours, processIds }));

  const rtos = processes.map((p) => p.rtoHours).filter((x): x is number => x != null);
  const minRtoHours = rtos.length ? Math.min(...rtos) : null;
  const criticalAssets = assets.filter((a) => a.criticality === "critical").length;
  const highAssets = assets.filter((a) => a.criticality === "high").length;
  const allMitigated = assets.length > 0 && assets.every((a) => a.mitigated) && processes.every((p) => p.mitigated);
  let severity: ImpactSeverity =
    (minRtoHours != null && minRtoHours <= 4) || criticalAssets > 0
      ? "critical"
      : (minRtoHours != null && minRtoHours <= 24) || highAssets > 0
        ? "high"
        : processes.length > 0 || assets.length > 1
          ? "medium"
          : "low";
  // redundance na celé cestě: o stupeň níž
  if (allMitigated && severity !== "low") severity = severity === "critical" ? "high" : severity === "high" ? "medium" : "low";

  return {
    source,
    assets,
    processes,
    timeline,
    summary: {
      assets: assets.length,
      criticalAssets,
      processes: processes.length,
      minRtoHours,
      withoutPlan: processes.filter((p) => !p.plan).length,
      severity,
      reportHint: severity === "critical" || severity === "high",
    },
    biaHidden,
  };
}
