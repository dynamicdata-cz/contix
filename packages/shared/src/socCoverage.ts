import { ATTACK_TACTICS, ATTACK_TECHNIQUES } from "./soc";
import { actualVerdict, outcomeOf } from "./socMetrics";

/* ============================================================
 * Pokrytí MITRE ATT&CK (v1.143, ADR-233; pravidla Wazuh v1.145, ADR-235): pro každou techniku matice, zda ji za období
 * zachytila detekce (alert), zda na ni existuje zapnuté pravidlo SIEM, zda ji hlídá zapnutý hunt a zda na ni existuje
 * playbook reakce. Slepá místa = technika bez detekce, pravidla i huntu.
 * Počítá se při čtení; „zachyceno“ znamená, že pravidlo za období opravdu vystřelilo, ne že pravidlo existuje.
 * ============================================================ */

export type AttackCoverageState = "detected" | "rule" | "hunted" | "response" | "gap";

export interface AttackCoverageCell {
  id: string;
  name: string;
  tactics: string[];
  /** Alerty za období (včetně dílčích technik T1059.001 → T1059). */
  alerts: number;
  /** Z toho rozhodnuté jako útok (eskalace / skutečný útok). */
  attacks: number;
  lastSeen: string | null;
  /** Zapnutá pravidla SIEM (Wazuh) s touto technikou a úrovní, která vytváří alerty v CONTIX (v1.145). */
  rules: number;
  hunts: { id: string; name: string }[];
  playbooks: { key: string; name: string }[];
  state: AttackCoverageState;
}

/** Stav načtení pravidel z jednoho připojení k Wazuhu. */
export interface AttackRuleSource {
  name: string;
  /** Zapnutá pravidla s úrovní ≥ minimální úrovni alertů připojení. */
  rules: number;
  /** Z toho pravidla s technikou ATT&CK. */
  mapped: number;
  minLevel: number;
  error: string | null;
}

export interface AttackCoverageDto {
  days: number;
  tactics: { id: string; name: string; cs: string; techniques: AttackCoverageCell[]; covered: number; total: number }[];
  summary: { techniques: number; detected: number; rule: number; hunted: number; response: number; gaps: number };
  /** Zdroje pravidel (Wazuh); prázdné = pravidla se nenačítají (žádné připojení s API). */
  ruleSources: AttackRuleSource[];
  ruleSyncedAt: string | null;
  /** Techniky z alertů mimo sledovanou matici (zobrazí se zvlášť). */
  other: { id: string; alerts: number }[];
  /** Alerty za období bez mapování na ATT&CK. */
  unmapped: number;
  alerts: number;
}

export interface AttackCoverageInput {
  alerts: { mitreIds: string[]; status: string; verdict: string | null; lastSeen: Date }[];
  hunts: { id: string; name: string; enabled: boolean; mitreIds: string[] }[];
  playbooks: { key: string; name: string; techniques: string[] }[];
  /** Technika (nadřazená) → počet pravidel; z `wazuhRuleTechniques`. */
  rules?: Record<string, number>;
  ruleSources?: AttackRuleSource[];
  ruleSyncedAt?: string | null;
}

/**
 * Techniky z pravidel Wazuh API (`GET /rules?status=enabled`): pole `mitre` je podle verze seznam ID, nebo objekt
 * s polem `id`. Počítají se jen pravidla s úrovní ≥ minLevel (nižší alerty CONTIX nepřebírá).
 */
export function wazuhRuleTechniques(items: { level?: number; mitre?: unknown; status?: string }[], minLevel: number): { counts: Record<string, number>; rules: number; mapped: number } {
  const counts: Record<string, number> = {};
  let rules = 0;
  let mapped = 0;
  for (const r of items) {
    if ((r.status && r.status !== "enabled") || (r.level ?? 0) < minLevel) continue;
    rules++;
    const m = r.mitre as unknown;
    const raw: unknown[] = Array.isArray(m) ? m : m && typeof m === "object" && Array.isArray((m as { id?: unknown }).id) ? ((m as { id: unknown[] }).id) : [];
    const ids = [...new Set(raw.filter((x): x is string => typeof x === "string" && /^T\d{4}(\.\d{3})?$/i.test(x)).map(attackBase))];
    if (ids.length) mapped++;
    for (const id of ids) counts[id] = (counts[id] ?? 0) + 1;
  }
  return { counts, rules, mapped };
}

