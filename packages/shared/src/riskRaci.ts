import { z } from "zod";
import { SECURITY_ROLES } from "./org";
import { BUILTIN_THREATS } from "./risk";

/* ============================================================
 * RACI rizik podle typu hrozby (v1.246, ADR-318).
 * Ke každé kategorii hrozby z katalogu výchozí matice: kdo za riziko odpovídá (R), kdo ho schvaluje (A),
 * koho se ptají (C) a koho informují (I). Role odpovídají zákonu č. 264/2025 Sb. a vyhláškám 409/410 (bezpečnostní
 * role funkčních míst), ne korporátním funkcím. Výchozí rozdělení je NÁVRH k úpravě, ne výklad zákona.
 * Ukládá se po rolích (ne po osobách): kdo roli zastává, se dohledá z funkčních míst. Vlastník rizika je vždy R.
 * ============================================================ */

export const RACI_ROLES = ["top_management", "kb_manager", "kb_architect", "asset_garant", "kb_auditor", "dpo"] as const;
export type RaciRole = (typeof RACI_ROLES)[number];
export const RACI_LETTERS = ["R", "A", "C", "I"] as const;
export type RaciLetter = (typeof RACI_LETTERS)[number];
export type RaciEntries = Partial<Record<RaciRole, RaciLetter>>;

/** Bezpečnostní role funkčního místa, které roli RACI zastává (vrcholné vedení = vedoucí nejvyššího útvaru). */
export const RACI_SECURITY_ROLE: Record<Exclude<RaciRole, "top_management">, (typeof SECURITY_ROLES)[number]> = {
  kb_manager: "Manažer kybernetické bezpečnosti",
  kb_architect: "Architekt kybernetické bezpečnosti",
  asset_garant: "Garant aktiva",
  kb_auditor: "Auditor kybernetické bezpečnosti",
  dpo: "Pověřenec pro ochranu osobních údajů",
};

/** V nižším režimu (vyhláška 410) architekt a auditor KB nejsou povinné role. */
export const RACI_OPTIONAL_LOWER: readonly RaciRole[] = ["kb_architect", "kb_auditor"];

export const RACI_DEFAULT_CATEGORY = "_default";
/** Kategorie hrozeb z vestavěného katalogu (vyhláška 409, příloha) + výchozí pro vlastní kategorie. */
export const RACI_CATEGORIES: string[] = [...new Set(BUILTIN_THREATS.map((t) => t.category))];

/** Výchozí matice (návrh k diskuzi – rozdělení A a R ověřte proti vymezení rolí v zákoně a vyhláškách). */
export const DEFAULT_RACI: Record<string, RaciEntries> = {
  "Kybernetický útok": { top_management: "A", kb_manager: "R", kb_architect: "C", asset_garant: "C", kb_auditor: "I", dpo: "I" },
  "Lidský faktor": { top_management: "A", kb_manager: "R", kb_architect: "C", asset_garant: "C", kb_auditor: "I", dpo: "I" },
  "Technické selhání": { top_management: "A", kb_manager: "C", kb_architect: "C", asset_garant: "R", kb_auditor: "I" },
  "Infrastruktura a služby": { top_management: "A", kb_manager: "C", kb_architect: "C", asset_garant: "R", kb_auditor: "I" },
  Dodavatelé: { top_management: "A", kb_manager: "R", kb_architect: "C", asset_garant: "C", kb_auditor: "I", dpo: "C" },
  "Fyzická bezpečnost": { top_management: "A", kb_manager: "C", asset_garant: "R", kb_auditor: "I" },
  "Právní a smluvní": { top_management: "A", kb_manager: "R", asset_garant: "C", kb_auditor: "I", dpo: "C" },
  "Jurisdikce a umístění": { top_management: "A", kb_manager: "R", kb_architect: "C", asset_garant: "C", kb_auditor: "I", dpo: "C" },
  [RACI_DEFAULT_CATEGORY]: { top_management: "A", kb_manager: "R", asset_garant: "C", kb_auditor: "I" },
};

/** Matice pro kategorii: vlastní úprava společnosti, jinak výchozí, jinak výchozí pro neznámou kategorii. */
export function raciForCategory(category: string | null | undefined, custom: Record<string, RaciEntries> = {}): RaciEntries {
  const c = category ?? RACI_DEFAULT_CATEGORY;
  return custom[c] ?? DEFAULT_RACI[c] ?? custom[RACI_DEFAULT_CATEGORY] ?? DEFAULT_RACI[RACI_DEFAULT_CATEGORY]!;
}

/** Chyba matice (null = v pořádku): právě jedno A. */
export function raciError(e: RaciEntries): "no_a" | "many_a" | null {
  const a = Object.values(e).filter((x) => x === "A").length;
  return a === 0 ? "no_a" : a > 1 ? "many_a" : null;
}

const Entries = z
  .partialRecord(z.enum(RACI_ROLES), z.enum(RACI_LETTERS).nullable())
  .transform((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v)) as RaciEntries)
  .refine((e) => raciError(e) === null, { message: "Matice RACI musí mít právě jedno A (kdo riziko schvaluje)." });

export const RiskRaciInput = z.object({ entries: Entries });
export type RiskRaciInput = z.input<typeof RiskRaciInput>;
export const RaciTemplateInput = z.object({ companyId: z.string().uuid().optional(), category: z.string().trim().min(1).max(200), entries: Entries });
export type RaciTemplateInput = z.input<typeof RaciTemplateInput>;

export interface RaciHolder {
  positionId: string;
  name: string;
  users: string[];
}
export interface RaciRoleRow {
  role: RaciRole;
  letter: RaciLetter | null;
  holders: RaciHolder[];
  /** Role nepovinná v režimu společnosti (nižší režim: architekt, auditor). */
  optional: boolean;
  /** Role má písmeno, ale nikdo ji nezastává (a není nepovinná). */
  missing: boolean;
}
export interface RiskRaciDto {
  riskId: string;
  category: string;
  /** true = předvyplněno ze šablony (riziko nemá vlastní úpravu). */
  fromTemplate: boolean;
  rows: RaciRoleRow[];
  /** Vlastník rizika – vždy R. */
  owner: { positionId: string; name: string } | null;
  regime: string;
}
export interface RaciTemplateDto {
  companyId: string;
  regime: string;
  categories: { category: string; entries: RaciEntries; custom: boolean; risks: number }[];
  holders: Record<RaciRole, RaciHolder[]>;
}
