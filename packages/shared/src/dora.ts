import { z } from "zod";
import { DORA_B9901_TEXTS, DORA_CODES, DORA_COUNTRY_NA, DORA_ENTITY_TYPE_CODES, DORA_HIERARCHY_CODES, DORA_LICENSED_ACTIVITIES, DORA_XBRL_CODES, doraCodeType, doraCodeTypeMember, doraCountry, doraCurrency, doraXbrlColumns, doraYesNo } from "./doraXbrl";

/* ============================================================
 * DORA – registr informací o smluvních ujednáních s poskytovateli služeb IKT (čl. 28 odst. 3 nařízení (EU) 2022/2554,
 * prováděcí nařízení Komise (EU) 2024/2956, šablony B_01–B_07). ADR-069.
 * Registr se skládá z evidence dodavatelů, smluv, procesů (= funkce) a BIA; nic se nepersistuje kromě doplňkových údajů.
 * Šablony se sestavují rovnou v kódech taxonomie EBA 4.0 (sloupce c0010 …, číselníky eba_…); balíček xBRL-CSV
 * pro podání a kontrolu před exportem dělá `doraXbrl.ts` (ADR-232).
 * ============================================================ */

export const DORA_ENTITY_TYPES = [
  "credit institutions",
  "payment institutions, including payment institutions exempted pursuant to Directive (EU) 2015/2366",
  "account information service providers",
  "electronic money institutions, including electronic money institutions exempted pursuant to Directive 2009/110/EC",
  "investment firms",
  "crypto-asset service providers authorised under Regulation (EU) 2023/1114",
  "issuers of asset-referenced tokens authorised under Regulation (EU) 2023/1114",
  "central securities depositories",
  "central counterparties",
  "trading venues",
  "trade repositories",
  "managers of alternative investment funds",
  "management companies",
  "data reporting service providers",
  "insurance and reinsurance undertakings",
  "insurance intermediaries, reinsurance intermediaries and ancillary insurance intermediaries",
  "institutions for occupational retirement provision",
  "credit rating agencies",
  "administrators of critical benchmarks",
  "crowdfunding service providers",
  "securitisation repositories",
  "other financial entity",
  "non-financial entity: ICT intra-group service provider",
  "non-financial entity: other than ICT intra-group service provider",
] as const;

/** Typ subjektu česky (pořadí = číslo možnosti v B_01.01.0040). */
export const DORA_ENTITY_TYPE_CS = [
  "Úvěrové instituce",
  "Platební instituce (včetně vyňatých podle PSD2)",
  "Poskytovatelé služeb informování o platebním účtu",
  "Instituce elektronických peněz (včetně vyňatých)",
  "Investiční podniky",
  "Poskytovatelé služeb kryptoaktiv (MiCA)",
  "Emitenti tokenů vázaných na aktiva (MiCA)",
  "Centrální depozitáři cenných papírů",
  "Ústřední protistrany",
  "Obchodní systémy",
  "Registry obchodních údajů",
  "Správci alternativních investičních fondů",
  "Správcovské společnosti",
  "Poskytovatelé služeb hlášení údajů",
  "Pojišťovny a zajišťovny",
  "Zprostředkovatelé pojištění a zajištění",
  "Instituce zaměstnaneckého penzijního pojištění",
  "Ratingové agentury",
  "Administrátoři kritických referenčních hodnot",
  "Poskytovatelé služeb skupinového financování",
  "Registry sekuritizací",
  "Jiný finanční subjekt",
  "Nefinanční subjekt – poskytovatel IKT v rámci skupiny",
  "Nefinanční subjekt – jiný",
] as const;
/** Typy nefinančních subjektů skupiny (jen B_01.02, ne vykazující subjekt). */
export const DORA_NON_FINANCIAL_TYPES = [23, 24] as const;

export const DORA_HIERARCHY_CS = [
  "Nejvyšší mateřský podnik konsolidace",
  "Mateřský podnik subkonsolidovaného celku",
  "Dceřiný podnik (není mateřským podnikem subkonsolidace)",
  "Není součástí skupiny",
  "Poskytovatel, kterému finanční subjekt svěřil všechny provozní činnosti",
] as const;

/** Druhy služeb IKT (příloha III). */
export const DORA_SERVICE_TYPES = ["S01", "S02", "S03", "S04", "S05", "S06", "S07", "S08", "S09", "S10", "S11", "S12", "S13", "S14", "S15", "S16", "S17", "S18", "S19"] as const;
export type DoraServiceType = (typeof DORA_SERVICE_TYPES)[number];
export const DORA_SERVICE_LABELS: Record<DoraServiceType, string> = {
  S01: "Řízení projektů IKT",
  S02: "Vývoj IKT",
  S03: "Helpdesk a podpora první úrovně",
  S04: "Služby řízení bezpečnosti IKT",
  S05: "Poskytování dat",
  S06: "Analýza dat",
  S07: "IKT, zařízení a hosting (mimo cloud)",
  S08: "Výpočetní kapacita",
  S09: "Ukládání dat mimo cloud",
  S10: "Telekomunikační operátor",
  S11: "Síťová infrastruktura",
  S12: "Hardware a fyzická zařízení",
  S13: "Licence softwaru (mimo SaaS)",
  S14: "Řízení provozu IKT (včetně údržby)",
  S15: "Poradenství v oblasti IKT",
  S16: "Řízení rizik IKT",
  S17: "Cloud: IaaS",
  S18: "Cloud: PaaS",
  S19: "Cloud: SaaS",
};

