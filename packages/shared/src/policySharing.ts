import { z } from "zod";
import { ancestorsOf, descendantsOf } from "./companies";
import { Audience } from "./policies";
import { CROSSWALK_409 } from "./frameworks";

/* ============================================================
 * Rozsah platnosti dokumentů ve skupině (v1.200, ADR-283).
 * Dokument zůstává v jedné vlastní společnosti (vlastník, verze, schvalování, přezkum, skartace);
 * rozsahem platnosti ho vlastní společnost zpřístupní dalším společnostem skupiny – tam je jen pro čtení.
 * ============================================================ */

/** Rozsah platnosti: jen vlastní společnost / celá skupina (i budoucí dceřiné) / vybrané společnosti. */
export const POLICY_SCOPES = ["own", "group", "selected"] as const;
export type PolicyScope = (typeof POLICY_SCOPES)[number];

export const PolicyShareInput = z.object({
  companyIds: z.array(z.string().uuid()).max(200),
  shareWithSubsidiaries: z.boolean().default(false),
  /** Potvrzení zařazení dokumentu „Přísně důvěrné“ do jiných společností. */
  confirmRestricted: z.boolean().optional(),
});
export type PolicyShareInput = z.infer<typeof PolicyShareInput>;

/** Okruh dotčených osob v cílové společnosti (null = všichni zaměstnanci té společnosti). */
export const PolicyScopeAudienceInput = z.object({ audience: Audience.nullable() });
export type PolicyScopeAudienceInput = z.infer<typeof PolicyScopeAudienceInput>;

export interface PolicyShareDto {
  ownerCompanyId: string;
  shareWithSubsidiaries: boolean;
  /** Výslovně vybrané společnosti (řádky rozsahu platnosti). */
  sharedWith: string[];
  /** Kde dokument skutečně platí kromě vlastní společnosti (výčet + dceřiné při „celé skupině“). */
  effective: string[];
}

/** Rozsah pro UI z uložených hodnot. */
export function policyScopeOf(p: { shareWithSubsidiaries: boolean; sharedWith: string[] }): PolicyScope {
  return p.shareWithSubsidiaries ? "group" : p.sharedWith.length ? "selected" : "own";
}

/**
 * Oddíly vyhlášky 409 → oddíly vyhlášky 410 (převod přes CROSSWALK_409) pro sdílený dokument společnosti s vyhláškou 409
 * v dceřiné společnosti s vyhláškou 410. Opačně (410 → 409) se nepřevádí – 410 je hrubší.
 */
export function sections409to410(sections: string[]): string[] {
  const out = new Set<string>();
  for (const s of sections) {
    const n = s.match(/§\s*(\d+)/)?.[1];
    for (const x of (n && CROSSWALK_409[n]?.cz410) || []) out.add(`§ ${x}`);
  }
  return [...out];
}

/**
 * Oddíly sdíleného dokumentu platné ve společnosti rozsahu: stejná vyhláška → oddíly beze změny („section“),
 * vyhláška 409 → 410 přes převodník („crosswalk“, orientačně), jinak nic.
 */
export function sharedDocSections(sections: string[], ownerDecree: string, targetDecree: string): { sections: string[]; via: "section" | "crosswalk" } | null {
  if (ownerDecree === targetDecree) return { sections, via: "section" };
  if (ownerDecree === "cz409" && targetDecree === "cz410") return { sections: sections409to410(sections), via: "crosswalk" };
  return null;
}

/** Přijetí dokumentu skupiny ve společnosti rozsahu (rozhodnutí o přijetí, ADR-283 fáze 4). */
export const PolicyAdoptionInput = z.object({
  adoptedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Rozhodnutí o přijetí – dokument cílové společnosti (např. 00.14). */
  adoptedByPolicyId: z.string().uuid().nullable().optional(),
  /** null = „v platném znění“ (nová verze se znovu nepřijímá); jinak konkrétní verze. */
  versionId: z.string().uuid().nullable().optional(),
  note: z.string().trim().max(1000).nullable().optional(),
});
export type PolicyAdoptionInput = z.input<typeof PolicyAdoptionInput>;

export interface PolicyAdoptionDto {
  adoptedAt: string;
  adoptedBy: { id: string; code: string | null; title: string } | null;
  /** Přijatá verze; null = v platném znění. */
  version: string | null;
  /** Platná verze je novější než přijatá – dokument je třeba přijmout znovu. */
  outdated: boolean;
  currentVersion: string | null;
  note: string | null;
}

export const PolicyCompanyRequirementsInput = z.object({ requirementIds: z.array(z.string().min(1).max(100)).max(500) });
export type PolicyCompanyRequirementsInput = z.infer<typeof PolicyCompanyRequirementsInput>;

/** Vazba sdíleného dokumentu na záznam cílové společnosti (zakládá se z karty záznamu). */
export const POLICY_TARGET_LINK_KINDS = ["process", "asset", "risk", "supplier", "control"] as const;
export type PolicyTargetLinkKind = (typeof POLICY_TARGET_LINK_KINDS)[number];
export const PolicyTargetLinkInput = z.object({ kind: z.enum(POLICY_TARGET_LINK_KINDS), targetId: z.string().uuid() });
export type PolicyTargetLinkInput = z.infer<typeof PolicyTargetLinkInput>;

type CoRow = { id: string; parentId: string | null; active?: boolean };

/**
 * Společnosti, do kterých smí vlastní společnost dokument zařadit: dceřiné společnosti vlastní společnosti a sesterské
 * společnosti pod stejnou společností nejvyšší úrovně (přímý potomek kořene). Ne nahoru (holding vidí data dceřiných
 * společností přes zděděné role) a ne vlastní společnost.
 */
export function policyShareTargets(rows: CoRow[], ownerId: string): string[] {
  const chain = ancestorsOf(rows, ownerId); // vlastní → kořen
  const top = chain.length >= 2 ? chain[chain.length - 2]! : ownerId; // přímý potomek kořene (nebo kořen sám)
  const up = new Set(chain);
  return descendantsOf(rows, top).filter((id) => !up.has(id) && rows.find((r) => r.id === id)?.active !== false);
}

/** Kde dokument platí kromě vlastní společnosti: výčet + při „celé skupině“ všechny aktivní dceřiné společnosti. */
export function policyEffectiveCompanies(rows: CoRow[], p: { companyId: string; shareWithSubsidiaries: boolean }, sharedWith: string[]): string[] {
  const out = new Set(sharedWith.filter((id) => id !== p.companyId));
  if (p.shareWithSubsidiaries) for (const id of descendantsOf(rows, p.companyId)) if (id !== p.companyId && rows.find((r) => r.id === id)?.active !== false) out.add(id);
  return [...out];
}
