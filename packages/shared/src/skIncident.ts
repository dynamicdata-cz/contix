import { z } from "zod";

/* ============================================================
 * Slovensko – závažný kybernetický bezpečnostný incident (§ 24 ods. 2 zákona č. 69/2018 Z. z.)
 * a identifikačné kritériá závažného narušenia fungovania (príloha č. 1 vyhlášky NBÚ č. 226/2025 Z. z.). v1.215, ADR-291.
 * Klasifikácia sa počíta pri čítaní z uložených kritérií, nepersistuje sa. Prahy výpadku a obmedzenia závisia od toho,
 * či ide o prevádzkovateľa kritickej základnej služby (PKZS, § 18) alebo prevádzkovateľa základnej služby (PZS, § 17).
 * „Spôsobil alebo môže spôsobiť“ – kritériá sa vyplňujú aj odhadom možného dopadu.
 * ============================================================ */

const minutes = z.number().min(0).max(1e7).nullable().optional();

export const SkCriteria = z.object({
  /** Príl. 1 bod 1 – úplný výpadok alebo nedostupnosť činnosti (minúty); prázdne = z výpadku incidentu (h × 60). */
  outageMinutes: minutes,
  /** Príl. 1 bod 2 – narušenie alebo obmedzenie činnosti (minúty). */
  degradedMinutes: minutes,
  /** Príl. 1 bod 3 – ohrozenie dostupnosti, pravosti, integrity alebo dôvernosti údajov chránených podľa osobitného predpisu. */
  protectedData: z.boolean().default(false),
  /** Príl. 1 bod 4 – počet osôb postihnutých ohrozením údajov alebo služieb; prázdne = zasiahnutí používatelia incidentu. */
  persons: z.number().int().min(0).max(1e10).nullable().optional(),
  /** Príl. 1 bod 5 – hospodárska strata vyššia ako 0,1 % HDP. */
  gdpLoss: z.boolean().default(false),
  /** Príl. 1 bod 6 – hospodárska strata alebo hmotná škoda najmenej jednému užívateľovi viac ako 250 000 eur. */
  userLossEur: z.boolean().default(false),
  /** Príl. 1 bod 7 – záchranné práce / pomoc v tiesni, viac ako 100 zranených alebo úmrtie. */
  casualties: z.boolean().default(false),
  /** Príl. 1 bod 8.1 – zjavne neoprávnený prístup alebo znefunkčnenie siete / IS s možnými následkami bodov 1–7. */
  unauthorizedAccess: z.boolean().default(false),
  /** Príl. 1 bod 8.2 – môže významne narušiť alebo narúša fungovanie iného PKZS. */
  otherOperator: z.boolean().default(false),
  /** Príl. 1 bod 8.3 – významný incident podľa vykonávacieho nariadenia (EÚ) 2024/2690 alebo incident podľa zákona č. 367/2024 Z. z. */
  specialRegulation: z.boolean().default(false),
  /** § 24 ods. 2 – rozsiahly kybernetický bezpečnostný incident. */
  largeScale: z.boolean().default(false),
  /** § 24 ods. 2 písm. a) – škoda, iná ujma na majetku alebo ušlý zisk vo veľkom rozsahu. */
  largeDamage: z.boolean().default(false),
  /** § 24 ods. 2 písm. b) – zasiahnutie iných osôb škodou, inou ujmou alebo ušlým ziskom v značnom rozsahu. */
  othersDamage: z.boolean().default(false),
});
export type SkCriteria = z.infer<typeof SkCriteria>;

export const SK_CRITERIA_CODES = ["1", "2", "3", "4", "5", "6", "7", "8.1", "8.2", "8.3", "large_scale", "large_damage", "others_damage"] as const;
export type SkCriterionCode = (typeof SK_CRITERIA_CODES)[number];

/** Prahy minút podľa prílohy č. 1 vyhlášky 226/2025: [úplný výpadok, obmedzenie]. */
export const SK_MINUTES = { critical: [30, 60], essential: [60, 180] } as const;
/** Príl. 1 bod 4 – viac ako 25 000 osôb. */
export const SK_PERSONS = 25_000;

export interface SkClassification {
  /** Splnené kritériá (kódy bodov prílohy č. 1 a písmen § 24 ods. 2). */
  met: SkCriterionCode[];
  /** Závažný kybernetický bezpečnostný incident – hlási sa (§ 24 ods. 1). */
  severe: boolean;
  /** Použitý výpadok v minútach (z kritérií alebo z výpadku incidentu). */
  outageMinutes: number | null;
  /** Prahy minút podľa úrovne: PKZS 30 / 60, PZS 60 / 180. */
  limits: readonly [number, number];
}

/** Klasifikácia podľa § 24 ods. 2 zákona a prílohy č. 1 vyhlášky 226/2025. `critical` = PKZS. */
export function skClassify(
  c: Partial<SkCriteria> | null | undefined,
  i: { downtimeHours?: number | null; affectedUsers?: number | null },
  critical: boolean,
): SkClassification {
  const k = c ?? {};
  const limits = critical ? SK_MINUTES.critical : SK_MINUTES.essential;
  const outage = k.outageMinutes ?? (i.downtimeHours != null ? i.downtimeHours * 60 : null);
  const persons = k.persons ?? i.affectedUsers ?? null;
  const met: SkCriterionCode[] = [];
  if (outage != null && outage > limits[0]) met.push("1");
  if (k.degradedMinutes != null && k.degradedMinutes > limits[1]) met.push("2");
  if (k.protectedData) met.push("3");
  if (persons != null && persons > SK_PERSONS) met.push("4");
  if (k.gdpLoss) met.push("5");
  if (k.userLossEur) met.push("6");
  if (k.casualties) met.push("7");
  if (k.unauthorizedAccess) met.push("8.1");
  if (k.otherOperator) met.push("8.2");
  if (k.specialRegulation) met.push("8.3");
  if (k.largeScale) met.push("large_scale");
  if (k.largeDamage) met.push("large_damage");
  if (k.othersDamage) met.push("others_damage");
  return { met, severe: met.length > 0, outageMinutes: outage == null ? null : Math.round(outage), limits };
}

/** Kategória siete / IS podľa § 4 ods. 1 písm. d) vyhlášky 227/2025: IKT alebo OT (u aktív, v1.215). */
export const TECH_CATEGORIES = ["ict", "ot"] as const;
export type TechCategory = (typeof TECH_CATEGORIES)[number];
export const TECH_CATEGORY_LABELS: Record<TechCategory, string> = {
  ict: "IKT – informační a komunikační technologie",
  ot: "OT – provozní technologie",
};
/** Vrstvy OT podľa vysvetliviek k prílohe č. 1 vyhlášky 227/2025 (0 = fyzické prostredie … 5 = celkové prostredie organizácie). */
export const OT_LAYER_LABELS: Record<number, string> = {
  0: "0 – fyzické prostredie (senzory, akčné členy)",
  1: "1 – priame riadenie (PLC)",
  2: "2 – riadenie a automatizácia procesov (HMI, SCADA)",
  3: "3 – prevádzka a riadenie výrobného procesu (historian, riadiace servery)",
  4: "4 – centrálna správa operačných technológií",
  5: "5 – celkové prostredie organizácie",
};
