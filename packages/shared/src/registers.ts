import { z } from "zod";
import { patchOf } from "./zutil";
import type { ModuleKey } from "./modules";

/* ============================================================
 * Evidence bez vlastního modulu (v1.116, ADR-207): jednání Výboru pro řízení KB (§ 4 odst. 3 vyhl. 409),
 * revize detekčních a korelačních pravidel (§ 21 odst. 3, § 23 odst. 2), kryptografické klíče (§ 25)
 * a vzdálené přístupy do OT / dodavatelské zásahy (§ 27, § 18). Jedna tabulka `register_entries`,
 * společné sloupce (datum, termín, stav, odpovědné místo, aktivum) + údaje druhu v `data` podle `REGISTER_SPEC`.
 * Termíny a povinnosti počítá jen `registerDue` (při čtení, nepersistovat).
 * ============================================================ */

export const REGISTER_KINDS = ["committee_meeting", "rule_review", "crypto_key", "remote_access"] as const;
export type RegisterKind = (typeof REGISTER_KINDS)[number];

export type RegisterFieldType = "text" | "textarea" | "select" | "bool" | "number" | "actions";
export interface RegisterField {
  key: string;
  label: string;
  type: RegisterFieldType;
  options?: readonly string[];
  optionLabels?: Record<string, string>;
  /** Zobrazit ve sloupci seznamu. */
  list?: boolean;
}
export interface RegisterSpec {
  module: ModuleKey;
  read: string;
  write: string;
  /** Cesta v URL API pod /registers. */
  path: string;
  title: string;
  hint: string;
  legal: string;
  dateLabel: string;
  dueLabel: string;
  statuses: readonly string[];
  statusLabels: Record<string, string>;
  /** Stavy, u kterých se termín už nehlídá. */
  closed: readonly string[];
  asset: string | null;
  fields: RegisterField[];
}

/** Úkol z jednání Výboru. */
export const MeetingAction = z.object({
  title: z.string().trim().min(1).max(500),
  owner: z.string().trim().max(200).optional().nullable(),
  due: z.string().date().optional().nullable(),
  done: z.boolean().default(false),
  /** Úkol v CONTIXu, který bod zápisu sleduje (v1.129) – zakládá a synchronizuje server. */
  taskId: z.string().uuid().optional().nullable(),
});
export type MeetingAction = z.infer<typeof MeetingAction>;

