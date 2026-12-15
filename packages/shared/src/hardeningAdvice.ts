import { HARDENING_BY_ID, hostFamily, type HardeningResult } from "./hardening";
import { HARDENING_ATTACK, hostRole, type HardeningContext, type HardeningContextSummary } from "./hardeningAttack";
import { anssiRefs, HARDENING_PROFILE_LABELS, type HardeningProfile } from "./hardeningSources";
import type { HostInventory } from "./hostInventory";

/* ============================================================
 * AI komentář hardeningu serveru (v1.194, ADR-281): model dostane roli serveru (z agenta a podle služeb),
 * zónu, dostupnost z internetu, kritičnost a nesplněné kontroly (pseudonymy K1…) a navrhne pořadí oprav
 * s komentářem k roli. Bez názvu serveru, IP adres, zjištěných hodnot (mohou obsahovat jména účtů a cesty)
 * a názvu zóny. Reference se ověří proti seznamu; výsledek je jen návrh, úkoly až na pokyn uživatele.
 * ============================================================ */

type Text = { cs: string; en: string };

/* ---------- role podle služeb ---------- */

export const HOST_SERVICE_ROLES = ["directory", "web", "database", "mail", "dns", "file", "container", "vpn", "remote", "monitoring"] as const;
export type HostServiceRole = (typeof HOST_SERVICE_ROLES)[number];

export const HOST_SERVICE_ROLE_LABELS: Record<HostServiceRole, Text> = {
  directory: { cs: "adresářová služba (AD / LDAP / Kerberos)", en: "directory service (AD / LDAP / Kerberos)" },
  web: { cs: "webový server", en: "web server" },
  database: { cs: "databáze", en: "database" },
  mail: { cs: "poštovní server", en: "mail server" },
  dns: { cs: "DNS server", en: "DNS server" },
  file: { cs: "sdílení souborů", en: "file sharing" },
  container: { cs: "hostitel kontejnerů", en: "container host" },
  vpn: { cs: "VPN brána", en: "VPN gateway" },
  remote: { cs: "vzdálená správa (SSH / RDP)", en: "remote administration (SSH / RDP)" },
  monitoring: { cs: "monitoring / SIEM", en: "monitoring / SIEM" },
};

const PORTS: [HostServiceRole, number[], RegExp | null][] = [
  ["directory", [88, 389, 636, 3268, 3269], /^(slapd|krb5kdc|lsass)/i],
  ["web", [80, 443, 8080, 8443], /^(nginx|apache2|httpd|caddy|traefik|haproxy|w3wp|lighttpd)/i],
  ["database", [5432, 3306, 1433, 1521, 27017, 6379, 9042], /^(postgres|mysqld|mariadbd|sqlservr|oracle|tnslsnr|mongod|redis-server)/i],
  ["mail", [25, 465, 587, 993, 995, 143, 110], /^(master|postfix|exim|dovecot|sendmail|msexchange)/i],
  ["dns", [53], /^(named|unbound|dnsmasq|pdns|dns(\.exe)?$|systemd-resolve)/i],
  ["file", [2049, 139], /^(smbd|nfsd|rpc\.mountd)/i],
  ["vpn", [1194, 51820, 500, 4500, 1723], /^(openvpn|wireguard|charon|strongswan|ipsec)/i],
  ["remote", [22, 3389], null],
  ["monitoring", [1514, 1515, 9200, 5601, 514, 10050, 10051], /^(wazuh|ossec|elasticsearch|opensearch|zabbix|rsyslogd)/i],
];

const loopback = (a: string) => /^(127\.|::1$|\[::1\]|localhost)/.test(a);

/** Role serveru podle naslouchajících portů mimo loopback, procesů a kontejnerů (orientační). */
export function hostServiceRoles(inv: HostInventory): HostServiceRole[] {
  const out = new Set<HostServiceRole>();
  if (hostRole(inv) === "domain_controller") out.add("directory");
  const win = hostFamily(inv) === "windows";
  for (const l of inv.listening ?? []) {
    if (loopback(l.address)) continue;
    // systémová DNS cache systemd-resolved a 139/445 u Windows nejsou role serveru
    if (l.process && /^systemd-resolve/i.test(l.process)) continue;
    for (const [role, ports, proc] of PORTS) {
      if (win && role === "file" && l.port === 139) continue;
      if (ports.includes(l.port) || (proc && l.process && proc.test(l.process))) out.add(role);
    }
  }
  if ((inv.containers ?? []).length > 0) out.add("container");
  return HOST_SERVICE_ROLES.filter((r) => out.has(r));
}

/* ---------- vstup pro model ---------- */

export const HARDENING_ADVICE_MAX = 40;
export const HARDENING_ADVICE_EFFORTS = ["low", "medium", "high"] as const;
export type HardeningAdviceEffort = (typeof HARDENING_ADVICE_EFFORTS)[number];

export interface HardeningAdviceStep {
  title: string;
  /** ID kontrol CONTIX (ověřené proti nesplněným). */
  checks: string[];
  why: string;
  effort: HardeningAdviceEffort | null;
  /** Úkol vytvořený z kroku (na pokyn uživatele). */
  taskId?: string | null;
}

export interface HardeningAdviceDto {
  hostId: string;
  generatedAt: string;
  model: string;
  locale: string;
  profile: HardeningProfile;
  /** Nesplněné kontroly v době rozboru (pro upozornění, že se stav změnil). */
  failed: string[];
  summary: string;
  roleNotes: string[];
  steps: HardeningAdviceStep[];
  caveats: string;
  durationMs: number;
}