/** Nadřazená technika (T1059.001 → T1059). */
export const attackBase = (id: string) => id.toUpperCase().split(".")[0]!;

export function attackCoverage(input: AttackCoverageInput, days: number): AttackCoverageDto {
  const known = new Set(ATTACK_TECHNIQUES.map((t) => t.id));
  const seen = new Map<string, { alerts: number; attacks: number; lastSeen: Date | null }>();
  const other = new Map<string, number>();
  let unmapped = 0;
  for (const a of input.alerts) {
    const ids = [...new Set(a.mitreIds.map(attackBase))];
    if (!ids.length) {
      unmapped++;
      continue;
    }
    const attack = outcomeOf(actualVerdict(a.status, a.verdict)) === "attack";
    for (const id of ids) {
      if (!known.has(id)) {
        other.set(id, (other.get(id) ?? 0) + 1);
        continue;
      }
      const s = seen.get(id) ?? { alerts: 0, attacks: 0, lastSeen: null };
      s.alerts++;
      if (attack) s.attacks++;
      if (!s.lastSeen || a.lastSeen > s.lastSeen) s.lastSeen = a.lastSeen;
      seen.set(id, s);
    }
  }
  const hunts = new Map<string, { id: string; name: string }[]>();
  for (const h of input.hunts.filter((x) => x.enabled))
    for (const id of new Set(h.mitreIds.map(attackBase))) hunts.set(id, [...(hunts.get(id) ?? []), { id: h.id, name: h.name }]);
  const books = new Map<string, { key: string; name: string }[]>();
  for (const p of input.playbooks)
    for (const id of new Set(p.techniques.map(attackBase))) books.set(id, [...(books.get(id) ?? []), { key: p.key, name: p.name }]);

  const cells = new Map<string, AttackCoverageCell>();
  for (const t of ATTACK_TECHNIQUES) {
    const s = seen.get(t.id);
    const h = hunts.get(t.id) ?? [];
    const p = books.get(t.id) ?? [];
    const rules = input.rules?.[t.id] ?? 0;
    cells.set(t.id, {
      id: t.id,
      name: t.name,
      tactics: t.tactics,
      alerts: s?.alerts ?? 0,
      attacks: s?.attacks ?? 0,
      lastSeen: s?.lastSeen?.toISOString() ?? null,
      rules,
      hunts: h,
      playbooks: p,
      state: s ? "detected" : rules ? "rule" : h.length ? "hunted" : p.length ? "response" : "gap",
    });
  }
  const all = [...cells.values()];
  const isCovered = (c: AttackCoverageCell) => c.state === "detected" || c.state === "rule" || c.state === "hunted";
  return {
    days,
    tactics: ATTACK_TACTICS.map((ta) => {
      const techniques = all.filter((c) => c.tactics.includes(ta.id));
      return { ...ta, techniques, covered: techniques.filter(isCovered).length, total: techniques.length };
    }),
    summary: {
      techniques: all.length,
      detected: all.filter((c) => c.state === "detected").length,
      rule: all.filter((c) => c.state === "rule").length,
      hunted: all.filter((c) => c.state === "hunted").length,
      response: all.filter((c) => c.state === "response").length,
      gaps: all.filter((c) => c.state === "gap" || c.state === "response").length,
    },
    ruleSources: input.ruleSources ?? [],
    ruleSyncedAt: input.ruleSyncedAt ?? null,
    other: [...other.entries()].map(([id, alerts]) => ({ id, alerts })).sort((a, b) => b.alerts - a.alerts || a.id.localeCompare(b.id)),
    unmapped,
    alerts: input.alerts.length,
  };
}
