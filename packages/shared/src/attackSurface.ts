import { z } from "zod";
import { parseTarget, scopeAllows } from "./securityTests";

/* ============================================================
 * Pasivní povrch útoku z Certificate Transparency (v1.241, ADR-313).
 * CONTIX jména hledá (crt.sh, DNS, párování s aktivy), TscopiX testuje jen ta, která schválil člověk.
 * CONTIX nic neskenuje: jen dotaz na veřejný log certifikátů a běžný DNS překlad.
 * ============================================================ */

const DOMAIN_RE = /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** Doména bez schématu, cesty, tečky na konci a „*.“; null = neplatná. */
export function normalizeDomain(raw: string): string | null {
  let d = raw.trim().toLowerCase();
  d = d.replace(/^https?:\/\//, "").replace(/[/?#].*$/, "").replace(/\.$/, "").replace(/^\*\./, "");
  return DOMAIN_RE.test(d) ? d : null;
}

/** Jméno patří pod doménu (shodné nebo poddoména). */
export const underDomain = (name: string, domain: string) => {
  const n = name.toLowerCase().replace(/\.$/, "");
  const d = domain.toLowerCase();
  return n === d || n.endsWith(`.${d}`);
};

export interface CtName {
  name: string;
  /** Zástupné jméno z certifikátu (*.domena) – není cíl testu. */
  wildcard: boolean;
  firstSeen: string | null;
  lastSeen: string | null;
  issuer: string | null;
  validTo: string | null;
}

/** Odpověď crt.sh (JSON) → jména pod doménou bez duplicit; zástupná jména označená. */
export function parseCrtSh(json: unknown, domain: string): CtName[] {
  if (!Array.isArray(json)) return [];
  const map = new Map<string, CtName>();
  const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
  for (const e of json as Record<string, unknown>[]) {
    if (!e || typeof e !== "object") continue;
    const names = `${typeof e.name_value === "string" ? e.name_value : ""}\n${typeof e.common_name === "string" ? e.common_name : ""}`.split(/\s+/);
    const nb = day(e.not_before);
    const na = day(e.not_after);
    const issuer = typeof e.issuer_name === "string" ? (/O=([^,]+)/.exec(e.issuer_name)?.[1]?.trim() ?? e.issuer_name).slice(0, 200) : null;
    for (const raw of names) {
      let n = raw.trim().toLowerCase().replace(/\.$/, "");
      if (!n || n.includes("@")) continue;
      const wildcard = n.startsWith("*.");
      if (wildcard) n = n.slice(2);
      if (!DOMAIN_RE.test(n) || !underDomain(n, domain)) continue;
      const key = `${wildcard ? "*." : ""}${n}`;
      const cur = map.get(key);
      if (!cur) map.set(key, { name: key, wildcard, firstSeen: nb, lastSeen: nb, issuer, validTo: na });
      else {
        if (nb && (!cur.firstSeen || nb < cur.firstSeen)) cur.firstSeen = nb;
        if (nb && (!cur.lastSeen || nb > cur.lastSeen)) {
          cur.lastSeen = nb;
          cur.issuer = issuer ?? cur.issuer;
        }
        if (na && (!cur.validTo || na > cur.validTo)) cur.validTo = na;
      }
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Výsledek DNS překladu jména. */
export interface DnsAnswer {
  status: "ok" | "noaddress" | "nxdomain" | "error";
  a: string[];
  aaaa: string[];
  /** Cíl CNAME (první v řetězci), null = jméno nemá CNAME. */
  cname: string | null;
}

export interface SurfaceAssetRef {
  id: string;
  name: string;
  hostname: string | null;
  fqdn: string | null;
  ipAddresses: string[];
}

/** Párování jména s aktivem: přednostně podle FQDN / hostname, jinak podle IP, jen když ji má právě jedno aktivum. */
export function matchSurfaceName(name: string, dns: DnsAnswer | null, assets: SurfaceAssetRef[]): { assetId: string; by: "name" | "ip" } | null {
  const n = name.toLowerCase();
  const byName = assets.find((a) => [a.fqdn, a.hostname, a.name].some((x) => x && x.toLowerCase().replace(/\.$/, "") === n));
  if (byName) return { assetId: byName.id, by: "name" };
  for (const ip of dns?.a ?? []) {
    const hits = assets.filter((a) => a.ipAddresses.includes(ip));
    if (hits.length === 1) return { assetId: hits[0]!.id, by: "ip" };
  }
  return null;
}

/** Domény, které se počítají za „vlastní“: domény společnosti + hostname a *.domena ze schváleného rozsahu. */
export function ownDomains(companyDomains: string[], scopeTargets: string[]): string[] {
  const out = new Set(companyDomains.map((d) => d.toLowerCase()));
  for (const t of scopeTargets) {
    if (t.startsWith("*.")) out.add(t.slice(2).toLowerCase());
    else {
      const p = parseTarget(t);
      if (p && (p.kind === "host" || p.kind === "url")) out.add(p.host);
    }
  }
  return [...out];
}

/** CNAME vede mimo vlastní domény → cizí infrastruktura (poskytovatel služby). */
export function isForeignCname(cname: string | null, own: string[]): boolean {
  if (!cname) return false;
  const c = cname.toLowerCase().replace(/\.$/, "");
  return !own.some((d) => underDomain(c, d));
}

/** Přeložené IPv4 adresy, které zasahují do výjimek rozsahu. */
export function excludedAddresses(exclusions: string[], ips: string[]): string[] {
  if (!exclusions.length) return [];
  return ips.filter((ip) => scopeAllows({ targets: [ip], exclusions }, ip) === "zasahuje do výjimky z rozsahu");
}

/* ---------- předkontrola cílů běhu TscopiX (body 3–5 handoffu) ---------- */

export interface TscopixTargetCheck {
  target: string;
  /** host / URL → přeložené jméno; IP / CIDR se nepřekládá */
  host: string | null;
  dns: DnsAnswer | null;
  /** adresy ve výjimkách rozsahu – cíl se odmítne */
  excluded: string[];
  /** CNAME vede mimo domény společnosti a rozsahu – nutné potvrzení */
  foreign: boolean;
  /** jméno našel CONTIX v CT a není aktivem – evidence by skončila „unknown-asset“ */
  unknownAsset: boolean;
  /** nástroj dnscheck vyžaduje jméno serveru */
  hostRequired: boolean;
}

export interface TscopixPreflightDto {
  targets: TscopixTargetCheck[];
  /** cíle, které vyžadují potvrzení cizí infrastruktury */
  foreign: { target: string; cname: string }[];
  blocked: boolean;
}

/* ---------- API ---------- */

export const CompanyDomainInput = z.object({
  companyId: z.string().uuid().nullable().optional(),
  domain: z.string().trim().min(3).max(253),
  /** Člověk potvrzuje, že doména patří společnosti (bez toho se nesleduje nic cizího). */
  confirmed: z.literal(true, "Potvrďte, že doména patří společnosti."),
});
export type CompanyDomainInput = z.input<typeof CompanyDomainInput>;

export const SURFACE_NAME_STATUSES = ["new", "matched", "ignored"] as const;
export type SurfaceNameStatus = (typeof SURFACE_NAME_STATUSES)[number];

export const SurfaceIgnoreInput = z.object({ reason: z.string().trim().min(5, "Uveďte zdůvodnění (alespoň 5 znaků).").max(1000) });
export const SurfaceLinkInput = z.object({ assetId: z.string().uuid() });

export interface CompanyDomainDto {
  id: string;
  companyId: string;
  domain: string;
  verifiedBy: string | null;
  verifiedAt: string;
  lastCheckAt: string | null;
  lastError: string | null;
  names: number;
  unmatched: number;
}

export interface SurfaceNameDto {
  id: string;
  companyId: string;
  domain: string;
  name: string;
  wildcard: boolean;
  firstSeen: string | null;
  lastSeen: string | null;
  issuer: string | null;
  validTo: string | null;
  status: SurfaceNameStatus;
  reason: string | null;
  assetId: string | null;
  assetName: string | null;
  dnsStatus: DnsAnswer["status"] | null;
  dnsA: string[];
  dnsCname: string | null;
  /** CNAME vede mimo domény společnosti (poskytovatel služby) */
  foreign: boolean;
  dnsCheckedAt: string | null;
  taskId: string | null;
}

export interface SurfaceRefreshResult {
  domains: number;
  names: number;
  added: number;
  matched: number;
  tasks: number;
  errors: string[];
}

export const TscopixPreflightInput = z.object({
  connectionId: z.string().uuid(),
  scopeId: z.string().uuid(),
  vektorId: z.string().trim().min(1).max(60),
  targets: z.array(z.string().trim().min(1).max(300)).min(1).max(256),
});
export type TscopixPreflightInput = z.input<typeof TscopixPreflightInput>;
