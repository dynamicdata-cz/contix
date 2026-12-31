import { z } from "zod";
import { cortexDataType, cortexReach, type CortexReach, type EnrichLevel } from "./socEnrich";
import { SOC_IOC_TYPES, type SocIocType } from "./socIoc";

/* ============================================================
 * Otázky analytika u alertu a IOC (v1.242, ADR-314).
 * Analytik L1 vybere otázku místo analyzátoru. CONTIX ji zodpoví z lokálních zdrojů (stažené zdroje hrozeb,
 * vlastní IOC, MISP, alerty ve Wazuhu a v CONTIXu, ATT&CK, povrch útoku). Externí zdroje (analyzátory Cortexu,
 * které posílají hodnotu třetí straně) jen na výslovnou volbu, jen povolené a jen když to dovolí TLP/PAP
 * a ochrana interních údajů. Seznam analyzátorů pro pokročilé zůstává beze změny.
 * ============================================================ */

export const SOC_QUESTION_IDS = ["malicious", "scanning", "malware", "link", "seen", "attack", "exposure"] as const;
export type SocQuestionId = (typeof SOC_QUESTION_IDS)[number];

/** Lokální zdroje – nic neopouští organizaci (MISP je vlastní instance). */
export const SOC_QUESTION_LOCAL = ["ti", "misp", "hunt", "attack", "surface"] as const;
export type SocQuestionLocal = (typeof SOC_QUESTION_LOCAL)[number];

export interface SocQuestionDef {
  id: SocQuestionId;
  /** Pro které typy hodnot se otázka nabízí; prázdné = jen u alertu (bez hodnoty). */
  types: readonly SocIocType[];
  local: readonly SocQuestionLocal[];
  /** Okno hledání v alertech (dny). */
  days?: number;
  /** Prefixy názvů analyzátorů Cortexu (katalog Cortex-Analyzers), které na otázku odpovídají. */
  analyzers: readonly string[];
}

export const SOC_QUESTIONS: readonly SocQuestionDef[] = [
  { id: "malicious", types: ["ip", "domain"], local: ["ti", "misp"], analyzers: ["abuseipdb", "greynoise", "otx", "virustotal"] },
  { id: "scanning", types: ["ip"], local: ["hunt"], days: 7, analyzers: ["greynoise"] },
  { id: "malware", types: ["hash"], local: ["ti", "misp"], analyzers: ["virustotal", "malwarebazaar", "hybridanalysis", "otx"] },
  { id: "link", types: ["url", "domain"], local: ["ti", "misp"], analyzers: ["urlscan", "virustotal", "googlesafebrowsing"] },
  { id: "seen", types: SOC_IOC_TYPES, local: ["hunt"], days: 30, analyzers: [] },
  { id: "attack", types: [], local: ["attack"], analyzers: [] },
  { id: "exposure", types: ["ip"], local: ["surface"], analyzers: ["shodan", "censys"] },
];
export const socQuestion = (id: SocQuestionId) => SOC_QUESTIONS.find((q) => q.id === id)!;

/** TLP/PAP jako v Cortexu: 0 = CLEAR/WHITE, 1 = GREEN, 2 = AMBER, 3 = RED. */
export const TLP_RED = 3;
export type SocQuestionBlock = "tlp" | "pap" | "guard";

export interface SocQuestionAnalyzer {
  id: string;
  name: string;
  dataTypes: string[];
  reach: CortexReach;
}

/** Analyzátory pro otázku: povolené, podporují typ a jménem odpovídají otázce. Rozdělí na lokální a externí. */
export function questionAnalyzers(q: SocQuestionDef, type: SocIocType | null, allowed: SocQuestionAnalyzer[]): { local: SocQuestionAnalyzer[]; external: SocQuestionAnalyzer[] } {
  if (!type || !q.analyzers.length) return { local: [], external: [] };
  const match = allowed.filter((a) => {
    const n = a.name.toLowerCase().replace(/[^a-z0-9_]/g, "");
    return q.analyzers.some((p) => n.startsWith(p)) && !!cortexDataType(type, a.dataTypes);
  });
  // neznámý dosah = jako externí (raději se zeptat)
  return { local: match.filter((a) => (a.reach ?? cortexReach(a.name)) === "local"), external: match.filter((a) => (a.reach ?? cortexReach(a.name)) !== "local") };
}

/** Proč externí zdroje nejdou použít (null = jdou). TLP:RED nebo PAP:RED → jen lokální odpovědi. */
export function externalBlock(tlp: number, pap: number, guardOk: boolean): SocQuestionBlock | null {
  if (tlp >= TLP_RED) return "tlp";
  if (pap >= TLP_RED) return "pap";
  if (!guardOk) return "guard";
  return null;
}

/** Otázky, které dávají smysl pro typ hodnoty (null = otázky k samotnému alertu). */
export function questionsForType(type: SocIocType | null, hasAlert: boolean): SocQuestionDef[] {
  return SOC_QUESTIONS.filter((q) => (type ? q.types.includes(type) : q.types.length === 0 && hasAlert));
}

