/* ============================================================
 * Katalog hrozeb AI pro analýzu rizik (v1.163, ADR-252): rizika OWASP Top 10 pro aplikace s LLM 2026 a techniky
 * MITRE ATLAS jako položky katalogu hrozeb. Doplňují se na pokyn (sady „llm“ / „atlas“), idempotentně podle kódu.
 * ============================================================ */
import { z } from "zod";
import { ATLAS_TACTICS, ATLAS_TECHNIQUES, ATLAS_VERSION, LLM_TOP10, LLM_TOP10_VERSION, atlasTechniqueUrl } from "./aiThreats";

export const AI_THREAT_SETS = ["llm", "atlas"] as const;
export type AiThreatSet = (typeof AI_THREAT_SETS)[number];
export const AiThreatImportInput = z.object({ sets: z.array(z.enum(AI_THREAT_SETS)).min(1) });
export type AiThreatImportInput = z.input<typeof AiThreatImportInput>;
export interface AiThreatImportDto {
  added: number;
  existing: number;
}

export const AI_SOURCE_LLM = `OWASP Top 10 for LLM Applications ${LLM_TOP10_VERSION}`;
export const AI_SOURCE_ATLAS = `MITRE ATLAS ${ATLAS_VERSION}`;

const tacticName = (id: string) => ATLAS_TACTICS.find((t) => t.id === id)?.name ?? id;

export interface AiCatalogRow {
  code: string;
  name: string;
  category: string;
  description: string;
  affectsC: boolean;
  affectsI: boolean;
  affectsA: boolean;
  source: string;
  /** Techniky ATLAS se doplňují neaktivní (knihovna k výběru) – aktivní hrozby se posuzují u každého primárního aktiva. */
  isActive: boolean;
}

/** Položky katalogu hrozeb pro zvolené sady (anglické znění zdrojů, popisky CONTIX česky). */
export function aiCatalogRows(sets: readonly AiThreatSet[]): AiCatalogRow[] {
  const out: AiCatalogRow[] = [];
  if (sets.includes("llm"))
    for (const x of LLM_TOP10) {
      const prim = x.atlas.filter((a) => a.primary).map((a) => `${a.id} ${tacticName(a.id)}`);
      const sup = x.atlas.filter((a) => !a.primary).map((a) => `${a.id} ${tacticName(a.id)}`);
      out.push({
        code: `${x.code}:${LLM_TOP10_VERSION}`,
        name: x.name,
        category: "AI – OWASP LLM Top 10",
        description: [
          x.description,
          x.mitigations.length ? `Opatření podle OWASP:\n${x.mitigations.map((m) => `• ${m}`).join("\n")}` : "",
          prim.length ? `Taktiky MITRE ATLAS (podle OWASP) – hlavní: ${prim.join(", ")}${sup.length ? `; podpůrné: ${sup.join(", ")}` : ""}` : "",
          `Zdroj: ${AI_SOURCE_LLM}, © OWASP Foundation, CC BY-SA 4.0 – https://genai.owasp.org/`,
        ]
          .filter(Boolean)
          .join("\n\n"),
        affectsC: x.c,
        affectsI: x.i,
        affectsA: x.a,
        source: AI_SOURCE_LLM,
        isActive: true,
      });
    }
  if (sets.includes("atlas"))
    for (const x of ATLAS_TECHNIQUES) {
      out.push({
        code: x.id,
        name: x.name,
        category: `AI – MITRE ATLAS: ${x.tactics.map(tacticName).join(", ")}`.slice(0, 200),
        description: [
          x.description,
          `Taktiky: ${x.tactics.map((t) => `${t} ${tacticName(t)}`).join(", ")}${x.maturity ? ` · zralost: ${x.maturity}` : ""}`,
          `Zdroj: ${AI_SOURCE_ATLAS}, © MITRE, Apache License 2.0 – ${atlasTechniqueUrl(x.id)}`,
        ].join("\n\n"),
        affectsC: true,
        affectsI: true,
        affectsA: true,
        source: AI_SOURCE_ATLAS,
        isActive: false,
      });
    }
  return out;
}
