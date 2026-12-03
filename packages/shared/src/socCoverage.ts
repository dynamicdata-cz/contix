import { ATTACK_TACTICS, ATTACK_TECHNIQUES } from "./soc";
import { actualVerdict, outcomeOf } from "./socMetrics";

/* ============================================================
 * Pokrytí MITRE ATT&CK (v1.143, ADR-233): pro každou techniku matice, zda ji za období zachytila detekce (alert),
 * zda ji hlídá zapnutý hunt a zda na ni existuje playbook reakce. Slepá místa = technika bez detekce i huntu.
 * Počítá se při čtení; „zachyceno“ znamená, že pravidlo za období opravdu vystřelilo, ne že pravidlo existuje.
 * ============================================================ */

export type AttackCoverageState = "detected" | "hunted" | "response" | "gap";

export interface AttackCoverageCell {
  id: string;
  name: string;
  tactics: string[];
  /** Alerty za období (včetně dílčích technik T1059.001 → T1059). */
  alerts: number;
  /** Z toho rozhodnuté jako útok (eskalace / skutečný útok). */
  attacks: number;
  lastSeen: string | null;
  hunts: { id: string; name: string }[];
  playbooks: { key: string; name: string }[];
  state: AttackCoverageState;
}

export interface AttackCoverageDto {
  days: number;
  tactics: { id: string; name: string; cs: string; techniques: AttackCoverageCell[]; covered: number; total: number }[];
  summary: { techniques: number; detected: number; hunted: number; response: number; gaps: number };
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
    cells.set(t.id, {
      id: t.id,
      name: t.name,
      tactics: t.tactics,
      alerts: s?.alerts ?? 0,
      attacks: s?.attacks ?? 0,
      lastSeen: s?.lastSeen?.toISOString() ?? null,
      hunts: h,
      playbooks: p,
      state: s ? "detected" : h.length ? "hunted" : p.length ? "response" : "gap",
    });
  }
  const all = [...cells.values()];
  const isCovered = (c: AttackCoverageCell) => c.state === "detected" || c.state === "hunted";
  return {
    days,
    tactics: ATTACK_TACTICS.map((ta) => {
      const techniques = all.filter((c) => c.tactics.includes(ta.id));
      return { ...ta, techniques, covered: techniques.filter(isCovered).length, total: techniques.length };
    }),
    summary: {
      techniques: all.length,
      detected: all.filter((c) => c.state === "detected").length,
      hunted: all.filter((c) => c.state === "hunted").length,
      response: all.filter((c) => c.state === "response").length,
      gaps: all.filter((c) => c.state === "gap" || c.state === "response").length,
    },
    other: [...other.entries()].map(([id, alerts]) => ({ id, alerts })).sort((a, b) => b.alerts - a.alerts || a.id.localeCompare(b.id)),
    unmapped,
    alerts: input.alerts.length,
  };
}