export interface HardeningAdviceView extends Omit<HardeningAdviceDto, "steps"> {
  steps: (HardeningAdviceStep & { task: { id: string; code: string; status: string } | null; open: number })[];
  /** Nesplněné kontroly, které rozbor ještě neznal (nové od rozboru). */
  newFailed: string[];
}

const yesNo = (b: boolean) => (b ? "ano" : "ne");

/**
 * Text pro model a mapa pseudonymů K1… → ID kontroly. Jen nesplněné kontroly (nejvýš 40) v pořadí podle kontextu.
 * Neposílá se: název serveru, IP, zjištěné hodnoty, název zóny ani aktiva.
 */
export function hardeningAdviceRequest(
  inv: HostInventory,
  results: HardeningResult[],
  cx: HardeningContextSummary,
  ctx: HardeningContext,
  profile: HardeningProfile,
  score: number | null,
): { text: string; refs: Map<string, string>; considered: number } {
  const refs = new Map<string, string>();
  const failed = new Set(results.filter((r) => r.status === "fail").map((r) => r.id));
  const order = cx.priorities.filter((p) => failed.has(p.id)).slice(0, HARDENING_ADVICE_MAX);
  const role = hostRole(inv);
  const svc = hostServiceRoles(inv);
  const lines = order.map((p, i) => {
    const ref = `K${i + 1}`;
    refs.set(ref, p.id);
    const ch = HARDENING_BY_ID.get(p.id);
    const atk = HARDENING_ATTACK[p.id];
    const kev = (atk?.cves ?? []).filter((c) => ctx.kev?.[c]).map((c) => `${c}${ctx.kev![c]!.ransomware ? " (KEV, ransomware)" : " (KEV)"}`);
    const anssi = anssiRefs(p.id).map((a) => `${a.id}/${a.level}`);
    return [
      ref,
      p.id,
      p.sev,
      ch?.title.cs ?? p.id,
      `očekává se: ${ch?.expect.cs ?? "—"}`,
      atk ? `útok: ${atk.t.join(", ")}` : "",
      kev.length ? `zneužíváno: ${kev.join(", ")}` : "",
      p.factor > 1 ? `kontext ×${p.factor}: ${p.reasons.map((r) => r.cs).join(", ")}` : "",
      anssi.length ? `ANSSI ${anssi.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join(" | ");
  });
  const text = [
    `Operační systém: ${inv.host.os ?? "neznámý"} (${hostFamily(inv)})`,
    `Role podle agenta: ${role === "domain_controller" ? "řadič domény" : role === "server" ? "server" : role === "workstation" ? "pracovní stanice" : "neuvedena"}`,
    `Služby serveru (podle portů a procesů): ${svc.length ? svc.map((r) => HOST_SERVICE_ROLE_LABELS[r].cs).join(", ") : "nezjištěny"}`,
    `Bezpečnostní zóna: ${ctx.zoneKind ?? "neuvedena"}; dostupný z internetu: ${yesNo(!!ctx.internetFacing)}; kritičnost aktiva: ${ctx.criticality ?? "neuvedena"}`,
    `Profil metodiky: ${HARDENING_PROFILE_LABELS[profile].cs}`,
    `Skóre hardeningu: ${score ?? "—"} %, v kontextu ${cx.score ?? "—"} %; nesplněno ${failed.size}, splněno ${results.filter((r) => r.status === "pass").length}`,
    `Nesplněné kontroly (${lines.length}${failed.size > lines.length ? ` z ${failed.size}` : ""}), řazené podle priority v kontextu:`,
    ...lines,
  ].join("\n");
  return { text, refs, considered: lines.length };
}

/* ---------- odpověď modelu ---------- */

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Parsuje JSON modelu; kroky jen s platnými odkazy K… (neznámé se zahodí, krok bez odkazu taky). */
export function parseHardeningAdvice(text: string, refs: Map<string, string>): Pick<HardeningAdviceDto, "summary" | "roleNotes" | "steps" | "caveats"> {
  const clean = text
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .replace(/```(?:json)?/gi, "")
    .trim();
  const a = clean.indexOf("{");
  const b = clean.lastIndexOf("}");
  let o: Record<string, unknown> = {};
  if (a >= 0 && b > a) {
    try {
      o = JSON.parse(clean.slice(a, b + 1)) as Record<string, unknown>;
    } catch {
      o = {};
    }
  }
  const used = new Set<string>();
  const steps: HardeningAdviceStep[] = [];
  for (const s of Array.isArray(o.steps) ? o.steps.slice(0, 20) : []) {
    if (!s || typeof s !== "object") continue;
    const x = s as Record<string, unknown>;
    const checks = [...new Set((Array.isArray(x.refs) ? x.refs : []).map((r) => (typeof r === "string" ? refs.get(r.trim().toUpperCase()) : undefined)).filter((r): r is string => !!r && !used.has(r)))];
    const title = str(x.title, 300);
    if (!checks.length || !title) continue;
    checks.forEach((c) => used.add(c));
    const effort = (HARDENING_ADVICE_EFFORTS as readonly string[]).includes(String(x.effort)) ? (x.effort as HardeningAdviceEffort) : null;
    steps.push({ title, checks, why: str(x.why, 1500), effort, taskId: null });
  }
  const summary = str(o.summary, 2000) || (steps.length ? "" : clean.slice(0, 1000));
  return {
    summary,
    roleNotes: (Array.isArray(o.roleNotes) ? o.roleNotes : []).map((n) => str(n, 600)).filter(Boolean).slice(0, 8),
    steps,
    caveats: str(o.caveats, 1000),
  };
}
