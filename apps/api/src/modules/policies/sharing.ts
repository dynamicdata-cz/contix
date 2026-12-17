/* ============================================================
 * Rozsah platnosti dokumentů ve skupině (v1.200, ADR-283).
 * Dokument vlastní jedna společnost (policies.company_id); v dalších společnostech platí řádkem
 * policy_companies nebo příznakem share_with_subsidiaries (všechny dceřiné společnosti vlastní společnosti,
 * i později založené – vyhodnocuje se dynamicky přes strom společností). Mimo vlastní společnost jen pro čtení.
 * ============================================================ */
import { ancestorsOf, EMPTY_AUDIENCE, policyEffectiveCompanies, type Audience } from "@contix/shared";
import { and, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import type { Context } from "hono";
import { getCompanies, hasPermIn, scopeOf } from "../../auth/scope";
import type { AppEnv } from "../../auth/service";
import type { Db } from "../../db/client";
import { policies, policyCompanies } from "../../db/schema";
import type { AudienceMember, AudienceOpts } from "../org/audience";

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

/** Řádky rozsahu platnosti s okruhem cílové společnosti (null = všichni zaměstnanci). */
export async function shareRowsMap(db: Db, policyIds: string[]): Promise<Map<string, { companyId: string; audience: Audience | null }[]>> {
  const out = new Map<string, { companyId: string; audience: Audience | null }[]>();
  if (!policyIds.length) return out;
  const rows = await db.select({ p: policyCompanies.policyId, c: policyCompanies.companyId, a: policyCompanies.audience }).from(policyCompanies).where(inArray(policyCompanies.policyId, policyIds));
  for (const r of rows) out.set(r.p, [...(out.get(r.p) ?? []), { companyId: r.c, audience: r.a ?? null }]);
  return out;
}

/** Výchozí okruh ve společnosti rozsahu platnosti: všichni její zaměstnanci (ADR-283). */
export const ALL_EMPLOYEES: Audience = { ...EMPTY_AUDIENCE, all: true };

type Resolve = (companyId: string, a: Audience, opts?: AudienceOpts) => AudienceMember[];
type Co = { id: string; parentId: string | null; active?: boolean };

/**
 * Okruh dotčených osob dokumentu po společnostech (ADR-283, fáze 2): okruh vlastní společnosti jen z jejích uživatelů
 * a funkčních míst („Všichni“ = zaměstnanci vlastní společnosti) + v každé společnosti rozsahu platnosti její okruh
 * (výchozí všichni její zaměstnanci). Každá osoba jednou, se společností, za kterou je v okruhu.
 */
export function policyAudienceMembers(
  resolve: Resolve,
  companies: Co[],
  p: { companyId: string; audience: Audience; shareWithSubsidiaries: boolean },
  rows: { companyId: string; audience: Audience | null }[],
): AudienceMember[] {
  const out = new Map<string, AudienceMember>();
  const add = (list: AudienceMember[]) => {
    for (const m of list) if (!out.has(m.userId)) out.set(m.userId, m);
  };
  add(resolve(p.companyId, p.audience, { companyOnly: true }));
  for (const id of policyEffectiveCompanies(companies, p, rows.map((r) => r.companyId))) add(resolve(id, rows.find((r) => r.companyId === id)?.audience ?? ALL_EMPLOYEES, { companyOnly: true }));
  return [...out.values()].sort((x, y) => x.name.localeCompare(y.name, "cs"));
}