export const REGISTER_SPEC: Record<RegisterKind, RegisterSpec> = {
  committee_meeting: {
    module: "isms",
    read: "isms:read",
    write: "isms:write",
    path: "committee",
    title: "Výbor pro řízení kybernetické bezpečnosti",
    hint: "Jednání Výboru, projednané podklady, rozhodnutí a úkoly. Výbor jedná alespoň jednou ročně a z jednání se pořizuje záznam.",
    legal: "§ 4 odst. 3 vyhl. 409/2025 Sb.",
    dateLabel: "Datum jednání",
    dueLabel: "Příští jednání",
    statuses: ["planned", "held", "cancelled"],
    statusLabels: { planned: "Plánované", held: "Konané", cancelled: "Zrušené" },
    closed: ["cancelled"],
    asset: null,
    fields: [
      { key: "kind", label: "Druh jednání", type: "select", options: ["regular", "extraordinary"], optionLabels: { regular: "Pravidelné", extraordinary: "Mimořádné" }, list: true },
      { key: "attendees", label: "Účastníci", type: "textarea" },
      { key: "agenda", label: "Program", type: "textarea" },
      { key: "materials", label: "Projednané podklady", type: "textarea" },
      { key: "decisions", label: "Přijatá rozhodnutí", type: "textarea" },
      { key: "minutes", label: "Záznam o průběhu jednání", type: "textarea" },
      { key: "actions", label: "Úkoly (odpovědnost, termín)", type: "actions" },
    ],
  },
  rule_review: {
    module: "soc",
    read: "soc:read",
    write: "soc:write",
    path: "rules",
    title: "Revize detekčních a korelačních pravidel",
    hint: "Změny a revize pravidel SIEM / IDS: co se změnilo, proč, kdo provedl a kdo schválil. Termín = příští revize pravidla.",
    legal: "§ 21 odst. 3, § 23 odst. 2 vyhl. 409/2025 Sb.",
    dateLabel: "Datum revize",
    dueLabel: "Příští revize",
    statuses: ["active", "changed", "disabled", "retired"],
    statusLabels: { active: "Platné beze změny", changed: "Upravené", disabled: "Vypnuté", retired: "Vyřazené" },
    closed: ["retired"],
    asset: null,
    fields: [
      { key: "ruleRef", label: "Pravidlo / signatura (ID)", type: "text", list: true },
      { key: "source", label: "Systém", type: "select", options: ["wazuh", "siem", "ids", "edr", "other"], optionLabels: { wazuh: "Wazuh", siem: "Jiný SIEM", ids: "IDS / IPS", edr: "EDR / XDR", other: "Jiný" }, list: true },
      { key: "change", label: "Změna", type: "textarea" },
      { key: "reason", label: "Důvod (falešná hlášení, nová hrozba, změna prostředí…)", type: "textarea" },
      { key: "performedBy", label: "Provedl", type: "text" },
      { key: "approvedBy", label: "Schválil", type: "text" },
    ],
  },
  crypto_key: {
    module: "assets",
    read: "assets:read",
    write: "assets:write",
    path: "keys",
    title: "Kryptografické klíče",
    hint: "Klíče mimo TLS certifikáty (podpisové, šifrovací, SSH, API, HSM). Termín = výměna nebo konec platnosti klíče.",
    legal: "§ 25 vyhl. 409/2025 Sb.",
    dateLabel: "Vytvořen",
    dueLabel: "Výměna / platnost do",
    statuses: ["active", "compromised", "revoked", "destroyed"],
    statusLabels: { active: "Aktivní", compromised: "Podezření na kompromitaci", revoked: "Zneplatněný", destroyed: "Zničený" },
    closed: ["revoked", "destroyed"],
    asset: "Aktivum, které klíč používá",
    fields: [
      { key: "purpose", label: "Účel", type: "select", options: ["signing", "encryption", "ssh", "api", "backup", "other"], optionLabels: { signing: "Podepisování", encryption: "Šifrování dat", ssh: "SSH", api: "API / tajemství aplikace", backup: "Šifrování záloh", other: "Jiný" }, list: true },
      { key: "algorithm", label: "Algoritmus", type: "text", list: true },
      { key: "keyLength", label: "Délka klíče (bity)", type: "number" },
      { key: "storage", label: "Uložení", type: "select", options: ["hsm", "vault", "kms", "file", "token", "other"], optionLabels: { hsm: "HSM", vault: "Trezor tajemství", kms: "KMS v cloudu", file: "Soubor", token: "Čipová karta / token", other: "Jiné" } },
      { key: "protection", label: "Ochrana klíče (přístup, záloha)", type: "textarea" },
      { key: "exception", label: "Výjimka ze standardu kryptografie", type: "textarea" },
    ],
  },
  remote_access: {
    module: "identity",
    read: "identity:read",
    write: "identity:write",
    path: "remote",
    title: "Vzdálené přístupy a servisní zásahy",
    hint: "Schválené vzdálené přístupy (zejména dodavatelů do OT / ICS): kdo, kam, proč, jak dlouho, schválení a záznam relace.",
    legal: "§ 27 a § 18 vyhl. 409/2025 Sb.",
    dateLabel: "Od",
    dueLabel: "Do",
    statuses: ["requested", "approved", "active", "closed", "rejected"],
    statusLabels: { requested: "Žádost", approved: "Schválený", active: "Probíhá", closed: "Ukončený", rejected: "Zamítnutý" },
    closed: ["closed", "rejected"],
    asset: "Cílové aktivum",
    fields: [
      { key: "person", label: "Osoba / dodavatel", type: "text", list: true },
      { key: "method", label: "Způsob přístupu", type: "select", options: ["vpn", "jump", "vendor_portal", "onsite", "other"], optionLabels: { vpn: "VPN", jump: "Jump server / PAM", vendor_portal: "Portál dodavatele", onsite: "Na místě", other: "Jiný" }, list: true },
      { key: "purpose", label: "Účel zásahu", type: "textarea" },
      { key: "approvedBy", label: "Schválil", type: "text" },
      { key: "recorded", label: "Relace nahrávána", type: "bool" },
      { key: "outcome", label: "Provedené činnosti a výsledek", type: "textarea" },
    ],
  },
};

