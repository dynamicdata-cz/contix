import { z } from "zod";

/* ============================================================
 * Důkazy přístupů dodavatele z Wombatu (v1.140, ADR-230).
 * Wombat (správa VPN přístupů IT firem) vystavuje pro zákazníka přehled, jak k němu dodavatel přistupoval:
 * GET {adresa}/api/contix/dukazy?od=&do= s tokenem `wcx_…` (jen čtení, jen data jednoho zákazníka).
 * CONTIX si ho stahuje u dodavatele, ukládá jako důkaz a mapuje stabilní ID kontrol na požadavky rámců.
 * Stav kontroly z Wombatu je podklad, ne konečné hodnocení dodavatele.
 * ============================================================ */

export const WOMBAT_FORMAT = "wombat-contix-v1";
/** Nejdelší období, které Wombat vrátí (dny). */
export const WOMBAT_MAX_DAYS = 400;
/** Výchozí období stahování (dny) – stejné jako výchozí ve Wombatu. */
export const WOMBAT_DEFAULT_DAYS = 30;
/** Plánovač: jednou denně. */
export const WOMBAT_SYNC_HOURS = 24;

export const WOMBAT_CHECK_STATES = ["doloženo", "částečně", "nedoloženo", "netýká se"] as const;
export type WombatCheckState = (typeof WOMBAT_CHECK_STATES)[number];
export const WOMBAT_CHECK_STATE_LABELS: Record<WombatCheckState, string> = {
  doloženo: "Doloženo",
  částečně: "Částečně",
  nedoloženo: "Nedoloženo",
  "netýká se": "Netýká se",
};

/**
 * Stabilní ID kontrol Wombatu → požadavky rámců v CONTIXu (vyhláška 410/2025, ISO/IEC 27001:2022).
 * Důkaz se k požadavkům (a k opatřením, která je pokrývají) připojí jen u stavu doloženo / částečně.
 */
export const WOMBAT_CHECKS: Record<string, { ref: string; requirementIds: string[] }> = {
  "410-3-5": { ref: "Vyhl. 410/2025 § 3 odst. 5", requirementIds: ["cz410:3/5"] },
  "410-7-1a": { ref: "Vyhl. 410/2025 § 7 odst. 1 písm. a), f)", requirementIds: ["cz410:7/1/a", "cz410:7/1/f"] },
  "410-8-2": { ref: "Vyhl. 410/2025 § 8 odst. 2", requirementIds: ["cz410:8/2"] },
  "410-8-4": { ref: "Vyhl. 410/2025 § 8 odst. 4 písm. a), b), d)", requirementIds: ["cz410:8/4/a", "cz410:8/4/b", "cz410:8/4/d"] },
  "410-9-2": { ref: "Vyhl. 410/2025 § 9 odst. 2", requirementIds: ["cz410:9/2/a", "cz410:9/2/b"] },
  "410-11-d": { ref: "Vyhl. 410/2025 § 11 písm. d)", requirementIds: ["cz410:11/d"] },
  "iso-5-19": { ref: "ISO/IEC 27001:2022 A.5.19", requirementIds: ["iso27001:A.5.19"] },
  "iso-5-20": { ref: "ISO/IEC 27001:2022 A.5.20", requirementIds: ["iso27001:A.5.20"] },
  "iso-5-21": { ref: "ISO/IEC 27001:2022 A.5.21", requirementIds: ["iso27001:A.5.21"] },
  "iso-5-22": { ref: "ISO/IEC 27001:2022 A.5.22", requirementIds: ["iso27001:A.5.22"] },
  "iso-8-2": { ref: "ISO/IEC 27001:2022 A.8.2", requirementIds: ["iso27001:A.8.2"] },
};

const num = z.coerce.number().catch(0);
const str = z.string().max(2000).nullish().catch(null);

