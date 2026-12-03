/** DORA – registr informací (ADR-069): sestavení z dodavatelů, smluv, procesů a BIA; doplňkové údaje; balíček xBRL-CSV pro podání (ADR-232). */
import {
  buildDoraRegister,
  DoraContractInput,
  DoraEntity,
  DoraFunctionInput,
  DoraProvider,
  buildDoraPackage,
  cnbRatesUrl,
  cnbToBase,
  parseCnbRates,
  DoraPackageSettings,
  doraDefaultRefDate,
  validateDoraTables,
  type DoraXbrlIssue,
  type DoraContractIn,
  type DoraFunctionIn,
  type DoraProviderIn,
  type DoraRegister,
} from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { strToU8, zipSync, type Zippable } from "fflate";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { currentUser, requireModule, requirePerm } from "../../auth/middleware";
import { assertScope, getCompanies, hasPermIn, inScope, invalidateCompanies, scopeOf } from "../../auth/scope";
import { audit, type AppEnv } from "../../auth/service";
import type { Db } from "../../db/client";
import type { FetchLike } from "../discovery/connectors/wazuh";
import { biaAssessments, companies, processes, supplierContractProcesses, supplierContracts, suppliers } from "../../db/schema";

type Ctx = Context<AppEnv>;

/** Vstupy registru pro společnosti v rozsahu uživatele; vykazující = aktivní, jinak domovská v rozsahu, jinak první. */
export async function doraRegisterFor(db: Db, c: Ctx): Promise<DoraRegister> {
  const s = scopeOf(c);
  const all = await getCompanies(db);
  const reporting = s.active ?? (s.ids.includes(s.home) ? s.home : (s.ids[0] ?? all[0]!.id));
  return doraRegisterOf(db, s.ids, reporting);
}

const PackageQuery = z.object({
  refDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  level: z.enum(["IND", "CON"]).default("IND"),
});

/** Balíček xBRL-CSV (ADR-232): tabulky z registru, kontrola před exportem, název a soubory; nic se neodesílá. */
async function doraPackageFor(db: Db, c: Ctx, q: z.infer<typeof PackageQuery>) {
  const r = await doraRegisterFor(db, c);
  const rep = (await getCompanies(db)).find((x) => x.id === r.reportingCompanyId);
  const lei = rep?.dora?.lei ?? "";
  const country = rep?.dora?.country ?? "";
  const baseCurrency = rep?.dora?.currency ?? "EUR";
  const refDate = q.refDate ?? doraDefaultRefDate();
  const issues: DoraXbrlIssue[] = validateDoraTables(r.templates, { baseCurrency });
  if (!lei || !country) issues.unshift({ table: "B_01.01", row: null, column: !lei ? "c0010" : "c0030", rule: "required", severity: "error" });
  const pkg = buildDoraPackage(r.templates, { lei: lei || "LEI", level: q.level, country: country || "XX", refDate, baseCurrency });
  return { r, pkg, issues, refDate, level: q.level, baseCurrency };
}

/** Registr za zadané společnosti (zpráva pro vedení – KPI třetích stran IKT, ADR-086). */
export async function doraRegisterOf(db: Db, companyIds: string[], reporting: string): Promise<DoraRegister> {
  const all = await getCompanies(db);
  const supRows = companyIds.length ? await db.select().from(suppliers).where(inArray(suppliers.companyId, companyIds)) : [];
  const supIds = supRows.map((x) => x.id);
  const conRows = supIds.length ? await db.select().from(supplierContracts).where(inArray(supplierContracts.supplierId, supIds)) : [];
  const conIds = conRows.map((x) => x.id);
  const links = conIds.length ? await db.select().from(supplierContractProcesses).where(inArray(supplierContractProcesses.contractId, conIds)) : [];
  const procIds = [...new Set(links.map((l) => l.processId))];
  const [procRows, biaRows] = procIds.length
    ? await Promise.all([db.select().from(processes).where(inArray(processes.id, procIds)), db.select().from(biaAssessments).where(inArray(biaAssessments.processId, procIds))])
    : [[], []];
  const bia = new Map(biaRows.map((b) => [b.processId, b]));
  const providers: DoraProviderIn[] = supRows.map((x) => ({ supplierId: x.id, companyId: x.companyId, name: x.name, ico: x.ico, dora: x.dora ?? {} }));
  const contracts: DoraContractIn[] = conRows.map((k) => ({
    contractId: k.id,
    supplierId: k.supplierId,
    title: k.title,
    number: k.number,
    validFrom: k.validFrom,
    validTo: k.validTo,
    exitStrategy: k.exitStrategy,
    processIds: links.filter((l) => l.contractId === k.id).map((l) => l.processId),
    dora: k.dora ?? {},
  }));
  const functions: DoraFunctionIn[] = procRows.map((p) => {
    const b = bia.get(p.id);
    return {
      processId: p.id,
      companyId: p.companyId,
      functionNo: p.functionNo,
      name: p.name,
      criticality: p.criticality,
      activity: p.doraActivity,
      bia: b ? { assessedAt: b.assessedAt, rtoHours: b.rtoHours, rpoHours: b.rpoHours, approved: b.status === "approved" } : null,
    };
  });
  return buildDoraRegister({
    entities: all.map((co) => ({ companyId: co.id, name: co.name, ico: co.ico, parentCompanyId: co.parentId, dora: co.dora ?? {} })),
    providers,
    contracts,
    functions,
    reportingCompanyId: reporting,
  });
}