const fieldSchema = (f: RegisterField): z.ZodTypeAny => {
  switch (f.type) {
    case "select":
      return z.enum(f.options as [string, ...string[]]).optional().nullable();
    case "bool":
      return z.boolean().optional().nullable();
    case "number":
      return z.number().int().min(0).max(1_000_000).optional().nullable();
    case "actions":
      return z.array(MeetingAction).max(200).optional().nullable();
    case "textarea":
      return z.string().trim().max(10000).optional().nullable();
    default:
      return z.string().trim().max(300).optional().nullable();
  }
};

/** Schéma údajů druhu (`data`) – jen známá pole. */
export function registerDataSchema(kind: RegisterKind) {
  return z.object(Object.fromEntries(REGISTER_SPEC[kind].fields.map((f) => [f.key, fieldSchema(f)]))).strict();
}

export const RegisterInput = z.object({
  code: z.string().trim().max(50).optional().nullable(),
  title: z.string().trim().min(1).max(300),
  eventDate: z.string().date().optional().nullable(),
  dueDate: z.string().date().optional().nullable(),
  status: z.string().trim().min(1).max(30),
  ownerPositionId: z.string().uuid().optional().nullable(),
  assetId: z.string().uuid().optional().nullable(),
  data: z.record(z.string(), z.unknown()).default({}),
  companyId: z.string().uuid().optional(),
});
export type RegisterInput = z.input<typeof RegisterInput>;
export const RegisterPatch = patchOf(RegisterInput.omit({ companyId: true }));
export type RegisterPatch = z.input<typeof RegisterPatch>;

export interface RegisterEntryDto {
  id: string;
  companyId: string;
  kind: RegisterKind;
  code: string | null;
  title: string;
  eventDate: string | null;
  dueDate: string | null;
  status: string;
  ownerPositionId: string | null;
  ownerPositionName: string | null;
  assetId: string | null;
  assetName: string | null;
  data: Record<string, unknown>;
  /** Termín a jeho stav podle `registerDue`. */
  due: RegisterDue | null;
  updatedAt: string;
}

export interface RegisterDue {
  date: string;
  overdue: boolean;
  /** Co je třeba udělat (český popisek). */
  what: string;
}

const addMonths = (iso: string, m: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + m);
  return d.toISOString().slice(0, 10);
};

/** Výbor jedná alespoň jednou ročně (§ 4 odst. 3 písm. c)). */
export const COMMITTEE_INTERVAL_MONTHS = 12;
/** Upozornit na výměnu klíče tolik dní předem. */
export const KEY_WARN_DAYS = 60;

type DueEntry = Pick<RegisterEntryDto, "kind" | "status" | "eventDate" | "dueDate" | "data">;

/** Termín záznamu: co a do kdy je třeba udělat. Uzavřené stavy nemají termín. */
export function registerDue(e: DueEntry, today: string): RegisterDue | null {
  const spec = REGISTER_SPEC[e.kind];
  if (spec.closed.includes(e.status)) return null;
  const mk = (date: string, what: string): RegisterDue => ({ date, what, overdue: date < today });
  switch (e.kind) {
    case "committee_meeting":
      if (e.status === "planned" && e.eventDate) return mk(e.eventDate, "Konat jednání Výboru");
      return null;
    case "rule_review":
      return e.dueDate ? mk(e.dueDate, "Revidovat pravidlo") : null;
    case "crypto_key": {
      if (e.status === "compromised") return mk(today, "Zneplatnit a vyměnit kompromitovaný klíč");
      if (!e.dueDate) return null;
      const warn = new Date(`${today}T00:00:00Z`);
      warn.setUTCDate(warn.getUTCDate() + KEY_WARN_DAYS);
      return e.dueDate <= warn.toISOString().slice(0, 10) ? mk(e.dueDate, "Vyměnit klíč") : null;
    }
    case "remote_access":
      if (e.status === "requested") return mk(e.eventDate ?? today, "Rozhodnout o žádosti o vzdálený přístup");
      if (e.dueDate) return e.dueDate < today ? mk(e.dueDate, "Ukončit vzdálený přístup po skončení platnosti") : null;
      return e.status === "active" ? mk(today, "Doplnit konec platnosti vzdáleného přístupu") : null;
  }
}