/** Odpověď Wombatu – validuje se jen to, co CONTIX používá; ostatní pole se uloží v surovém souboru důkazu. */
export const WombatReport = z.object({
  format: z.literal(WOMBAT_FORMAT),
  zdroj: z.object({ produkt: str, verze: str, url: str }).partial().nullish(),
  dodavatel: z.object({ nazev: str }).partial().nullish(),
  zakaznik: z.object({ nazev: str, slug: str, ico: str }).partial().nullish(),
  obdobi: z.object({ od: z.string().max(40), do: z.string().max(40) }),
  vygenerovano: str,
  manifest: z
    .object({
      verze: str,
      otisk: z.string().max(200),
      platnostOd: str,
      platnostDo: str,
      schvaleni: z.object({ jmeno: str, email: str, cas: str }).partial().nullish(),
    })
    .nullable()
    .catch(null),
  souhrn: z
    .object({
      relaci: num,
      zahajeno: num,
      zamitnuto: num,
      technici: z.array(z.string().max(300)).max(500).catch([]),
      hodinCelkem: num,
      pripojeni: num,
      pripojeniUlozenymUctem: num,
      zaznamu: num,
      zaznamuSifrovanych: num,
      soubory: z.object({ nahrano: num, stazeno: num, odmitnuto: num }).partial().catch({}),
      blokovanoPaketu: num,
      rotaceHesel: z.object({ provedeno: num, selhalo: num }).partial().catch({}),
      stopa: z.object({ kosticek: num, overeno: num, neplatnych: num }).partial().catch({}),
    })
    .partial()
    .catch({}),
  kontroly: z
    .array(
      z.object({
        id: z.string().max(100),
        ramec: str,
        odkaz: str,
        nazev: str,
        stav: z.enum(WOMBAT_CHECK_STATES),
        dukazy: z.array(z.unknown()).max(1000).catch([]),
      }),
    )
    .max(200),
  relace: z.array(z.unknown()).max(100_000).catch([]),
});
export type WombatReport = z.infer<typeof WombatReport>;

export const WombatSourceInput = z.object({
  url: z.string().trim().max(1000).regex(/^https?:\/\/[^\s/]+(\/\S*)?$/i, "Zadejte adresu Wombatu http(s)://…"),
  /** neuvedeno = beze změny, prázdný = odebrat */
  token: z.string().trim().max(4000).optional(),
  verifyTls: z.boolean().default(true),
  caPem: z
    .string()
    .trim()
    .max(20_000)
    .refine((v) => !v || v.includes("-----BEGIN CERTIFICATE-----"), "Certifikát ve formátu PEM (-----BEGIN CERTIFICATE-----)")
    .optional(),
  autoSync: z.boolean().default(true),
  /** Období jednoho stažení (dny), nejvýš 400. */
  days: z.number().int().min(1).max(WOMBAT_MAX_DAYS).default(WOMBAT_DEFAULT_DAYS),
});
export type WombatSourceInput = z.input<typeof WombatSourceInput>;

export interface WombatCheckDto {
  id: string;
  nazev: string | null;
  ramec: string | null;
  odkaz: string | null;
  stav: WombatCheckState;
  dukazu: number;
  /** Požadavky rámců v CONTIXu (prázdné = neznámé ID, nemapuje se). */
  requirementIds: string[];
}

export interface WombatState {
  syncedAt?: string;
  status?: "ok" | "error";
  error?: string | null;
  period?: { od: string; do: string };
  generatedAt?: string | null;
  source?: { produkt: string | null; verze: string | null };
  customer?: { nazev: string | null; ico: string | null };
  supplierName?: string | null;
  manifest?: { verze: string | null; otisk: string; platnostOd: string | null; platnostDo: string | null; schvalil: string | null; schvalenoCas: string | null } | null;
  /** Otisk manifestu potvrzený uživatelem (= ověřený proti příloze smlouvy). */
  manifestAck?: string | null;
  manifestAckAt?: string | null;
  manifestAckBy?: string | null;
  /** Předchozí otisk, když se změnil (pro upozornění). */
  manifestPrev?: string | null;
  summary?: WombatReport["souhrn"];
  sessions?: number;
  checks?: WombatCheckDto[];
  /** Otisk obsahu (souhrn, kontroly, manifest) – nový důkaz jen při změně. */
  digest?: string;
  evidenceId?: string | null;
  evidenceAt?: string | null;
  warnings?: string[];
}

export interface WombatSourceDto {
  url: string;
  hasToken: boolean;
  verifyTls: boolean;
  hasCa: boolean;
  autoSync: boolean;
  days: number;
  state: WombatState;
  /** Otisk manifestu je nový / změněný a čeká na potvrzení proti příloze smlouvy. */
  manifestPending: boolean;
  /** Kontroly ve stavu nedoloženo. */
  undocumented: string[];
}