export const DORA_ARRANGEMENT_TYPES = ["standalone", "overarching", "subsequent"] as const;
export const DORA_TERMINATION = ["expiry", "breach", "impediment", "data_weakness", "authority", "other"] as const;
export const DORA_SENSITIVITY = ["low", "medium", "high"] as const;
export const DORA_RELIANCE = ["not_significant", "low", "material", "full"] as const;
export const DORA_SUBSTITUTABILITY = ["not_substitutable", "highly_complex", "medium", "easy"] as const;
export const DORA_NON_SUBST_REASON = ["no_alternatives", "migration", "both"] as const;
export const DORA_REINTEGRATION = ["easy", "difficult", "highly_complex"] as const;
export const DORA_IMPACT = ["low", "medium", "high", "not_assessed"] as const;
export const DORA_ALTERNATIVES = ["yes", "no", "not_assessed"] as const;

export const DORA_LABELS = {
  arrangement: { standalone: "Samostatné ujednání", overarching: "Rámcové (zastřešující) ujednání", subsequent: "Navazující / přidružené ujednání" },
  termination: {
    expiry: "Uplynutí doby / neobnovení",
    breach: "Porušení právních předpisů nebo smlouvy",
    impediment: "Překážky ovlivňující podporovanou funkci",
    data_weakness: "Slabiny v nakládání s citlivými daty",
    authority: "Na žádost příslušného orgánu",
    other: "Jiný důvod",
  },
  sensitivity: { low: "Nízká", medium: "Střední", high: "Vysoká" },
  reliance: { not_significant: "Nevýznamná", low: "Nízká závislost", material: "Podstatná závislost", full: "Úplná závislost" },
  substitutability: { not_substitutable: "Nenahraditelný", highly_complex: "Velmi složitě nahraditelný", medium: "Středně složitě nahraditelný", easy: "Snadno nahraditelný" },
  nonSubst: { no_alternatives: "Chybí reálné alternativy", migration: "Obtížná migrace dat a zátěže", both: "Obojí" },
  reintegration: { easy: "Snadná", difficult: "Obtížná", highly_complex: "Velmi složitá" },
  impact: { low: "Nízký", medium: "Střední", high: "Vysoký", not_assessed: "Neposouzeno" },
  alternatives: { yes: "Ano", no: "Ne", not_assessed: "Neposouzeno" },
  personType: { legal: "Právnická osoba", individual: "Fyzická osoba podnikající" },
} as const;

const iso2 = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, "Kód země ISO 3166-1 (2 písmena)");
const optIso2 = z.union([iso2, z.literal("")]).optional().nullable();
const lei = z.string().trim().toUpperCase().max(20).optional().nullable();
const money = z.number().min(0).max(1e13).optional().nullable();
const currency = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("EUR");
const days = z.number().int().min(0).max(3650).optional().nullable();

/** Údaje finančního subjektu (B_01.01 / B_01.02) – na společnosti. */
/** Pobočka finančního subjektu (B_01.03); kód = identifikační kód pobočky (LEI pobočky nebo jiný kód). */
export const DoraBranch = z.object({
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(300),
  country: iso2,
});
export type DoraBranch = z.infer<typeof DoraBranch>;
/** Sloupce B_99.01 (popisy stupnic registru). */
export const DORA_SCALE_COLUMNS = ["c0010", "c0020", "c0030", "c0040", "c0050", "c0060", "c0070", "c0080", "c0090", "c0100", "c0110", "c0120", "c0130", "c0140", "c0150", "c0160", "c0170", "c0180", "c0190"] as const;
const fxRates = z.record(z.string().regex(/^[A-Z]{3}$/), z.number().positive().max(1e9));
/** Nastavení balíčku u vykazujícího subjektu: kurzy pro přepočet do základní měny a vlastní popisy stupnic (ADR-234). */
export const DoraPackageSettings = z.object({
  /** Hodnota 1 jednotky měny v základní měně (měna vykazujícího subjektu). */
  fxRates: fxRates.optional(),
  fxDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  fxSource: z.enum(["manual", "cnb"]).optional().nullable(),
  scaleTexts: z.partialRecord(z.enum(DORA_SCALE_COLUMNS), z.string().trim().max(1000)).optional(),
});
export type DoraPackageSettings = z.infer<typeof DoraPackageSettings>;

export const DoraEntity = z.object({
  lei,
  country: optIso2,
  entityType: z.number().int().min(1).max(24).optional().nullable(),
  hierarchy: z.number().int().min(1).max(5).optional().nullable(),
  parentLei: lei,
  currency,
  totalAssets: money,
  competentAuthority: z.string().trim().max(100).optional().nullable(),
  branches: z
    .array(DoraBranch)
    .max(200)
    .optional()
    .refine((b) => !b || new Set(b.map((x) => x.code)).size === b.length, "Kód pobočky se opakuje"),
  ...DoraPackageSettings.shape,
});
export type DoraEntity = z.infer<typeof DoraEntity>;

/** Doplňkové údaje dodavatele jako poskytovatele IKT (B_05.01). */
export const DoraProvider = z.object({
  ict: z.boolean().default(false),
  lei,
  euid: z.string().trim().max(40).optional().nullable(),
  country: optIso2,
  personType: z.enum(["legal", "individual"]).default("legal"),
  latinName: z.string().trim().max(300).optional().nullable(),
  parentCode: z.string().trim().max(40).optional().nullable(),
  parentCodeType: z.string().trim().max(10).optional().nullable(),
  /** Nejvyšší mateřský podnik se vykazuje i jako poskytovatel (B_05.01) – název a země. */
  parentName: z.string().trim().max(300).optional().nullable(),
  parentCountry: optIso2,
  annualCost: money,
  currency,
});
export type DoraProvider = z.infer<typeof DoraProvider>;

