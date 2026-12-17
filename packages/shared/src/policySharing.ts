import { z } from "zod";
import { ancestorsOf, descendantsOf } from "./companies";
import { Audience } from "./policies";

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
