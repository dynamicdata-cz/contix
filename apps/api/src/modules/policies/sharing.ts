/* ============================================================
 * Rozsah platnosti dokumentů ve skupině (v1.200, ADR-283).
 * Dokument vlastní jedna společnost (policies.company_id); v dalších společnostech platí řádkem
 * policy_companies nebo příznakem share_with_subsidiaries (všechny dceřiné společnosti vlastní společnosti,
 * i později založené – vyhodnocuje se dynamicky přes strom společností). Mimo vlastní společnost jen pro čtení.
 * ============================================================ */
import { ancestorsOf, policyEffectiveCompanies } from "@contix/shared";
import { and, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import type { Context } from "hono";
import { getCompanies, hasPermIn, scopeOf } from "../../auth/scope";
import type { AppEnv } from "../../auth/service";
import type { Db } from "../../db/client";
import { policies, policyCompanies } from "../../db/schema";

type Ctx = Context<AppEnv>;
type PolicyLike = { id: string; companyId: string; shareWithSubsidiaries: boolean };

/**
 * Podmínka „dokument platí v některé ze společností `ids`“: vlastní ho některá z nich, je do ní výslovně zařazený,
 * nebo má rozsah „celá skupina“ a jeho vlastní společnost je předkem některé z nich.
 * Dotaz musí číst z tabulky `policies` bez aliasu.
 */
export async function policyInCompanies(db: Db, ids: string[]): Promise<SQL> {
  if (!ids.length) return sql`false`;
  const all = await getCompanies(db);
  const anc = [...new Set(ids.flatMap((id) => ancestorsOf(all, id).slice(1)))];
  const idList = sql.join(
    ids.map((x) => sql`${x}::uuid`),
    sql`, `,
  );
  const parts: SQL[] = [inArray(policies.companyId, ids), sql`exists (select 1 from policy_companies pc where pc.policy_id = ${policies.id} and pc.company_id in (${idList}))`];
  if (anc.length) parts.push(and(eq(policies.shareWithSubsidiaries, true), inArray(policies.companyId, anc))!);
  return or(...parts)!;
}

/** Dokumenty platné ve společnostech rozsahu požadavku (vlastní i sdílené). */
export const policyInScope = (db: Db, c: Ctx) => policyInCompanies(db, scopeOf(c).ids);

/** Výslovně vybrané společnosti rozsahu platnosti po dokumentech. */
export async function sharedWithMap(db: Db, policyIds: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!policyIds.length) return out;
  const rows = await db.select({ p: policyCompanies.policyId, c: policyCompanies.companyId }).from(policyCompanies).where(inArray(policyCompanies.policyId, policyIds));
  for (const r of rows) out.set(r.p, [...(out.get(r.p) ?? []), r.c]);
  for (const v of out.values()) v.sort();
  return out;
}

/** Kde dokument platí kromě vlastní společnosti. */
export async function effectiveCompaniesOf(db: Db, p: PolicyLike): Promise<string[]> {
  const shared = (await sharedWithMap(db, [p.id])).get(p.id) ?? [];
  return policyEffectiveCompanies(await getCompanies(db), p, shared);
}

/**
 * Přístup ke čtení dokumentu: `owned` = vlastní společnost je v rozsahu požadavku; jinak `sharedIn` = první společnost
 * rozsahu, ve které dokument platí a uživatel v ní má `policies:read`.
 */
export async function policyReadAccess(db: Db, c: Ctx, p: PolicyLike): Promise<{ owned: boolean; sharedIn: string | null }> {
  const ids = scopeOf(c).ids;
  if (ids.includes(p.companyId)) return { owned: true, sharedIn: null };
  const eff = await effectiveCompaniesOf(db, p);
  const sharedIn = ids.find((id) => eff.includes(id) && hasPermIn(c, "policies:read", id)) ?? null;
  return { owned: false, sharedIn };
}

/** Z `ids` ty dokumenty, které platí ve společnostech `companyIds` (pro filtrování vazeb u čtenáře sdíleného dokumentu). */
export async function visiblePolicyIds(db: Db, companyIds: string[], ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = await db
    .select({ id: policies.id })
    .from(policies)
    .where(and(inArray(policies.id, ids), await policyInCompanies(db, companyIds)));
  return new Set(rows.map((r) => r.id));
}
