/* ============================================================
 * Mapa evidencí (v1.119, ADR-210): povinné evidence vyhlášky 409/2025 Sb. a ISO/IEC 27001 → kde se vedou v CONTIX.
 * Stav (počet záznamů, poslední změna) počítá API při čtení – nepersistovat. Odpovídá dokumentu EVD-00
 * konsolidované dokumentace; tisk / Word z dat.
 * ============================================================ */

export const EVIDENCE_KEYS = [
  "roles",
  "committee",
  "review",
  "exceptions",
  "assets",
  "dependencies",
  "risks",
  "risk_report",
  "soa",
  "suppliers",
  "supplier_checks",
  "training",
  "changes",
  "accounts",
  "access_reviews",
  "incidents",
  "continuity_tests",
  "audit_findings",
  "premises",
  "zones",
  "log_sources",
  "rule_reviews",
  "vulnerabilities",
  "keys",
  "remote_access",
  "objectives",
] as const;
export type EvidenceKey = (typeof EVIDENCE_KEYS)[number];

export interface EvidenceDef {
  key: EvidenceKey;
  title: string;
  /** Právní vazba (vyhl. 409; ISO uvedeno zvlášť). */
  legal: string;
  /** Kde se vede (modul / obrazovka). */
  where: string;
  link: string;
  module: string;
  /** Jak často se evidence nejméně mění – po této době je „neaktualizovaná“ (null = nehlídá se). */
  maxAgeMonths: number | null;
}

