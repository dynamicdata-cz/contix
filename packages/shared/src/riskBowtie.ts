/* ============================================================
 * Bow-tie diagram rizika (v1.169, ADR-256): příčiny → událost (riziko) → následky, s preventivními bariérami
 * vlevo a zmírňujícími vpravo. Bariéry = opatření navázaná na riziko a akce plánu zvládání; jejich stranu určí
 * uživatel, do té doby CONTIX navrhne stranu podle názvu (označeno jako návrh).
 * ============================================================ */
import { z } from "zod";
import { CAPABILITY_KEYS, type CapabilityKey, type CapabilityStatus } from "./riskScenarios";

export const BOWTIE_SIDES = ["preventive", "mitigating"] as const;
export type BowtieSide = (typeof BOWTIE_SIDES)[number];

export const BowtieInput = z.object({
  causes: z.array(z.string().trim().min(1).max(300)).max(30),
  consequences: z.array(z.string().trim().min(1).max(300)).max(30),
  /** Strana bariéry podle id opatření / akce (uuid) nebo schopnosti (`cap:<klíč>`, v1.178); null = nezařazovat do diagramu. */
  barriers: z.record(
    z.string().refine((k) => z.string().uuid().safeParse(k).success || (k.startsWith("cap:") && (CAPABILITY_KEYS as readonly string[]).includes(k.slice(4))), "Neplatná bariéra"),
    z.enum(BOWTIE_SIDES).nullable(),
  ),
});
export type BowtieInput = z.input<typeof BowtieInput>;

export interface BowtieItem {
  text: string;
  /** Odvozeno z rizika (hrozba, slabé místo, dotčená složka C/I/A) – nelze smazat, jen doplnit vlastní. */
  auto: "threat" | "weakness" | "c" | "i" | "a" | null;
}

/** Účinnost bariéry (v1.178, ADR-265): z testů opatření, hodnocení, testů zabezpečení (TscopiX) a profilu schopností. */
export const BARRIER_EFFECTIVENESS = ["effective", "partial", "ineffective", "unknown"] as const;
export type BarrierEffectiveness = (typeof BARRIER_EFFECTIVENESS)[number];

/** Doklad účinnosti – klíč textu (i18n `bt.ev.*`) s parametry, případně datum a odkaz. */
export interface BarrierEvidence {
  key: string;
  params?: Record<string, string | number>;
  at?: string | null;
  path?: string | null;
}

export interface BowtieBarrier {
  /** capability = bezpečnostní schopnost ze scénářů rizika (v1.178). */
  kind: "control" | "action" | "capability";
  id: string;
  code: string | null;
  name: string;
  status: string;
  /** Strana z uložení, nebo návrh CONTIX (suggested = true), nebo null = vyřazeno z diagramu. */
  side: BowtieSide | null;
  suggested: boolean;
  effectiveness: BarrierEffectiveness;
  evidence: BarrierEvidence[];
}

export interface BowtieDto {
  event: { code: string | null; name: string; level: string | null };
  causes: BowtieItem[];
  consequences: BowtieItem[];
  barriers: BowtieBarrier[];
  updatedAt: string | null;
}

/** Návrh strany bariéry podle názvu: obnova, detekce, reakce, zálohy, pojištění → zmírňující; jinak preventivní. */
export function suggestBowtieSide(name: string): BowtieSide {
  const s = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  return /(zaloh|obnov|kontinuit|havari|incident|reakc|detek|monitor|dohled|logov|zaznam|pojist|krizov|nouzov|evakua|recovery|backup|restore|respon|detect|insur)/.test(s) ? "mitigating" : "preventive";
}

/** Strana schopnosti jako bariéry: detekce a obnova zmírňují následky, ostatní brání vzniku události. */
export const BOWTIE_CAPABILITY_SIDE: Record<CapabilityKey, BowtieSide> = {
  edr: "preventive",
  mfa: "preventive",
  privileged_access: "preventive",
  segmentation: "preventive",
  vuln_mgmt: "preventive",
  hardening: "preventive",
  backup_recovery: "mitigating",
  supplier_assurance: "preventive",
  network_filtering: "preventive",
  detection: "mitigating",
};

/** Schopnosti, jejichž zavedení vyvrací závažný nález testu zabezpečení na aktivech rizika. */
export const SECTEST_REFUTES: CapabilityKey[] = ["vuln_mgmt", "hardening", "network_filtering", "segmentation"];

const RANK: Record<BarrierEffectiveness, number> = { unknown: 0, ineffective: 1, partial: 2, effective: 3 };
const capAt = (e: BarrierEffectiveness, max: BarrierEffectiveness) => (e !== "unknown" && RANK[e] > RANK[max] ? max : e);

/**
 * Účinnost opatření jako bariéry: poslední dokončený test opatření má přednost před hodnocením účinnosti;
 * otevřený kritický nález testu zabezpečení navázaný na opatření ho shodí na neúčinné, vysoký nejvýš na částečně účinné.
 */
export function controlBarrierEffectiveness(x: {
  test: { result: string; at: string | null } | null;
  assessed: string;
  sectest: { critical: number; high: number };
  controlId: string;
}): { effectiveness: BarrierEffectiveness; evidence: BarrierEvidence[] } {
  const evidence: BarrierEvidence[] = [];
  let e: BarrierEffectiveness = "unknown";
  if (x.test && x.test.result !== "not_tested") {
    e = x.test.result === "effective" ? "effective" : x.test.result === "effective_with_exceptions" ? "partial" : "ineffective";
    evidence.push({ key: `bt.ev.test.${x.test.result}`, at: x.test.at, path: `/controls/${x.controlId}` });
  } else if (x.assessed !== "not_assessed") {
    e = x.assessed === "effective" ? "effective" : x.assessed === "partially_effective" ? "partial" : "ineffective";
    evidence.push({ key: `bt.ev.assessed.${x.assessed}`, path: `/controls/${x.controlId}` });
  }
  if (x.sectest.critical) {
    e = "ineffective";
    evidence.push({ key: "bt.ev.sectest.critical", params: { n: x.sectest.critical }, path: "/security-tests" });
  } else if (x.sectest.high) {
    e = e === "unknown" ? "partial" : capAt(e, "partial");
    evidence.push({ key: "bt.ev.sectest.high", params: { n: x.sectest.high }, path: "/security-tests" });
  }
  return { effectiveness: e, evidence };
}

/** Účinnost schopnosti jako bariéry: stav profilu schopností; závažný nález testu zabezpečení na aktivech rizika ji omezí. */
export function capabilityBarrierEffectiveness(x: {
  key: CapabilityKey;
  status: CapabilityStatus;
  confidence: string;
  coverage: number | null;
  sectest: { critical: number; high: number };
}): { effectiveness: BarrierEffectiveness; evidence: BarrierEvidence[] } {
  const evidence: BarrierEvidence[] = [{ key: `bt.ev.capability.${x.confidence === "declared" ? "declared" : "measured"}`, params: { status: x.status, cov: x.coverage == null ? "–" : `${Math.round(x.coverage * 100)} %` }, path: "/risks/scenarios?tab=capabilities" }];
  let e: BarrierEffectiveness = x.status === "strong" ? "effective" : x.status === "partial" ? "partial" : x.status === "weak" ? "ineffective" : "unknown";
  const n = x.sectest.critical + x.sectest.high;
  if (n && SECTEST_REFUTES.includes(x.key)) {
    if (e === "effective") e = "partial";
    evidence.push({ key: "bt.ev.sectestAssets", params: { n }, path: "/security-tests" });
  }
  return { effectiveness: e, evidence };
}