export const DoraChainLink = z.object({
  rank: z.number().int().min(2).max(20),
  name: z.string().trim().min(1).max(300),
  code: z.string().trim().min(1).max(40),
  codeType: z.string().trim().min(1).max(10),
  serviceType: z.enum(DORA_SERVICE_TYPES),
  /** Země sídla subdodavatele (B_05.01.0080). */
  country: optIso2,
  /** Komu subdodavatel službu poskytuje (kód); prázdné = přímý poskytovatel. */
  recipientCode: z.string().trim().max(40).optional().nullable(),
  recipientCodeType: z.string().trim().max(10).optional().nullable(),
});
export type DoraChainLink = z.infer<typeof DoraChainLink>;

/** Doplňkové údaje smlouvy (B_02.01, B_02.02, B_05.02, B_07.01). */
export const DoraContract = z.object({
  arrangementType: z.enum(DORA_ARRANGEMENT_TYPES).default("standalone"),
  /** Služby využívá pobočka subjektu (B_04.01) – kód pobočky z DoraEntity.branches. */
  branchCode: z.string().trim().max(40).optional().nullable(),
  overarchingContractId: z.string().uuid().optional().nullable(),
  annualCost: money,
  currency,
  serviceTypes: z.array(z.enum(DORA_SERVICE_TYPES)).max(19).default([]),
  terminationReason: z.enum(DORA_TERMINATION).optional().nullable(),
  noticeEntityDays: days,
  noticeProviderDays: days,
  governingLaw: optIso2,
  serviceCountry: optIso2,
  storesData: z.boolean().optional().nullable(),
  dataLocation: optIso2,
  processingLocation: optIso2,
  dataSensitivity: z.enum(DORA_SENSITIVITY).optional().nullable(),
  reliance: z.enum(DORA_RELIANCE).optional().nullable(),
  substitutability: z.enum(DORA_SUBSTITUTABILITY).optional().nullable(),
  nonSubstReason: z.enum(DORA_NON_SUBST_REASON).optional().nullable(),
  lastAuditAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  exitPlan: z.boolean().optional().nullable(),
  reintegration: z.enum(DORA_REINTEGRATION).optional().nullable(),
  discontinuationImpact: z.enum(DORA_IMPACT).optional().nullable(),
  alternatives: z.enum(DORA_ALTERNATIVES).optional().nullable(),
  alternativeProvider: z.string().trim().max(300).optional().nullable(),
  chain: z.array(DoraChainLink).max(50).default([]),
});
export type DoraContract = z.infer<typeof DoraContract>;
export const DoraContractInput = DoraContract.extend({ processIds: z.array(z.string().uuid()).max(200).default([]) });
export type DoraContractInput = z.input<typeof DoraContractInput>;

export const DoraFunctionInput = z.object({ activity: z.string().trim().max(300).optional().nullable() });

/** ISO 17442: 20 znaků, kontrolní číslice ISO 7064 MOD 97-10. */
export function validLei(v: string | null | undefined): boolean {
  if (!v || !/^[A-Z0-9]{18}[0-9]{2}$/.test(v)) return false;
  let rem = 0;
  for (const ch of v) {
    const n = /[0-9]/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const d of n) rem = (rem * 10 + Number(d)) % 97;
  }
  return rem === 1;
}

/* ---------------- vstupy a sestavení registru ---------------- */

export interface DoraEntityIn {
  companyId: string;
  name: string;
  ico: string | null;
  parentCompanyId: string | null;
  dora: Partial<DoraEntity>;
}
export interface DoraProviderIn {
  supplierId: string;
  companyId: string;
  name: string;
  ico: string | null;
  dora: Partial<DoraProvider>;
}
export interface DoraContractIn {
  contractId: string;
  supplierId: string;
  title: string;
  number: string | null;
  validFrom: string | null;
  validTo: string | null;
  exitStrategy: string | null;
  processIds: string[];
  dora: Partial<DoraContract>;
}
export interface DoraFunctionIn {
  processId: string;
  companyId: string;
  functionNo: number;
  name: string;
  criticality: "low" | "medium" | "high" | "critical";
  activity: string | null;
  bia: { assessedAt: string | null; rtoHours: number | null; rpoHours: number | null; approved: boolean } | null;
}

export type DoraFindingKind =
  | "entity_lei"
  | "entity_type"
  | "provider_code"
  | "provider_lei"
  | "provider_country"
  | "provider_parent"
  | "fx_rate"
  | "contract_cost"
  | "contract_service"
  | "contract_function"
  | "contract_dates"
  | "contract_critical_fields"
  | "contract_exit_plan"
  | "contract_assessment"
  | "contract_chain"
  | "contract_branch"
  | "function_assessment"
  | "function_activity"
  | "concentration";
