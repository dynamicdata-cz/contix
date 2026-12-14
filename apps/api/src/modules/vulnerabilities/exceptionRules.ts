import { vulnExceptionMatches } from "@contix/shared";
import { and, eq, inArray, sql, type SQL } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "../../db/client";
import { assetVulnerabilities, assets, vulnExceptionRules } from "../../db/schema";

/* ============================================================
 * Pravidla výjimek (v1.189, ADR-276): výjimka nebo „falešně pozitivní“ pro CVE / produkt / verzi v celé
 * organizaci. Aktivní pravidlo nastaví stav odpovídajícím otevřeným nálezům (s `autoApply` i novým při každé
 * synchronizaci); vypnuté, smazané nebo prošlé pravidlo vrátí své nálezy mezi otevřené. Ruční výjimky
 * u jednotlivých nálezů pravidla nemění a nález, který uživatel ručně znovu otevře, pravidlo znovu neoznačí.
 * ============================================================ */

type Rule = typeof vulnExceptionRules.$inferSelect;
type RuleCore = Pick<Rule, "companyId" | "cveId" | "product" | "version" | "versionMode" | "scope">;
const CHUNK = 1000;

/** Společnosti, na které pravidlo míří: vybraná, u „skupiny“ i všechny dceřiné (rekurzivně). */
export async function ruleCompanyIds(db: Db, r: Pick<Rule, "companyId" | "scope">): Promise<string[]> {
  if (r.scope !== "group") return [r.companyId];
  const rows = await db.execute<{ id: string }>(
    sql`with recursive t(id) as (select ${r.companyId}::uuid union select c.id from companies c join t on c.parent_id = t.id) select id from t`,
  );
  return (rows as unknown as { id: string }[]).map((x) => x.id);
}

/** Podmínky v SQL (CVE, produkt, společnosti); verze se porovnává až v aplikaci (různé formáty verzí). */
function candidateWhere(r: RuleCore, companyIds: string[]): SQL {
  return and(
    inArray(assetVulnerabilities.assetId, sql`(select ${assets.id} from ${assets} where ${inArray(assets.companyId, companyIds)})`),
    r.cveId ? sql`upper(${assetVulnerabilities.cveId}) = ${r.cveId.toUpperCase()}` : undefined,
    r.product ? sql`lower(trim(${assetVulnerabilities.packageName})) = ${r.product.trim().toLowerCase()}` : undefined,
  )!;
}

/** Otevřené nálezy, které pravidlu odpovídají. Nález, který uživatel u pravidla ručně znovu otevřel
 * (otevřený, ale stále s vazbou na pravidlo), pravidlo znovu neoznačí. */
async function matchingOpen(db: Db, r: RuleCore & { id?: string }, companyIds: string[]) {
  const rows = await db
    .select({ id: assetVulnerabilities.id, assetId: assetVulnerabilities.assetId, cveId: assetVulnerabilities.cveId, packageName: assetVulnerabilities.packageName, packageVersion: assetVulnerabilities.packageVersion })
    .from(assetVulnerabilities)
    .where(and(eq(assetVulnerabilities.status, "open"), candidateWhere(r, companyIds), r.id ? sql`${assetVulnerabilities.exceptionRuleId} is distinct from ${r.id}::uuid` : undefined))
    .limit(200_000);
  return rows.filter((f) => vulnExceptionMatches(r, f));
}

const OPEN_FIELDS = { status: "open" as const, exceptionRuleId: null, acceptedBy: null, acceptedReason: null, acceptedUntil: null, triageReason: null, triagedBy: null, triagedAt: null };

async function chunked(ids: string[], fn: (part: string[]) => Promise<unknown>) {
  for (let i = 0; i < ids.length; i += CHUNK) await fn(ids.slice(i, i + CHUNK));
}

/** Náhled (neuložené pravidlo): kolik otevřených nálezů a na kolika aktivech by pravidlo zasáhlo. */
export async function previewExceptionRule(db: Db, input: z.infer<typeof import("@contix/shared").VulnExceptionRuleInput>, companyId: string) {
  const r = { ...input, companyId, cveId: input.cveId ?? null, product: input.product ?? null, version: input.version ?? null };
  const companies = await ruleCompanyIds(db, r);
  const rows = await matchingOpen(db, r, companies);
  const assetIds = [...new Set(rows.map((x) => x.assetId))];
  const names = assetIds.length
    ? await db.select({ name: assets.name }).from(assets).where(inArray(assets.id, assetIds.slice(0, 5)))
    : [];
  // ostatní verze téhož produktu / CVE, které pravidlo záměrně nezasáhne (pro kontrolu rozsahu)
  const others = await db
    .select({ v: assetVulnerabilities.packageVersion, n: sql<number>`count(*)::int` })
    .from(assetVulnerabilities)
    .where(and(eq(assetVulnerabilities.status, "open"), candidateWhere(r, companies)))
    .groupBy(assetVulnerabilities.packageVersion)
    .limit(50);
  const excluded = others.filter((o) => !rows.some((x) => x.packageVersion === o.v)).map((o) => ({ version: o.v, count: o.n }));
  return { findings: rows.length, assets: assetIds.length, sampleAssets: names.map((x) => x.name), excludedVersions: excluded.slice(0, 10) };
}