export const EVIDENCE_MAP: EvidenceDef[] = [
  { key: "roles", title: "Bezpečnostní role a zastupitelnost", legal: "§ 4 odst. 4–5; § 5", where: "Organizace → funkční místa s bezpečnostní rolí", link: "/organization", module: "organization", maxAgeMonths: 12 },
  { key: "committee", title: "Jednání Výboru pro řízení kybernetické bezpečnosti", legal: "§ 4 odst. 3", where: "Řízení ISMS → Výbor", link: "/isms", module: "isms", maxAgeMonths: 12 },
  { key: "review", title: "Zpráva o přezkoumání SŘBI", legal: "§ 3 písm. f)–h); ISO 9.3", where: "Řízení ISMS → přezkoumání (verze dokumentu)", link: "/isms", module: "isms", maxAgeMonths: 12 },
  { key: "exceptions", title: "Výjimky z bezpečnostních pravidel", legal: "§ 3 písm. j)", where: "Výjimky a přijatá rizika", link: "/exceptions", module: "controls", maxAgeMonths: null },
  { key: "assets", title: "Primární a podpůrná aktiva", legal: "§ 7 písm. c)–g)", where: "Aktiva", link: "/assets", module: "assets", maxAgeMonths: 12 },
  { key: "dependencies", title: "Vazby aktiv a závislosti", legal: "§ 7 písm. f)–g)", where: "Aktiva → graf vazeb", link: "/assets/graph", module: "assets", maxAgeMonths: 12 },
  { key: "risks", title: "Registr rizik", legal: "§ 8 odst. 1 písm. b)–e)", where: "Rizika", link: "/risks", module: "risks", maxAgeMonths: 12 },
  { key: "risk_report", title: "Zpráva o hodnocení rizik", legal: "§ 8 odst. 1 písm. e)", where: "Rizika → zpráva (verze dokumentu)", link: "/risks", module: "risks", maxAgeMonths: 12 },
  { key: "soa", title: "Prohlášení o aplikovatelnosti", legal: "§ 8 odst. 1 písm. f); ISO 6.1.3 d)", where: "Opatření a shoda → prohlášení o aplikovatelnosti", link: "/controls/soa", module: "controls", maxAgeMonths: 12 },
  { key: "suppliers", title: "Dodavatelé a významní dodavatelé", legal: "§ 9 odst. 1 písm. d)–e); odst. 3", where: "Dodavatelé", link: "/suppliers", module: "suppliers", maxAgeMonths: 12 },
  { key: "supplier_checks", title: "Hodnocení a kontrola významných dodavatelů", legal: "§ 9 odst. 1 písm. g); odst. 2 písm. c)–d)", where: "Dodavatelé → dotazníky a zprávy", link: "/suppliers", module: "suppliers", maxAgeMonths: 12 },
  { key: "training", title: "Poučení, školení a ověřování povědomí", legal: "§ 10 odst. 5", where: "Povědomí a školení", link: "/awareness", module: "awareness", maxAgeMonths: 12 },
  { key: "changes", title: "Významné změny", legal: "§ 11 odst. 1–3", where: "Řízení ISMS → změny", link: "/isms/changes", module: "isms", maxAgeMonths: null },
  { key: "accounts", title: "Účty, identity a autentizace", legal: "§ 13 odst. 2; § 19 odst. 3", where: "Identity a přístupy → účty", link: "/identity?tab=accounts", module: "identity", maxAgeMonths: 1 },
  { key: "access_reviews", title: "Přezkumy přístupových oprávnění", legal: "§ 13 odst. 2 písm. h), k)", where: "Identity a přístupy → přezkum přístupů", link: "/identity?tab=reviews", module: "identity", maxAgeMonths: 12 },
  { key: "incidents", title: "Kybernetické bezpečnostní incidenty", legal: "§ 14 odst. 1 písm. l)–n)", where: "Incidenty", link: "/incidents", module: "incidents", maxAgeMonths: null },
  { key: "continuity_tests", title: "Testy kontinuity, obnovy a záloh", legal: "§ 4 odst. 1 písm. i); § 15 písm. e); § 26 odst. 3", where: "Kontinuita → testy plánů", link: "/continuity/plans", module: "continuity", maxAgeMonths: 12 },
  { key: "audit_findings", title: "Auditní zjištění a nápravná opatření", legal: "§ 16 odst. 3; ISO 10.2", where: "Audity", link: "/audits", module: "audits", maxAgeMonths: 24 },
  { key: "premises", title: "Fyzické bezpečnostní perimetry a lokality", legal: "§ 17 písm. c)–d)", where: "Aktiva → lokality", link: "/assets/locations", module: "assets", maxAgeMonths: 12 },
  { key: "zones", title: "Topologie a bezpečnostní zóny sítě", legal: "§ 18 písm. a), i)", where: "Bezpečnostní zóny", link: "/assets/zones", module: "assets", maxAgeMonths: 12 },
  { key: "log_sources", title: "Zdroje logů a pokrytí monitoringu", legal: "§ 22 odst. 1–5; § 23", where: "SOC → zdroje", link: "/soc?tab=sources", module: "soc", maxAgeMonths: 12 },
  { key: "rule_reviews", title: "Revize detekčních a korelačních pravidel", legal: "§ 21 odst. 3; § 23 odst. 2", where: "SOC → ladění pravidel → revize", link: "/soc?tab=rules", module: "soc", maxAgeMonths: 12 },
  { key: "vulnerabilities", title: "Zranitelnosti, nálezy a retesty", legal: "§ 24 odst. 2, 4–6", where: "Zranitelnosti", link: "/vulnerabilities", module: "vulnerabilities", maxAgeMonths: 3 },
  { key: "keys", title: "Kryptografické klíče a certifikáty", legal: "§ 25 odst. 1–3", where: "Certifikáty a TLS (+ kryptografické klíče)", link: "/assets/certificates", module: "assets", maxAgeMonths: 12 },
  { key: "remote_access", title: "Vzdálené přístupy a servisní zásahy (OT)", legal: "§ 27 písm. a)–f); § 18", where: "Identity a přístupy → vzdálené přístupy", link: "/identity?tab=remote", module: "identity", maxAgeMonths: null },
  { key: "objectives", title: "Cíle ISMS a jejich vyhodnocení", legal: "§ 3 písm. a), f) bod 1; ISO 6.2", where: "Řízení ISMS → cíle", link: "/isms", module: "isms", maxAgeMonths: 12 },
];

export type EvidenceState = "ok" | "empty" | "stale" | "off";
export interface EvidenceRowDto extends EvidenceDef {
  count: number;
  /** Poslední změna (ISO), null = žádný záznam nebo neznámo. */
  last: string | null;
  state: EvidenceState;
}

/** Stav evidence: modul vypnutý, prázdná, neaktualizovaná (starší než `maxAgeMonths`), v pořádku. */
export function evidenceState(def: Pick<EvidenceDef, "maxAgeMonths">, count: number, last: string | null, now: Date, moduleOn = true): EvidenceState {
  if (!moduleOn) return "off";
  if (!count) return "empty";
  if (def.maxAgeMonths && last) {
    const limit = new Date(now);
    limit.setUTCMonth(limit.getUTCMonth() - def.maxAgeMonths);
    if (new Date(last) < limit) return "stale";
  }
  return "ok";
}

export const EVIDENCE_STATE_LABELS: Record<EvidenceState, string> = { ok: "Vedená", empty: "Prázdná", stale: "Neaktualizovaná", off: "Modul vypnutý" };