export const DORA_FINDING_LABELS: Record<DoraFindingKind, string> = {
  entity_lei: "Subjekt bez platného LEI",
  entity_type: "Subjekt bez typu nebo země",
  provider_code: "Poskytovatel bez identifikačního kódu",
  provider_lei: "Neplatný LEI poskytovatele",
  provider_country: "Poskytovatel bez země sídla",
  provider_parent: "Chybí údaje o nejvyšším mateřském podniku poskytovatele",
  fx_rate: "Chybí kurz pro přepočet do měny registru",
  contract_cost: "Smlouva bez ročních nákladů",
  contract_service: "Smlouva bez druhu služby IKT",
  contract_function: "Smlouva bez podporované funkce",
  contract_dates: "Smlouva bez data zahájení",
  contract_critical_fields: "Chybí údaje pro kritickou funkci",
  contract_exit_plan: "Kritická funkce bez strategie ukončení",
  contract_assessment: "Chybí posouzení služby (B_07.01)",
  contract_chain: "Neúplný subdodavatel v řetězci",
  contract_branch: "Smlouva odkazuje na neexistující pobočku",
  function_assessment: "Funkce bez posouzení (BIA)",
  function_activity: "Funkce bez licencované činnosti z číselníku EBA",
  concentration: "Koncentrace na poskytovatele",
};
export type DoraSeverity = "high" | "medium" | "low";
export interface DoraFinding {
  kind: DoraFindingKind;
  severity: DoraSeverity;
  /** Odkaz na záznam: company / supplier / contract / process. */
  ref: { type: "company" | "supplier" | "contract" | "process"; id: string; supplierId?: string };
  name: string;
  /** Chybějící pole (kódy sloupců šablon). */
  fields: string[];
}

export interface DoraFunctionRow {
  processId: string;
  functionId: string;
  name: string;
  companyId: string;
  critical: "yes" | "no" | "not_assessed";
  assessedAt: string | null;
  rtoHours: number | null;
  rpoHours: number | null;
  impact: (typeof DORA_IMPACT)[number];
  /** Uložená hodnota (kód člena „x276“ nebo starší volný text). */
  activity: string;
  /** Člen domény TA pro B_06.01.0020, null = nelze určit. */
  activityCode: string | null;
}
export interface DoraContractRow {
  contractId: string;
  supplierId: string;
  /** Subjekt, který služby využívá (společnost dodavatele). */
  companyId: string;
  branchCode: string | null;
  reference: string;
  title: string;
  providerName: string;
  providerCode: string | null;
  providerCodeType: string | null;
  serviceTypes: DoraServiceType[];
  functionIds: string[];
  critical: boolean;
  annualCost: number | null;
  currency: string;
  validFrom: string | null;
  validTo: string | null;
  substitutability: string | null;
  /** Počet chybějících údajů (z nálezů). */
  missing: number;
}
export interface DoraConcentration {
  key: string;
  name: string;
  code: string | null;
  contracts: number;
  criticalFunctions: number;
  /** Podíl kritických funkcí registru, které poskytovatel (skupina) podporuje. */
  share: number;
  annualCost: number;
  notSubstitutable: boolean;
}
export interface DoraRegister {
  /** Vykazující společnost (B_01.01). */
  reportingCompanyId: string;
  /** Přepočet částek do základní měny balíčku (ADR-234). */
  fx: { base: string; date: string | null; source: "manual" | "cnb" | null; used: { currency: string; rate: number }[]; missing: string[] };
  entities: { companyId: string; name: string; lei: string | null; valid: boolean }[];
  contracts: DoraContractRow[];
  functions: DoraFunctionRow[];
  providers: { supplierId: string; name: string; code: string | null; codeType: string | null; country: string | null; contracts: number }[];
  concentration: DoraConcentration[];
  findings: DoraFinding[];
  summary: { providers: number; contracts: number; functions: number; criticalFunctions: number; findings: number; complete: number };
  /** Řádky šablon pro export: kód šablony → [hlavička, ...řádky]. */
  templates: Record<string, string[][]>;
}

/** Primární kód poskytovatele: LEI → EUID → IČO (CRN). */
export function providerCode(p: { ico: string | null; dora: Partial<DoraProvider> }): { code: string; type: string } | null {
  if (p.dora.lei) return { code: p.dora.lei, type: "LEI" };
  if (p.dora.euid) return { code: p.dora.euid, type: "EUID" };
  if (p.ico) return { code: p.ico, type: "CRN" };
  return null;
}

/** Licencovaná činnost (B_06.01.0020): kód člena („x276“ / „eba_TA:x276“), anglický název z taxonomie, prázdné = podpůrná funkce. */
export function doraActivityCode(v: string | null | undefined): string | null {
  const s = (v ?? "").trim();
  if (!s || s.toLowerCase() === "support functions") return "eba_TA:x276";
  const code = s.startsWith("eba_TA:") ? s : `eba_TA:${s}`;
  if (code in DORA_LICENSED_ACTIVITIES) return code;
  const hit = Object.entries(DORA_LICENSED_ACTIVITIES).find(([, l]) => l.replace(/^"|"$/g, "").trim().toLowerCase() === s.toLowerCase());
  return hit?.[0] ?? null;
}

const NONE_DATE = "9999-12-31";
export const DORA_TEMPLATE_CODES = DORA_XBRL_CODES;

const num = (v: number | null | undefined) => (v == null ? "" : String(v));
const amount = (v: number | null | undefined) => (v == null ? "" : String(Math.round(v)));
const pick = <K extends string>(m: Record<K, string>, v: K | null | undefined) => (v ? (m[v] ?? "") : "");