/**
 * Použije pravidla výjimek. `initial` = právě vytvořené / upravené pravidlo – použije se i bez `autoApply`
 * (jednorázové pravidlo pokryje jen nálezy existující v tu chvíli).
 */
export async function applyExceptionRules(db: Db, o: { ruleIds?: string[]; companyIds?: string[]; initial?: boolean } = {}, now = new Date()) {
  const res = { applied: 0, released: 0 };
  const today = now.toISOString().slice(0, 10);
  const rules = await db
    .select()
    .from(vulnExceptionRules)
    .where(and(o.ruleIds ? inArray(vulnExceptionRules.id, o.ruleIds) : undefined, o.companyIds ? inArray(vulnExceptionRules.companyId, o.companyIds) : undefined));
  for (const rule of rules) {
    const owned = eq(assetVulnerabilities.exceptionRuleId, rule.id);
    const effective = rule.active && !(rule.until && rule.until < today);
    if (!effective) {
      res.released += await releaseOwned(db, rule.id);
      continue;
    }
    // vyřešený nález vazbu ztrácí – když se znovu objeví, pravidlo ho označí jako nový
    await db.update(assetVulnerabilities).set({ exceptionRuleId: null }).where(and(owned, eq(assetVulnerabilities.status, "resolved")));
    const companies = await ruleCompanyIds(db, rule);
    // nálezy, které pravidlu už neodpovídají (pravidlo se upravilo) → zpět mezi otevřené
    const mine = await db
      .select({ id: assetVulnerabilities.id, cveId: assetVulnerabilities.cveId, packageName: assetVulnerabilities.packageName, packageVersion: assetVulnerabilities.packageVersion, assetId: assetVulnerabilities.assetId, companyId: assets.companyId })
      .from(assetVulnerabilities)
      .innerJoin(assets, eq(assets.id, assetVulnerabilities.assetId))
      .where(and(owned, inArray(assetVulnerabilities.status, ["accepted", "false_positive"])));
    const stale = mine.filter((f) => !companies.includes(f.companyId) || !vulnExceptionMatches(rule, f)).map((f) => f.id);
    await chunked(stale, (ids) => db.update(assetVulnerabilities).set(OPEN_FIELDS).where(inArray(assetVulnerabilities.id, ids)));
    res.released += stale.length;
    // změna stavu pravidla (výjimka ↔ falešně pozitivní) se promítne i do už označených nálezů
    const wrongStatus = mine.filter((f) => !stale.includes(f.id)).map((f) => f.id);
    if (!rule.autoApply && !o.initial) {
      await db.update(vulnExceptionRules).set({ lastAppliedAt: now }).where(eq(vulnExceptionRules.id, rule.id));
      continue;
    }
    const fresh = (await matchingOpen(db, rule, companies)).map((f) => f.id);
    const set =
      rule.status === "accepted"
        ? { status: "accepted" as const, exceptionRuleId: rule.id, acceptedBy: rule.createdById, acceptedReason: `Pravidlo výjimky: ${rule.reason}`.slice(0, 2000), acceptedUntil: rule.until, triageReason: null, triagedBy: null, triagedAt: null }
        : { status: "false_positive" as const, exceptionRuleId: rule.id, triageReason: `Pravidlo výjimky: ${rule.reason}`.slice(0, 2000), triagedBy: rule.createdById, triagedAt: now, acceptedBy: null, acceptedReason: null, acceptedUntil: null };
    await chunked([...fresh, ...wrongStatus], (ids) => db.update(assetVulnerabilities).set(set).where(inArray(assetVulnerabilities.id, ids)));
    res.applied += fresh.length;
    await db.update(vulnExceptionRules).set({ lastAppliedAt: now }).where(eq(vulnExceptionRules.id, rule.id));
  }
  return res;
}

/** Vrátí nálezy pravidla mezi otevřené (vypnutí, smazání, vypršení). */
export async function releaseOwned(db: Db, ruleId: string) {
  const r = await db
    .update(assetVulnerabilities)
    .set(OPEN_FIELDS)
    .where(and(eq(assetVulnerabilities.exceptionRuleId, ruleId), inArray(assetVulnerabilities.status, ["accepted", "false_positive"])))
    .returning({ id: assetVulnerabilities.id });
  // nálezy, které mezitím otevřelo vypršení výjimky – jen odpojit
  await db.update(assetVulnerabilities).set({ exceptionRuleId: null }).where(eq(assetVulnerabilities.exceptionRuleId, ruleId));
  return r.length;
}

/** Počty nálezů a aktiv, na které pravidla právě uplatňují výjimku. */
export async function exceptionRuleCounts(db: Db, ruleIds: string[]) {
  if (!ruleIds.length) return new Map<string, { applied: number; assets: number }>();
  const rows = await db
    .select({ id: assetVulnerabilities.exceptionRuleId, n: sql<number>`count(*)::int`, a: sql<number>`count(distinct ${assetVulnerabilities.assetId})::int` })
    .from(assetVulnerabilities)
    .where(and(inArray(assetVulnerabilities.exceptionRuleId, ruleIds), inArray(assetVulnerabilities.status, ["accepted", "false_positive"])))
    .groupBy(assetVulnerabilities.exceptionRuleId);
  return new Map(rows.map((r) => [r.id!, { applied: r.n, assets: r.a }]));
}