export interface SocQuestionOptionDto {
  id: SocQuestionId;
  local: { id: SocQuestionLocal; available: boolean }[];
  /** Lokální analyzátory Cortexu odpovídající otázce. */
  localAnalyzers: { id: string; name: string }[];
  external: { id: string; name: string }[];
  /** Proč externí zdroje nejdou (null = jdou, nebo žádné nejsou). */
  externalBlock: SocQuestionBlock | null;
}
export interface SocQuestionsDto {
  questions: SocQuestionOptionDto[];
  tlp: number;
  pap: number;
}

export const SocQuestionAskInput = z
  .object({
    question: z.enum(SOC_QUESTION_IDS),
    type: z.enum(SOC_IOC_TYPES).optional(),
    value: z.string().trim().min(1).max(2000).optional(),
    alertId: z.string().uuid().optional(),
    iocId: z.string().uuid().optional(),
    /** Výslovná volba analytika – bez ní se nic neodešle třetí straně. */
    external: z.boolean().default(false),
  })
  .refine((v) => v.question === "attack" || (!!v.type && !!v.value), { message: "Chybí hodnota.", path: ["value"] })
  .refine((v) => v.question !== "attack" || !!v.alertId, { message: "Otázka se týká alertu.", path: ["alertId"] });
export type SocQuestionAskInput = z.input<typeof SocQuestionAskInput>;

export type SocQuestionSourceStatus = "done" | "running" | "failed" | "unavailable";
export interface SocQuestionSource {
  /** ti | misp | hunt | attack | surface | cortex */
  id: SocQuestionLocal | "cortex";
  name: string;
  reach: "local" | "external";
  status: SocQuestionSourceStatus;
  verdict: EnrichLevel | null;
  /** Fakta pro zobrazení (počty a seznamy, bez překladu). */
  facts: Record<string, number | string | string[] | null>;
  enrichmentId?: string;
  error?: string | null;
}
export interface SocQuestionAnswerDto {
  question: SocQuestionId;
  type: SocIocType | null;
  value: string | null;
  sources: SocQuestionSource[];
  summary: SocQuestionSummary;
  /** Externí zdroje byly vyžádány, ale nešly použít. */
  externalBlock: SocQuestionBlock | null;
  at: string;
}

export type SocQuestionSummary =
  | { kind: "verdict"; level: EnrichLevel | null; bad: number; of: number; pending: number; last: string | null }
  | { kind: "hunt"; days: number; total: number; agents: number; contix: number; error: boolean }
  | { kind: "attack"; techniques: string[]; tactics: string[]; alerts: number; hunts: number }
  | { kind: "exposure"; names: string[]; assets: string[]; external: number; bad: number };

const BAD: EnrichLevel[] = ["malicious", "suspicious"];
const ORDER: Record<EnrichLevel, number> = { info: 0, safe: 1, suspicious: 2, malicious: 3 };

/** Shrnutí odpovědi do jedné věty (strukturovaně – text skládá UI). */
export function questionSummary(q: SocQuestionId, sources: SocQuestionSource[]): SocQuestionSummary {
  const done = sources.filter((s) => s.status === "done");
  if (q === "scanning" || q === "seen") {
    const h = sources.find((s) => s.id === "hunt");
    const f = h?.facts ?? {};
    return { kind: "hunt", days: Number(f.days) || socQuestion(q).days || 0, total: Number(f.total) || 0, agents: Number(f.agents) || 0, contix: Number(f.contix) || 0, error: !!h?.error };
  }
  if (q === "attack") {
    const f = sources.find((s) => s.id === "attack")?.facts ?? {};
    return { kind: "attack", techniques: (f.techniques as string[]) ?? [], tactics: (f.tactics as string[]) ?? [], alerts: Number(f.alerts) || 0, hunts: Number(f.hunts) || 0 };
  }
  if (q === "exposure") {
    const f = sources.find((s) => s.id === "surface")?.facts ?? {};
    const ext = done.filter((s) => s.id === "cortex");
    return { kind: "exposure", names: (f.names as string[]) ?? [], assets: (f.assets as string[]) ?? [], external: ext.length, bad: ext.filter((s) => s.verdict && BAD.includes(s.verdict)).length };
  }
  // verdikt: zdroje, které mají co říct (ne „nedostupné“), běžící zvlášť
  const judged = done.filter((s) => s.verdict !== null);
  const bad = judged.filter((s) => BAD.includes(s.verdict!));
  const level = judged.length ? judged.reduce<EnrichLevel>((a, s) => (ORDER[s.verdict!] > ORDER[a] ? s.verdict! : a), "info") : null;
  const lasts = bad.map((s) => s.facts.last).filter((x): x is string => typeof x === "string" && !!x).sort();
  return { kind: "verdict", level, bad: bad.length, of: judged.length, pending: sources.filter((s) => s.status === "running").length, last: lasts.at(-1) ?? null };
}

/** Uložení odpovědi do poznámky IOC (u alertu se použije běžná poznámka alertu). */
export const SocQuestionIocNoteInput = z.object({ iocId: z.string().uuid(), text: z.string().trim().min(1).max(1000) });
export type SocQuestionIocNoteInput = z.input<typeof SocQuestionIocNoteInput>;