/** Výbor: termín příštího jednání podle posledního konaného (null = žádné konané → hned). */
export function committeeNextDue(entries: DueEntry[], today: string): RegisterDue {
  const held = entries.filter((e) => e.kind === "committee_meeting" && e.status === "held" && e.eventDate).map((e) => e.eventDate!).sort();
  const last = held.at(-1);
  if (!last) return { date: today, overdue: true, what: "Konat první jednání Výboru" };
  const planned = entries.some((e) => e.kind === "committee_meeting" && e.status === "planned" && e.eventDate && e.eventDate > last);
  const date = addMonths(last, COMMITTEE_INTERVAL_MONTHS);
  return { date, overdue: date < today && !planned, what: planned ? "Konat naplánované jednání Výboru" : "Naplánovat jednání Výboru (alespoň 1× ročně)" };
}

/** Úkoly z jednání Výboru po termínu nebo blížící se (nesplněné). */
export function openMeetingActions(e: DueEntry): MeetingAction[] {
  if (e.kind !== "committee_meeting") return [];
  const list = Array.isArray(e.data.actions) ? (e.data.actions as MeetingAction[]) : [];
  return list.filter((a) => !a.done);
}

/** Kde se evidence v aplikaci zobrazuje. */
export const REGISTER_LINKS: Record<RegisterKind, string> = {
  committee_meeting: "/isms",
  rule_review: "/soc?tab=rules",
  crypto_key: "/assets/certificates",
  remote_access: "/identity?tab=remote",
};

/** Výchozí údaje nového záznamu (v1.120): program a podklady jednání Výboru podle § 4 odst. 2 a § 3 písm. f) vyhl. 409. */
export const COMMITTEE_AGENDA = [
  "1. Kontrola plnění úkolů z minulého jednání",
  "2. Zpráva o přezkoumání SŘBI a vyhodnocení cílů",
  "3. Zpráva o hodnocení rizik a plán zvládání rizik",
  "4. Výsledky analýzy dopadů (BIA)",
  "5. Výsledky auditů a kontrol kybernetické bezpečnosti, nápravná opatření",
  "6. Kybernetické bezpečnostní incidenty a významné změny",
  "7. Zdroje, rozpočet a rozvoj bezpečnostních rolí",
  "8. Různé, úkoly a termín příštího jednání",
].join("\n");
export const COMMITTEE_MATERIALS = [
  "zpráva o přezkoumání systému řízení bezpečnosti informací (§ 4 odst. 2 písm. a))",
  "zpráva o hodnocení rizik (§ 4 odst. 2 písm. b))",
  "plán zvládání rizik (§ 4 odst. 2 písm. c))",
  "výsledky analýzy dopadů (§ 4 odst. 2 písm. d))",
  "výsledky auditů kybernetické bezpečnosti a kontrol (§ 4 odst. 2 písm. e))",
].map((x) => `– ${x}`).join("\n");

export function registerDefaults(kind: RegisterKind): Record<string, unknown> {
  if (kind === "committee_meeting") return { kind: "regular", agenda: COMMITTEE_AGENDA, materials: COMMITTEE_MATERIALS };
  return {};
}

export const registerKindOfPath = (path: string): RegisterKind | null => REGISTER_KINDS.find((k) => REGISTER_SPEC[k].path === path) ?? null;