export function buildDoraRegister(input: { entities: DoraEntityIn[]; providers: DoraProviderIn[]; contracts: DoraContractIn[]; functions: DoraFunctionIn[]; reportingCompanyId: string; today?: string }): DoraRegister {
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  const findings: DoraFinding[] = [];
  const add = (f: DoraFinding) => findings.push(f);
  const ent = new Map(input.entities.map((e) => [e.companyId, e]));
  const providers = input.providers.filter((p) => p.dora.ict);
  const provById = new Map(providers.map((p) => [p.supplierId, p]));
  const contracts = input.contracts.filter((c) => provById.has(c.supplierId));

  // funkce
  const usedFn = new Set(contracts.flatMap((c) => c.processIds));
  const functions: DoraFunctionRow[] = input.functions
    .filter((f) => usedFn.has(f.processId))
    .map((f) => {
      const assessed = !!f.bia?.assessedAt;
      const critical: DoraFunctionRow["critical"] = !assessed ? "not_assessed" : f.criticality === "critical" || f.criticality === "high" ? "yes" : "no";
      const impact: DoraFunctionRow["impact"] = !assessed ? "not_assessed" : f.criticality === "critical" || f.criticality === "high" ? "high" : f.criticality === "medium" ? "medium" : "low";
      if (!assessed || f.bia?.rtoHours == null || f.bia?.rpoHours == null)
        add({ kind: "function_assessment", severity: "medium", ref: { type: "process", id: f.processId }, name: f.name, fields: ["B_06.01.0050", "B_06.01.0080", "B_06.01.0090"].filter((x, i) => (i === 0 ? !assessed : i === 1 ? f.bia?.rtoHours == null : f.bia?.rpoHours == null)) });
      const activityCode = doraActivityCode(f.activity);
      if (!activityCode) add({ kind: "function_activity", severity: "high", ref: { type: "process", id: f.processId }, name: f.name, fields: ["B_06.01.0020"] });
      return {
        processId: f.processId,
        functionId: `F${f.functionNo}`,
        name: f.name,
        companyId: f.companyId,
        critical,
        assessedAt: f.bia?.assessedAt ?? null,
        rtoHours: f.bia?.rtoHours != null ? Math.ceil(f.bia.rtoHours) : null,
        rpoHours: f.bia?.rpoHours != null ? Math.ceil(f.bia.rpoHours) : null,
        impact,
        activity: f.activity?.trim() ?? "",
        activityCode,
      };
    });
  const fnRow = new Map(functions.map((f) => [f.processId, f]));

  // subjekty: vykazující + společnosti poskytovatelů v registru
  const entityIds = [...new Set([input.reportingCompanyId, ...providers.filter((p) => contracts.some((c) => c.supplierId === p.supplierId)).map((p) => p.companyId)])];
  const entities = entityIds
    .map((id) => ent.get(id))
    .filter((e): e is DoraEntityIn => !!e)
    .map((e) => {
      const valid = validLei(e.dora.lei);
      if (!valid) add({ kind: "entity_lei", severity: "high", ref: { type: "company", id: e.companyId }, name: e.name, fields: ["B_01.02.0010"] });
      const rep = e.companyId === input.reportingCompanyId;
      const miss = [
        !e.dora.entityType && "B_01.02.0040",
        !e.dora.country && "B_01.02.0030",
        !e.dora.hierarchy && "B_01.02.0050",
        rep && !e.dora.competentAuthority?.trim() && "B_01.01.0050",
        rep && !!e.dora.entityType && (DORA_NON_FINANCIAL_TYPES as readonly number[]).includes(e.dora.entityType) && "B_01.01.0040",
        !(e.dora.entityType && (DORA_NON_FINANCIAL_TYPES as readonly number[]).includes(e.dora.entityType)) && e.dora.totalAssets == null && "B_01.02.0110",
      ].filter(Boolean) as string[];
      if (miss.length) add({ kind: "entity_type", severity: "medium", ref: { type: "company", id: e.companyId }, name: e.name, fields: miss });
      return { companyId: e.companyId, name: e.name, lei: e.dora.lei ?? null, valid };
    });
  const leiOf = (companyId: string) => ent.get(companyId)?.dora.lei ?? "";

  // poskytovatelé
  const provRows = providers
    .filter((p) => contracts.some((c) => c.supplierId === p.supplierId))
    .map((p) => {
      const pc = providerCode(p);
      if (!pc) add({ kind: "provider_code", severity: "high", ref: { type: "supplier", id: p.supplierId }, name: p.name, fields: ["B_05.01.0010"] });
      if (p.dora.lei && !validLei(p.dora.lei)) add({ kind: "provider_lei", severity: "high", ref: { type: "supplier", id: p.supplierId }, name: p.name, fields: ["B_05.01.0010"] });
      if (!p.dora.country) add({ kind: "provider_country", severity: "medium", ref: { type: "supplier", id: p.supplierId }, name: p.name, fields: ["B_05.01.0080"] });
      if (p.dora.parentCode) {
        const pm = [!doraCodeType(p.dora.parentCodeType) && "B_05.01.0120", !p.dora.parentName?.trim() && "B_05.01.0050", !p.dora.parentCountry && "B_05.01.0080"].filter(Boolean) as string[];
        if (pm.length) add({ kind: "provider_parent", severity: "high", ref: { type: "supplier", id: p.supplierId }, name: p.name, fields: pm });
      }
      return { supplierId: p.supplierId, name: p.name, code: pc?.code ?? null, codeType: pc?.type ?? null, country: p.dora.country ?? null, contracts: contracts.filter((c) => c.supplierId === p.supplierId).length };
    });
  const provRow = new Map(provRows.map((p) => [p.supplierId, p]));

  // smlouvy
  const refOf = (c: DoraContractIn) => (c.number?.trim() || c.contractId.slice(0, 8)).slice(0, 100);
  const contractRefById = new Map(contracts.map((c) => [c.contractId, refOf(c)]));
  const contractRows: DoraContractRow[] = contracts.map((c) => {
    const d = c.dora;
    const p = provById.get(c.supplierId)!;
    const pr = provRow.get(c.supplierId)!;
    const fns = c.processIds.map((id) => fnRow.get(id)).filter((x): x is DoraFunctionRow => !!x);
    const critical = fns.some((f) => f.critical === "yes");
    const before = findings.length;
    const ref = { type: "contract" as const, id: c.contractId, supplierId: c.supplierId };
    const name = `${p.name} – ${c.title}`;
    if (d.annualCost == null) add({ kind: "contract_cost", severity: "medium", ref, name, fields: ["B_02.01.0050"] });
    if (!d.serviceTypes?.length) add({ kind: "contract_service", severity: "high", ref, name, fields: ["B_02.02.0060"] });
    if (!fns.length) add({ kind: "contract_function", severity: "high", ref, name, fields: ["B_02.02.0050"] });
    if (!c.validFrom) add({ kind: "contract_dates", severity: "medium", ref, name, fields: ["B_02.02.0070"] });
    if (critical) {
      const miss = [
        d.noticeEntityDays == null && "B_02.02.0100",
        d.noticeProviderDays == null && "B_02.02.0110",
        !d.governingLaw && "B_02.02.0120",
        !d.serviceCountry && "B_02.02.0130",
        d.storesData == null && "B_02.02.0140",
        d.storesData && !d.dataLocation && "B_02.02.0150",
        d.storesData && !d.dataSensitivity && "B_02.02.0170",
        !d.reliance && "B_02.02.0180",
      ].filter(Boolean) as string[];
      if (miss.length) add({ kind: "contract_critical_fields", severity: "high", ref, name, fields: miss });
      if (!(d.exitPlan ?? !!c.exitStrategy?.trim())) add({ kind: "contract_exit_plan", severity: "high", ref, name, fields: ["B_07.01.0080"] });
      const am = [!d.substitutability && "B_07.01.0050", d.substitutability && ["not_substitutable", "highly_complex"].includes(d.substitutability) && !d.nonSubstReason && "B_07.01.0060", !d.reintegration && "B_07.01.0090", !d.discontinuationImpact && "B_07.01.0100", !d.alternatives && "B_07.01.0110"].filter(Boolean) as string[];
      if (am.length) add({ kind: "contract_assessment", severity: "medium", ref, name, fields: am });
    }
    const branches = ent.get(p.companyId)?.dora.branches ?? [];
    if (d.branchCode && !branches.some((b) => b.code === d.branchCode)) add({ kind: "contract_branch", severity: "high", ref, name, fields: ["B_04.01.0040"] });
    const chainMiss = [...new Set((d.chain ?? []).flatMap((l) => [!doraCodeType(l.codeType) && "B_05.02.0040", !l.country && "B_05.01.0080", l.recipientCode && !doraCodeType(l.recipientCodeType) && "B_05.02.0070"].filter(Boolean) as string[]))];
    if (chainMiss.length) add({ kind: "contract_chain", severity: "high", ref, name, fields: chainMiss });
    const missing = findings.slice(before).reduce((n, f) => n + Math.max(1, f.fields.length), 0);
    return {
      contractId: c.contractId,
      supplierId: c.supplierId,
      companyId: p.companyId,
      branchCode: d.branchCode || null,
      reference: refOf(c),
      title: c.title,
      providerName: p.name,
      providerCode: pr.code,
      providerCodeType: pr.codeType,
      serviceTypes: d.serviceTypes ?? [],
      functionIds: fns.map((f) => f.functionId),
      critical,
      annualCost: d.annualCost ?? null,
      currency: d.currency ?? "EUR",
      validFrom: c.validFrom,
      validTo: c.validTo,
      substitutability: d.substitutability ?? null,
      missing,
    };
  });

  // koncentrace: podle nejvyššího mateřského podniku (je-li uveden), jinak podle poskytovatele
  const critTotal = functions.filter((f) => f.critical === "yes").length;
  const groups = new Map<string, { name: string; code: string | null; contracts: Set<string>; fns: Set<string>; cost: number; notSubst: boolean }>();
  for (const c of contractRows) {
    const p = provById.get(c.supplierId)!;
    const key = p.dora.parentCode ? `parent:${p.dora.parentCode}` : `supplier:${p.supplierId}`;
    const g = groups.get(key) ?? { name: p.dora.parentCode ? `${p.name} (${p.dora.parentCode})` : p.name, code: p.dora.parentCode ?? c.providerCode, contracts: new Set(), fns: new Set(), cost: 0, notSubst: false };
    g.contracts.add(c.contractId);
    const src = contracts.find((x) => x.contractId === c.contractId)!;
    for (const id of src.processIds) if (fnRow.get(id)?.critical === "yes") g.fns.add(id);
    g.cost += c.annualCost ?? 0;
    if (c.critical && (c.substitutability === "not_substitutable" || c.substitutability === "highly_complex")) g.notSubst = true;
    groups.set(key, g);
  }
  const concentration: DoraConcentration[] = [...groups.entries()]
    .map(([key, g]) => ({ key, name: g.name, code: g.code, contracts: g.contracts.size, criticalFunctions: g.fns.size, share: critTotal ? g.fns.size / critTotal : 0, annualCost: g.cost, notSubstitutable: g.notSubst }))
    .sort((a, b) => b.criticalFunctions - a.criticalFunctions || b.annualCost - a.annualCost);
  for (const g of concentration)
    if (g.criticalFunctions >= 2 && (g.share >= 0.5 || g.notSubstitutable))
      add({ kind: "concentration", severity: g.notSubstitutable ? "high" : "medium", ref: g.key.startsWith("supplier:") ? { type: "supplier", id: g.key.slice(9) } : { type: "supplier", id: contractRows.find((c) => provById.get(c.supplierId)?.dora.parentCode === g.code)!.supplierId }, name: g.name, fields: [] });

  // šablony – rovnou v kódech taxonomie EBA 4.0 (ADR-232)
  const T: Record<string, string[][]> = Object.fromEntries(DORA_XBRL_CODES.map((k) => [k, [doraXbrlColumns(k)]]));
  const push = (code: string, v: Record<string, string>) => T[code]!.push(T[code]![0]!.map((c) => v[c] ?? ""));
  const typeOf = (n: number | null | undefined) => (n ? (DORA_ENTITY_TYPE_CODES[n - 1] ?? "") : "");
  const rep = ent.get(input.reportingCompanyId);
  // přepočet částek do základní měny (měna vykazujícího subjektu) podle kurzů v nastavení balíčku (ADR-234)
  const base = (rep?.dora.currency ?? "EUR").toUpperCase();
  const rates = rep?.dora.fxRates ?? {};
  const fxUsed = new Map<string, number>();
  const fxMissing = new Set<string>();
  const conv = (v: number | null | undefined, cur: string | null | undefined): { amount: string; currency: string } => {
    if (v == null) return { amount: "", currency: "" };
    const c = (cur || "EUR").toUpperCase();
    if (c === base) return { amount: amount(v), currency: doraCurrency(base) };
    const r = rates[c];
    if (!r) {
      fxMissing.add(c);
      return { amount: amount(v), currency: doraCurrency(c) };
    }
    fxUsed.set(c, r);
    return { amount: amount(v * r), currency: doraCurrency(base) };
  };
  if (rep) push("b_01.01", { c0010: rep.dora.lei ?? "", c0020: rep.name, c0030: doraCountry(rep.dora.country), c0040: typeOf(rep.dora.entityType), c0050: rep.dora.competentAuthority ?? "", c0060: today });
  for (const e of entityIds.map((id) => ent.get(id)).filter((x): x is DoraEntityIn => !!x)) {
    const parent = e.parentCompanyId ? ent.get(e.parentCompanyId) : null;
    push("b_01.02", {
      c0010: e.dora.lei ?? "",
      c0020: e.name,
      c0030: doraCountry(e.dora.country),
      c0040: typeOf(e.dora.entityType),
      c0050: e.dora.hierarchy ? (DORA_HIERARCHY_CODES[e.dora.hierarchy - 1] ?? "") : "",
      c0060: e.dora.parentLei || parent?.dora.lei || e.dora.lei || "",
      c0070: today,
      c0080: today,
      c0090: NONE_DATE,
      c0100: conv(e.dora.totalAssets, e.dora.currency).currency,
      c0110: conv(e.dora.totalAssets, e.dora.currency).amount,
    });
    for (const b of e.dora.branches ?? []) push("b_01.03", { c0010: b.code, c0020: e.dora.lei ?? "", c0030: b.name, c0040: doraCountry(b.country) });
  }
  for (const c of contracts) {
    const d = c.dora;
    const ref = contractRefById.get(c.contractId)!;
    const p = provById.get(c.supplierId)!;
    const pc = provRow.get(c.supplierId)!;
    const pcType = doraCodeTypeMember(pc.codeType);
    const entLei = leiOf(p.companyId);
    const cost = conv(d.annualCost, d.currency);
    push("b_02.01", { c0010: ref, c0020: pick(DORA_CODES.arrangement, d.arrangementType ?? "standalone"), c0030: d.overarchingContractId ? (contractRefById.get(d.overarchingContractId) ?? "") : "", c0040: cost.currency || doraCurrency(base), c0050: cost.amount });
    const fns = c.processIds.map((id) => fnRow.get(id)).filter((x): x is DoraFunctionRow => !!x);
    const services = d.serviceTypes?.length ? d.serviceTypes : [null];
    for (const f of fns.length ? fns : [null])
      for (const s of services)
        push("b_02.02", {
          c0010: ref,
          c0020: entLei,
          c0030: pc.code ?? "",
          c0040: pcType,
          c0050: f?.functionId ?? "",
          c0060: s ? `eba_TA:${s}` : "",
          c0070: c.validFrom ?? "",
          c0080: c.validTo ?? NONE_DATE,
          c0090: c.validTo && c.validTo < today ? pick(DORA_CODES.termination, d.terminationReason) : "",
          c0100: num(d.noticeEntityDays),
          c0110: num(d.noticeProviderDays),
          c0120: doraCountry(d.governingLaw),
          c0130: doraCountry(d.serviceCountry) || DORA_COUNTRY_NA,
          c0140: doraYesNo(d.storesData),
          c0150: (d.storesData && doraCountry(d.dataLocation)) || DORA_COUNTRY_NA,
          c0160: doraCountry(d.processingLocation) || DORA_COUNTRY_NA,
          c0170: d.storesData ? pick(DORA_CODES.sensitivity, d.dataSensitivity) : "",
          c0180: pick(DORA_CODES.reliance, d.reliance),
        });
    push("b_03.01", { c0010: ref, c0020: entLei, c0030: "true" });
    push("b_03.02", { c0010: ref, c0020: pc.code ?? "", c0030: pcType });
    push("b_04.01", d.branchCode ? { c0010: ref, c0020: entLei, c0030: DORA_CODES.branch.yes, c0040: d.branchCode } : { c0010: ref, c0020: entLei, c0030: DORA_CODES.branch.no, c0040: "" });
    for (const s of services) push("b_05.02", { c0010: ref, c0020: s ? `eba_TA:${s}` : "", c0030: pc.code ?? "", c0040: pcType, c0050: "1" });
    for (const l of d.chain ?? [])
      push("b_05.02", { c0010: ref, c0020: `eba_TA:${l.serviceType}`, c0030: l.code, c0040: doraCodeTypeMember(l.codeType), c0050: String(l.rank), c0060: l.recipientCode || pc.code || "", c0070: l.recipientCode ? doraCodeTypeMember(l.recipientCodeType) : pcType });
    if (fns.some((f) => f.critical === "yes"))
      for (const s of services)
        push("b_07.01", {
          c0010: ref,
          c0020: pc.code ?? "",
          c0030: pcType,
          c0040: s ? `eba_TA:${s}` : "",
          c0050: pick(DORA_CODES.substitutability, d.substitutability),
          c0060: d.substitutability === "not_substitutable" || d.substitutability === "highly_complex" ? pick(DORA_CODES.nonSubst, d.nonSubstReason) : "",
          c0070: d.lastAuditAt ?? NONE_DATE,
          c0080: doraYesNo(d.exitPlan ?? !!c.exitStrategy?.trim()),
          c0090: pick(DORA_CODES.reintegration, d.reintegration),
          c0100: pick(DORA_CODES.impact, d.discontinuationImpact),
          c0110: pick(DORA_CODES.assessed, d.alternatives),
          c0120: d.alternativeProvider ?? "",
        });
  }
  const b0501 = new Set<string>();
  const provider = (v: Record<string, string>) => {
    if (!v.c0010 || b0501.has(v.c0010)) return;
    b0501.add(v.c0010);
    push("b_05.01", v);
  };
  for (const p of providers.filter((x) => provRow.has(x.supplierId))) {
    const pc = provRow.get(p.supplierId)!;
    const pcType = doraCodeTypeMember(pc.codeType);
    const extra = p.dora.lei && p.ico ? p.ico : "";
    const parentType = p.dora.parentCode ? doraCodeTypeMember(p.dora.parentCodeType) : pcType;
    provider({
      c0010: pc.code ?? "",
      c0020: pcType,
      c0030: extra,
      c0040: extra ? doraCodeTypeMember("CRN") : "",
      c0050: p.name,
      c0060: p.dora.latinName || p.name,
      c0070: pick(DORA_CODES.personType, p.dora.personType ?? "legal"),
      c0080: doraCountry(p.dora.country),
      c0090: conv(p.dora.annualCost, p.dora.currency).currency,
      c0100: conv(p.dora.annualCost, p.dora.currency).amount,
      c0110: p.dora.parentCode || pc.code || "",
      c0120: parentType,
    });
  }
  // nejvyšší mateřské podniky a subdodavatelé jsou také poskytovatelé (B_05.01 písm. c) a d))
  for (const p of providers.filter((x) => provRow.has(x.supplierId) && x.dora.parentCode)) {
    const t = doraCodeTypeMember(p.dora.parentCodeType);
    provider({ c0010: p.dora.parentCode!, c0020: t, c0050: p.dora.parentName ?? "", c0060: p.dora.parentName ?? "", c0070: DORA_CODES.personType.legal, c0080: doraCountry(p.dora.parentCountry), c0110: p.dora.parentCode!, c0120: t });
  }
  for (const c of contracts)
    for (const l of c.dora.chain ?? []) {
      const t = doraCodeTypeMember(l.codeType);
      provider({ c0010: l.code, c0020: t, c0050: l.name, c0060: l.name, c0070: DORA_CODES.personType.legal, c0080: doraCountry(l.country), c0110: l.code, c0120: t });
    }
  for (const f of functions)
    push("b_06.01", {
      c0010: f.functionId,
      c0020: f.activityCode ?? "",
      c0030: f.name,
      c0040: leiOf(f.companyId),
      c0050: DORA_CODES.assessed[f.critical],
      c0070: f.assessedAt ?? NONE_DATE,
      c0080: num(f.rtoHours ?? 0),
      c0090: num(f.rpoHours ?? 0),
      c0100: DORA_CODES.impact[f.impact],
    });
  push("b_99.01", { ...DORA_B9901_TEXTS, ...Object.fromEntries(Object.entries(rep?.dora.scaleTexts ?? {}).filter(([, v]) => v?.trim())) });
  if (fxMissing.size) add({ kind: "fx_rate", severity: "high", ref: { type: "company", id: input.reportingCompanyId }, name: [...fxMissing].sort().join(", "), fields: ["B_02.01.0050"] });

  const flagged = new Set(findings.filter((f) => f.ref.type === "contract").map((f) => f.ref.id));
  return {
    reportingCompanyId: input.reportingCompanyId,
    fx: { base, date: rep?.dora.fxDate ?? null, source: rep?.dora.fxSource ?? null, used: [...fxUsed.entries()].map(([currency, rate]) => ({ currency, rate })).sort((a, b) => a.currency.localeCompare(b.currency)), missing: [...fxMissing].sort() },
    entities,
    contracts: contractRows,
    functions,
    providers: provRows,
    concentration,
    findings,
    summary: {
      providers: provRows.length,
      contracts: contractRows.length,
      functions: functions.length,
      criticalFunctions: critTotal,
      findings: findings.length,
      complete: contractRows.filter((c) => !flagged.has(c.contractId)).length,
    },
    templates: T,
  };
}

export type DoraRegisterDto = Omit<DoraRegister, "templates"> & { companies: { id: string; name: string; dora: Partial<DoraEntity> }[]; others: { id: string; name: string; significant: boolean }[] };
