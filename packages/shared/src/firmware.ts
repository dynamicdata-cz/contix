/* ============================================================
 * Firmware síťových zařízení a úložišť (v1.209, ADR-285): zařízení bez agenta (router, modem, NAS, AP) nemají SCA ani
 * inventář balíčků, proto se verze firmwaru porovná s katalogem bezpečnostních oznámení výrobce a s koncem podpory.
 * Katalog obsahuje jen ověřená data z oznámení a poznámek k vydání výrobce (zdroj u každé položky).
 * Vstup: výrobce a model aktiva, revize hardwaru (`attributes.hardwareVersion`, jinak z modelu „ER7206 v2.0“) a verze
 * firmwaru (`attributes.firmwareVersion`, jinak pole „Verze OS“). Čistá funkce – stejná v API, webu i testech.
 * ============================================================ */

export interface FirmwareAdvisory {
  /** CVE nebo jiný identifikátor oznámení. */
  ids: string[];
  severity: "critical" | "high" | "medium";
  /** První opravená verze. */
  fixedIn: string;
  title: { cs: string; en: string };
  url: string;
}

export interface FirmwareFamily {
  id: string;
  vendor: RegExp;
  model: RegExp;
  /** Revize HW, pro které záznam platí (prázdné = všechny). */
  hw?: RegExp;
  product: string;
  /** Nejnovější známá verze a kde ji stáhnout. */
  latest?: { version: string; url: string };
  /** Minimální výchozí verze pro instalaci dané verze (cesta aktualizace). */
  steps?: { version: string; requires: string }[];
  advisories: FirmwareAdvisory[];
  /** Konec podpory (YYYY-MM-DD) – po něm už nevycházejí bezpečnostní opravy. */
  eol?: { date: string; note: { cs: string; en: string }; url: string };
  /** Hlavní verze, pro kterou platí `eol` (např. DSM 6.2); bez uvedení celé zařízení. */
  eolVersion?: RegExp;
}

export const FIRMWARE_CATALOG: FirmwareFamily[] = [
  {
    id: "tplink-er7206-v2",
    vendor: /tp-?link|omada/i,
    model: /er7206/i,
    hw: /^v?2(\.(0|6|20|26))?$/i,
    product: "TP-Link Omada ER7206 v2",
    latest: { version: "2.3.11 Build 20261123", url: "https://static.tp-link.com/upload/firmware/2026/202612/20261214/ER7206(UN)_V2_2.3.11%20Build%2020261123.zip" },
    steps: [
      { version: "2.2.2 Build 20250724", requires: "2.1.2 Build 20240324" },
      { version: "2.3.11 Build 20261123", requires: "2.2.2 Build 20250724" },
    ],
    advisories: [
      {
        ids: ["CVE-2025-6541", "CVE-2025-6542", "CVE-2025-7850", "CVE-2025-7851"],
        severity: "critical",
        fixedIn: "2.2.2 Build 20250724",
        title: { cs: "Vzdálené spuštění příkazů (i bez přihlášení) na branách Omada", en: "Remote command execution (including unauthenticated) on Omada gateways" },
        url: "https://nvd.nist.gov/vuln/detail/CVE-2025-6542",
      },
      {
        ids: ["CVE-2026-19586", "CVE-2026-9033", "CVE-2026-19683"],
        severity: "critical",
        fixedIn: "2.3.5 Build 20260625",
        title: { cs: "Spuštění příkazů bez přihlášení přes OpenVPN server, ukončování relací captive portálu, nešifrované údaje DDNS", en: "Pre-auth command injection via OpenVPN server, captive portal session termination, unencrypted DDNS credentials" },
        url: "https://support.omadanetworks.com/uk/bulletin/132084/",
      },
    ],
  },
  {
    id: "synology-dsm62",
    vendor: /synology/i,
    model: /.*/,
    eolVersion: /^6\.2(\D|$)/,
    product: "Synology DSM 6.2",
    advisories: [],
    eol: {
      date: "2024-10-01",
      note: { cs: "DSM 6.2 bez bezpečnostních aktualizací; starší modely (např. DS413) DSM 7 nedostanou – izolovat a naplánovat výměnu.", en: "DSM 6.2 receives no security updates; older models (e.g. DS413) cannot get DSM 7 – isolate and plan replacement." },
      url: "https://www.synology.com/en-global/products/status/eol-dsm62",
    },
  },
];