export function doraRoutes(db: Db, deps: { fetchImpl?: FetchLike } = {}) {
  const supplierOf = async (c: Ctx, id: string) => {
    const [r] = await db.select({ id: suppliers.id, companyId: suppliers.companyId, dora: suppliers.dora }).from(suppliers).where(eq(suppliers.id, id));
    assertScope(c, r?.companyId, "Dodavatel nenalezen");
    if (!hasPermIn(c, "suppliers:write", r!.companyId)) throw new HTTPException(403, { message: "Nemáte oprávnění v této společnosti" });
    return r!;
  };
  return new Hono<AppEnv>()
    .use("*", requireModule(db, "suppliers"))
    .get("/", requirePerm("suppliers:read"), async (c) => {
      const { templates, ...r } = await doraRegisterFor(db, c);
      void templates;
      const all = await getCompanies(db);
      const scope = scopeOf(c).ids;
      // dodavatelé, kteří (zatím) nejsou poskytovatelem IKT – významní podle vyhlášky první (kandidáti na zařazení)
      const others = (await db.select({ id: suppliers.id, name: suppliers.name, significant: suppliers.significant, dora: suppliers.dora, status: suppliers.status }).from(suppliers).where(inScope(c, suppliers.companyId)))
        .filter((x) => !x.dora?.ict && x.status === "active")
        .sort((a, b) => Number(b.significant) - Number(a.significant) || a.name.localeCompare(b.name))
        .map(({ id, name, significant }) => ({ id, name, significant }));
      return c.json({ ...r, others, companies: all.filter((x) => scope.includes(x.id)).map((x) => ({ id: x.id, name: x.name, dora: x.dora ?? {} })) });
    })
    /** Nastavení balíčku u vykazujícího subjektu: kurzy a popisy stupnic (ADR-234); ostatní údaje subjektu zůstanou. */
    .put("/settings", requirePerm("suppliers:write"), zValidator("json", DoraPackageSettings), async (c) => {
      const r = await doraRegisterFor(db, c);
      const id = r.reportingCompanyId;
      if (!hasPermIn(c, "suppliers:write", id)) throw new HTTPException(403, { message: "Nemáte oprávnění v této společnosti" });
      const cur = (await getCompanies(db)).find((x) => x.id === id)?.dora ?? {};
      const v = c.req.valid("json");
      const dora = { ...cur, ...v };
      await db.update(companies).set({ dora, updatedAt: new Date() }).where(eq(companies.id, id));
      invalidateCompanies();
      await audit(db, { c, user: currentUser(c), action: "dora.settings_updated", entityType: "company", entityId: id, details: v });
      return c.json({ ok: true });
    })
    /** Kurzy ČNB k datu přepočtené na základní měnu registru; nic se neukládá. */
    .get("/fx/cnb", requirePerm("suppliers:read"), zValidator("query", z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) })), async (c) => {
      const { date } = c.req.valid("query");
      const r = await doraRegisterFor(db, c);
      const res = await (deps.fetchImpl ?? (fetch as FetchLike))(cnbRatesUrl(date), { signal: AbortSignal.timeout(15_000) } as RequestInit).catch(() => null);
      if (!res?.ok) throw new HTTPException(502, { message: "Kurzy ČNB se nepodařilo načíst – zadejte je ručně" });
      try {
        const p = parseCnbRates(await res.text());
        return c.json({ date: p.date, base: r.fx.base, rates: cnbToBase(p.czk, r.fx.base) });
      } catch (e) {
        throw new HTTPException(502, { message: (e as Error).message });
      }
    })
    .get("/package", requirePerm("suppliers:read"), zValidator("query", PackageQuery), async (c) => {
      const { pkg, issues, refDate, level, baseCurrency } = await doraPackageFor(db, c, c.req.valid("query"));
      return c.json({ name: `${pkg.name}.zip`, refDate, level, baseCurrency, issues });
    })
    .get("/package.zip", requirePerm("suppliers:read"), zValidator("query", PackageQuery), async (c) => {
      const { r, pkg, issues, refDate, level } = await doraPackageFor(db, c, c.req.valid("query"));
      if (issues.some((i) => i.severity === "error")) return c.json({ error: "Registr neprošel kontrolou před exportem", issues }, 422);
      const files: Zippable = {};
      for (const [path, body] of Object.entries(pkg.files)) files[path] = strToU8(body);
      await audit(db, { c, user: currentUser(c), action: "dora.exported", entityType: "supplier", details: { name: pkg.name, refDate, level, contracts: r.summary.contracts, warnings: issues.length } });
      return new Response(zipSync(files), { headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${pkg.name}.zip"` } });
    })
    .put("/entities/:companyId", requirePerm("suppliers:write"), zValidator("json", DoraEntity), async (c) => {
      const companyId = c.req.param("companyId");
      assertScope(c, companyId, "Společnost nenalezena");
      if (!hasPermIn(c, "suppliers:write", companyId)) throw new HTTPException(403, { message: "Nemáte oprávnění v této společnosti" });
      const dora = c.req.valid("json");
      await db.update(companies).set({ dora, updatedAt: new Date() }).where(eq(companies.id, companyId));
      invalidateCompanies();
      await audit(db, { c, user: currentUser(c), action: "dora.entity_updated", entityType: "company", entityId: companyId, details: dora });
      return c.json({ ok: true });
    })
    .put("/providers/:supplierId", requirePerm("suppliers:write"), zValidator("json", DoraProvider), async (c) => {
      const s = await supplierOf(c, c.req.param("supplierId"));
      const dora = c.req.valid("json");
      await db.update(suppliers).set({ dora, updatedAt: new Date() }).where(eq(suppliers.id, s.id));
      await audit(db, { c, user: currentUser(c), action: "dora.provider_updated", entityType: "supplier", entityId: s.id, details: dora });
      return c.json({ ok: true });
    })
    .get("/contracts/:contractId", requirePerm("suppliers:read"), async (c) => {
      const [k] = await db.select().from(supplierContracts).where(eq(supplierContracts.id, c.req.param("contractId")));
      if (!k) throw new HTTPException(404, { message: "Smlouva nenalezena" });
      const [s] = await db.select({ companyId: suppliers.companyId }).from(suppliers).where(eq(suppliers.id, k.supplierId));
      assertScope(c, s?.companyId, "Smlouva nenalezena");
      const links = await db.select().from(supplierContractProcesses).where(eq(supplierContractProcesses.contractId, k.id));
      return c.json({ ...k.dora, processIds: links.map((l) => l.processId) });
    })
    .put("/contracts/:contractId", requirePerm("suppliers:write"), zValidator("json", DoraContractInput), async (c) => {
      const contractId = c.req.param("contractId");
      const [k] = await db.select({ id: supplierContracts.id, supplierId: supplierContracts.supplierId }).from(supplierContracts).where(eq(supplierContracts.id, contractId));
      if (!k) throw new HTTPException(404, { message: "Smlouva nenalezena" });
      const s = await supplierOf(c, k.supplierId);
      const { processIds, ...dora } = c.req.valid("json");
      const ids = [...new Set(processIds)];
      if (ids.length) {
        const ok = await db.select({ id: processes.id, companyId: processes.companyId }).from(processes).where(inArray(processes.id, ids));
        if (ok.length !== ids.length) throw new HTTPException(400, { message: "Neplatný proces" });
        for (const p of ok) assertScope(c, p.companyId, "Neplatný proces");
      }
      if (dora.overarchingContractId) {
        if (dora.overarchingContractId === contractId) throw new HTTPException(400, { message: "Smlouva nemůže zastřešovat sama sebe" });
        const [o] = await db.select({ id: supplierContracts.id }).from(supplierContracts).where(and(eq(supplierContracts.id, dora.overarchingContractId), inArray(supplierContracts.supplierId, [s.id])));
        if (!o) throw new HTTPException(400, { message: "Zastřešující smlouva musí patřit stejnému dodavateli" });
      }
      await db.update(supplierContracts).set({ dora, updatedAt: new Date() }).where(eq(supplierContracts.id, contractId));
      await db.delete(supplierContractProcesses).where(eq(supplierContractProcesses.contractId, contractId));
      if (ids.length) await db.insert(supplierContractProcesses).values(ids.map((processId) => ({ contractId, processId })));
      await audit(db, { c, user: currentUser(c), action: "dora.contract_updated", entityType: "supplier", entityId: s.id, details: { contractId, ...dora, processIds: ids } });
      return c.json({ ok: true });
    })
    .put("/functions/:processId", requirePerm("processes:write"), zValidator("json", DoraFunctionInput), async (c) => {
      const id = c.req.param("processId");
      const [p] = await db.select({ companyId: processes.companyId }).from(processes).where(eq(processes.id, id));
      assertScope(c, p?.companyId, "Proces nenalezen");
      const activity = c.req.valid("json").activity || null;
      await db.update(processes).set({ doraActivity: activity, updatedAt: new Date() }).where(eq(processes.id, id));
      await audit(db, { c, user: currentUser(c), action: "dora.function_updated", entityType: "process", entityId: id, details: { activity } });
      return c.json({ ok: true });
    });
}
