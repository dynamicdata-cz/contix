/* ============================================================
 * Bow-tie diagram rizika (v1.169, ADR-256): příčiny → událost (riziko) → následky, s preventivními bariérami
 * vlevo a zmírňujícími vpravo. Bariéry = opatření navázaná na riziko a akce plánu zvládání; jejich stranu určí
 * uživatel, do té doby CONTIX navrhne stranu podle názvu (označeno jako návrh).
 * ============================================================ */
import { z } from "zod";

export const BOWTIE_SIDES = ["preventive", "mitigating"] as const;
export type BowtieSide = (typeof BOWTIE_SIDES)[number];

export const BowtieInput = z.object({
  causes: z.array(z.string().trim().min(1).max(300)).max(30),
  consequences: z.array(z.string().trim().min(1).max(300)).max(30),
  /** Strana bariéry podle id opatření / akce; null = nezařazovat do diagramu. */
  barriers: z.record(z.string().uuid(), z.enum(BOWTIE_SIDES).nullable()),
});
export type BowtieInput = z.input<typeof BowtieInput>;

export interface BowtieItem {
  text: string;
  /** Odvozeno z rizika (hrozba, slabé místo, dotčená složka C/I/A) – nelze smazat, jen doplnit vlastní. */
  auto: "threat" | "weakness" | "c" | "i" | "a" | null;
}

export interface BowtieBarrier {
  kind: "control" | "action";
  id: string;
  code: string | null;
  name: string;
  status: string;
  /** Strana z uložení, nebo návrh CONTIX (suggested = true), nebo null = vyřazeno z diagramu. */
  side: BowtieSide | null;
  suggested: boolean;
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