/* ---------- porovnání verzí firmwaru ---------- */

/** „2.1.1 Build 20240110 Rel.42816“ → [2,1,1,20240110]; build rozhoduje jen při shodě čísla verze. */
export function firmwareKey(v: string): number[] {
  const m = v.match(/(\d+(?:\.\d+)*)/);
  const nums = m ? m[1]!.split(".").map(Number) : [];
  while (nums.length < 3) nums.push(0);
  const b = v.match(/build\s*(\d+)/i);
  return [...nums.slice(0, 3), b ? Number(b[1]) : 0];
}
export function compareFirmware(a: string, b: string): number {
  const x = firmwareKey(a);
  const y = firmwareKey(b);
  for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i]! < y[i]! ? -1 : 1;
  return 0;
}

export interface FirmwareInput {
  manufacturer?: string | null;
  model?: string | null;
  hardwareVersion?: string | null;
  firmwareVersion?: string | null;
}
export interface FirmwareResult {
  family: string;
  product: string;
  version: string;
  /** Oznámení, kterými je verze zasažena. */
  open: FirmwareAdvisory[];
  eol: { date: string; passed: boolean } | null;
  /** Postup aktualizace od aktuální verze (mezikroky podle minimálních verzí výrobce). */
  path: string[];
  latest: string | null;
  upToDate: boolean;
}

const normHw = (h: string | null | undefined) => (h ?? "").trim().replace(/^ver\.?\s*/i, "").toLowerCase();

export function evaluateFirmware(i: FirmwareInput, now = new Date()): FirmwareResult | null {
  const vendor = (i.manufacturer ?? "").trim();
  const model = (i.model ?? "").trim();
  const version = (i.firmwareVersion ?? "").trim();
  if (!vendor || !version) return null;
  const hw = normHw(i.hardwareVersion);
  const fam = FIRMWARE_CATALOG.find(
    (f) => f.vendor.test(vendor) && f.model.test(model || vendor) && (!f.hw || !hw || f.hw.test(hw)) && (!f.eolVersion || f.eolVersion.test(version)),
  );
  if (!fam) return null;
  const open = fam.advisories.filter((a) => compareFirmware(version, a.fixedIn) < 0);
  const eol = fam.eol ? { date: fam.eol.date, passed: new Date(fam.eol.date).getTime() <= now.getTime() } : null;
  const path: string[] = [];
  let cur = version;
  for (const s of fam.steps ?? []) {
    if (compareFirmware(cur, s.version) >= 0) continue;
    if (compareFirmware(cur, s.requires) < 0) path.push(s.requires);
    path.push(s.version);
    cur = s.version;
  }
  const latest = fam.latest?.version ?? null;
  return { family: fam.id, product: fam.product, version, open, eol, path, latest, upToDate: !!latest && compareFirmware(version, latest) >= 0 };
}

/** Hodnoty pro vyhodnocení z aktiva (atributy mají přednost před verzí OS). */
export function firmwareInputOf(a: { manufacturer?: string | null; model?: string | null; osVersion?: string | null; attributes?: Record<string, unknown> | null }): FirmwareInput {
  const at = a.attributes ?? {};
  const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  // revize HW může být i součástí modelu („ER7206 v2.0“, „ER7206 V2“) – formulář aktiva atributy needituje
  const hwFromModel = (a.model ?? "").match(/\bv(?:er\.?\s*)?(\d+(?:\.\d+)?)\b/i)?.[1] ?? null;
  return { manufacturer: a.manufacturer, model: a.model, hardwareVersion: s(at.hardwareVersion) ?? hwFromModel, firmwareVersion: s(at.firmwareVersion) ?? a.osVersion ?? null };
}
