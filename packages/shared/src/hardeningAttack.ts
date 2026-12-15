import { HARDENING_BY_ID, type HardeningCategory, type HardeningResult, type HardeningSeverity } from "./hardening";
import type { HostInventory } from "./hostInventory";
import { ZONE_KIND_LABELS, type ZoneKind } from "./zones";

/* ============================================================
 * Útoky a kontext k hardeningu (v1.191, ADR-278):
 *  – ke kontrole techniky MITRE ATT&CK (jak se nesplnění zneužívá) a případně CVE, u kterých CONTIX z katalogu
 *    CISA KEV ukáže, zda jsou zneužívané ve světě a ransomwarem;
 *  – kontextová váha nesplněné kontroly podle zóny, dostupnosti z internetu, kritičnosti aktiva, role serveru
 *    a KEV → kontextové skóre a pořadí oprav. Základní skóre (evaluateHardening) se nemění.
 * ATT&CK® © The MITRE Corporation (ATT&CK Terms of Use). Mapování kontrol na techniky je návrh CONTIXu.
 * ============================================================ */

interface Text {
  cs: string;
  en: string;
}
const t = (cs: string, en: string): Text => ({ cs, en });

/** Názvy technik ATT&CK Enterprise použitých v mapování (anglicky, jak je uvádí MITRE). */
export const ATTACK_TECHNIQUE_NAMES: Record<string, string> = {
  T1003: "OS Credential Dumping",
  "T1003.001": "OS Credential Dumping: LSASS Memory",
  "T1003.002": "OS Credential Dumping: Security Account Manager",
  "T1003.008": "OS Credential Dumping: /etc/passwd and /etc/shadow",
  T1021: "Remote Services",
  "T1021.001": "Remote Services: Remote Desktop Protocol",
  "T1021.002": "Remote Services: SMB/Windows Admin Shares",
  "T1021.004": "Remote Services: SSH",
  T1040: "Network Sniffing",
  "T1053.003": "Scheduled Task/Job: Cron",
  "T1055.008": "Process Injection: Ptrace System Calls",
  "T1059.001": "Command and Scripting Interpreter: PowerShell",
  T1068: "Exploitation for Privilege Escalation",
  "T1070.001": "Indicator Removal: Clear Windows Event Logs",
  T1078: "Valid Accounts",
  "T1078.001": "Valid Accounts: Default Accounts",
  "T1078.003": "Valid Accounts: Local Accounts",
  "T1087.002": "Account Discovery: Domain Account",
  T1091: "Replication Through Removable Media",
  "T1098.004": "Account Manipulation: SSH Authorized Keys",
  T1110: "Brute Force",
  "T1110.001": "Brute Force: Password Guessing",
  "T1110.002": "Brute Force: Password Cracking",
  "T1110.003": "Brute Force: Password Spraying",
  T1135: "Network Share Discovery",
  T1210: "Exploitation of Remote Services",
  "T1542.003": "Pre-OS Boot: Bootkit",
  "T1548.002": "Abuse Elevation Control Mechanism: Bypass User Account Control",
  "T1548.003": "Abuse Elevation Control Mechanism: Sudo and Sudo Caching",
  "T1550.002": "Use Alternate Authentication Material: Pass the Hash",
  T1557: "Adversary-in-the-Middle",
  "T1557.001": "Adversary-in-the-Middle: LLMNR/NBT-NS Poisoning and SMB Relay",
  "T1562.001": "Impair Defenses: Disable or Modify Tools",
  "T1562.002": "Impair Defenses: Disable Windows Event Logging",
  "T1562.012": "Impair Defenses: Disable or Modify Linux Audit System",
  T1610: "Deploy Container",
  T1611: "Escape to Host",
};

/** Odkaz na techniku v ATT&CK (T1003.001 → /techniques/T1003/001/). */
export const attackTechniqueUrl = (id: string) => `https://attack.mitre.org/techniques/${id.replace(".", "/")}/`;

export interface HardeningAttack {
  /** Techniky ATT&CK, které nesplnění usnadní. */
  t: string[];
  /** Zranitelnosti, proti kterým kontrola chrání (CONTIX k nim ukáže stav v CISA KEV). */
  cves?: string[];
  /** Jak se to zneužívá v praxi (krátce). */
  how: Text;
}

export const HARDENING_ATTACK: Record<string, HardeningAttack> = {
  /* ----- Windows ----- */
  "win.pw_min_len": { t: ["T1110.001", "T1110.002", "T1110.003"], how: t("Krátká hesla se hádají po síti (password spraying) nebo prolomí z odcizených hashů.", "Short passwords are guessed over the network (password spraying) or cracked from stolen hashes.") },
  "win.pw_history": { t: ["T1110"], how: t("Uživatel se vrací ke starému, možná uniklému heslu.", "Users go back to an old, possibly leaked password.") },
  "win.pw_max_age": { t: ["T1078"], how: t("Uniklé heslo zůstává platné neomezeně dlouho.", "A leaked password stays valid indefinitely.") },
  "win.lockout": { t: ["T1110.001", "T1110.003"], how: t("Bez uzamčení lze hesla hádat bez omezení – častý první krok útoků na RDP a SMB.", "Without lockout passwords can be guessed without limit – a common first step of RDP and SMB attacks.") },
  "win.lockout_duration": { t: ["T1110.001"], how: t("Krátké uzamčení hádání hesel jen zpomalí.", "A short lockout only slows down password guessing.") },
  "win.guest": { t: ["T1078.001"], how: t("Výchozí účet umožní přístup bez osobního účtu.", "A default account allows access without a personal account.") },
  "win.admin_account": { t: ["T1078.001", "T1110.001"], how: t("Útočník zná název i SID vestavěného správce a hádá jen heslo.", "The attacker knows the name and SID of the built-in admin and only guesses the password.") },
  "win.no_password_required": { t: ["T1078.003"], how: t("Účet bez povinného hesla může mít prázdné heslo.", "An account without a required password may have an empty password.") },
  "win.uac": { t: ["T1548.002"], how: t("Bez UAC škodlivý kód spuštěný správcem rovnou dostane plná práva.", "Without UAC malicious code run by an admin gets full rights immediately.") },
  "win.uac_prompt": { t: ["T1548.002"], how: t("Slabší výzva UAC usnadní obejití UAC.", "A weaker UAC prompt makes UAC bypass easier.") },
  "win.lsa_ppl": { t: ["T1003.001"], how: t("Bez ochrany LSA nástroje jako Mimikatz čtou hesla a hashe z paměti – běžný krok ransomwarových útoků.", "Without LSA protection tools such as Mimikatz read passwords and hashes from memory – a routine step of ransomware attacks.") },
  "win.wdigest": { t: ["T1003.001"], how: t("Se zapnutým WDigest jsou v paměti hesla v čitelné podobě – Mimikatz je přečte.", "With WDigest enabled cleartext passwords are in memory – Mimikatz reads them.") },
  "win.lm_hash": { t: ["T1003.002", "T1110.002"], how: t("LM hash z odcizené databáze SAM se prolomí během minut.", "An LM hash from a stolen SAM database is cracked within minutes.") },
  "win.ntlm": { t: ["T1557.001", "T1550.002", "T1110.002"], how: t("Odpovědi NTLMv1 jde zachytit (Responder) a prolomit nebo přeposlat (relay, pass-the-hash).", "NTLMv1 responses can be captured (Responder) and cracked or relayed (relay, pass-the-hash).") },
  "win.anonymous": { t: ["T1087.002", "T1135"], how: t("Anonymní výčet prozradí účty a sdílení – podklad pro password spraying.", "Anonymous enumeration reveals accounts and shares – input for password spraying.") },
  "win.firewall": { t: ["T1210", "T1021"], how: t("Bez firewallu jsou všechny služby dostupné pro šíření v síti (lateral movement).", "Without a firewall all services are reachable for lateral movement.") },
  "win.firewall_inbound": { t: ["T1210"], how: t("Nová služba je hned dostupná ze sítě.", "A new service is immediately reachable from the network.") },
  "win.smb1": { t: ["T1210", "T1021.002"], cves: ["CVE-2017-0144", "CVE-2017-0145"], how: t("SMBv1 zneužívá EternalBlue – šíření WannaCry a NotPetya.", "SMBv1 is exploited by EternalBlue – the WannaCry and NotPetya spread.") },
  "win.smb_signing": { t: ["T1557.001"], how: t("Bez podpisu SMB lze zachycené přihlášení přeposlat na jiný server (NTLM relay).", "Without SMB signing a captured logon can be relayed to another server (NTLM relay).") },
  "win.rdp_nla": { t: ["T1021.001", "T1110.001"], cves: ["CVE-2019-0708"], how: t("Bez NLA je přihlašovací obrazovka RDP dostupná bez ověření – hádání hesel a zranitelnosti typu BlueKeep.", "Without NLA the RDP logon screen is reachable unauthenticated – password guessing and BlueKeep-type vulnerabilities.") },
  "win.rdp_encryption": { t: ["T1557", "T1040"], how: t("RDP bez TLS neověří server – útočník uprostřed odchytí relaci.", "RDP without TLS does not authenticate the server – a man in the middle intercepts the session.") },
  "win.llmnr": { t: ["T1557.001"], how: t("Podvržené odpovědi LLMNR (Responder) donutí počítač poslat útočníkovi hash hesla.", "Spoofed LLMNR responses (Responder) make the computer send its password hash to the attacker.") },
  "win.defender": { t: ["T1562.001"], how: t("Vypnutá ochrana je typický krok útočníka před spuštěním ransomwaru.", "Disabled protection is a typical attacker step before running ransomware.") },
  "win.defender_signatures": { t: ["T1562.001"], how: t("Bez aktuálních signatur projde známý škodlivý kód.", "Without current signatures known malware gets through.") },
  "win.defender_exclusions": { t: ["T1562.001"], how: t("Útočníci ukládají nástroje do složek s výjimkou z kontroly.", "Attackers store their tools in folders excluded from scanning.") },
  "win.security_agent": { t: ["T1562.001"], how: t("Bez agenta detekce útok projde bez upozornění.", "Without a detection agent an attack goes unnoticed.") },
  "win.risky_services": { t: ["T1210", "T1021"], cves: ["CVE-2021-34527"], how: t("Nepotřebné služby jsou další cíl – tisková fronta je zranitelná PrintNightmare.", "Unneeded services are another target – the Print Spooler is vulnerable to PrintNightmare.") },
  "win.audit_logon": { t: ["T1562.002", "T1110"], how: t("Bez auditu přihlášení nejde odhalit hádání hesel ani zneužitý účet.", "Without logon auditing password guessing and a misused account cannot be detected.") },
  "win.audit_credential": { t: ["T1562.002", "T1110"], how: t("Bez auditu ověřování nejsou vidět útoky na hesla z jiných počítačů.", "Without validation auditing password attacks from other computers stay invisible.") },
  "win.audit_accounts": { t: ["T1562.002", "T1078"], how: t("Nový účet nebo člen skupiny Administrators přidaný útočníkem nezanechá stopu.", "A new account or Administrators member added by an attacker leaves no trace.") },
  "win.audit_policy_change": { t: ["T1562.002"], how: t("Útočník vypne audit a změna nebude zaznamenaná.", "The attacker disables auditing and the change is not recorded.") },
  "win.audit_privilege": { t: ["T1562.002"], how: t("Zneužití oprávnění správce zůstane bez záznamu.", "Abuse of admin privileges stays unrecorded.") },
  "win.audit_process": { t: ["T1562.002"], how: t("Bez záznamu spuštěných procesů nejde zpětně zjistit, co útočník spustil.", "Without process records nobody can tell afterwards what the attacker ran.") },
  "win.audit_system": { t: ["T1562.002", "T1070.001"], how: t("Instalace služby nebo smazání logu útočníkem nezanechá stopu.", "An attacker installing a service or clearing logs leaves no trace.") },
  "win.security_log_size": { t: ["T1070.001"], how: t("Malý log se rychle přepíše – záznamy z doby útoku chybí.", "A small log is overwritten quickly – records from the time of the attack are missing.") },
  "win.ps_logging": { t: ["T1059.001"], how: t("Útoky běžně používají PowerShell; bez záznamu skriptů nejsou vidět.", "Attacks commonly use PowerShell; without script logging they are invisible.") },
  "win.upd_auto": { t: ["T1210", "T1068"], how: t("Neopravené zranitelnosti jsou nejčastější vstupní bod.", "Unpatched vulnerabilities are the most common entry point.") },
  "win.upd_reboot": { t: ["T1210", "T1068"], how: t("Nainstalovaná oprava neplatí, dokud se počítač nerestartuje.", "An installed fix does not apply until the computer reboots.") },
  "win.secure_boot": { t: ["T1542.003"], how: t("Bez Secure Boot se spustí upravený zavaděč (bootkit).", "Without Secure Boot a tampered boot loader (bootkit) starts.") },
  /* ----- Linux (hlavní kontroly) ----- */
  "ssh.root_login": { t: ["T1021.004", "T1110.001"], how: t("Účet root je hlavní cíl hádání hesel přes SSH.", "The root account is the main target of SSH password guessing.") },
  "ssh.password_auth": { t: ["T1021.004", "T1110.001", "T1110.003"], how: t("Přihlášení heslem přes SSH je cílem botnetů, které hádají hesla nepřetržitě.", "SSH password login is targeted by botnets that guess passwords continuously.") },
  "ssh.empty_passwords": { t: ["T1078.003"], how: t("Účet bez hesla se přihlásí bez ověření.", "An account without a password logs in without authentication.") },
  "ssh.weak_ciphers": { t: ["T1557", "T1040"], how: t("Slabé šifry usnadní odposlech nebo podvržení relace.", "Weak ciphers make interception or session tampering easier.") },
  "acc.empty_password": { t: ["T1078.003"], how: t("Účet bez hesla se přihlásí bez ověření.", "An account without a password logs in without authentication.") },
  "acc.sudo_nopasswd": { t: ["T1548.003"], how: t("Kdo převezme účet, získá root bez dalšího ověření.", "Whoever takes over the account gets root without further authentication.") },
  "acc.hash": { t: ["T1003.008", "T1110.002"], how: t("Slabý hash hesel z /etc/shadow se prolomí rychleji.", "A weak password hash from /etc/shadow is cracked faster.") },
  "fs.perm_accounts": { t: ["T1003.008"], how: t("Čitelný /etc/shadow umožní offline prolomení hesel.", "A readable /etc/shadow allows offline password cracking.") },
  "net.firewall": { t: ["T1210", "T1021"], how: t("Bez firewallu jsou dostupné i služby určené jen pro localhost nebo správu.", "Without a firewall even services meant only for localhost or management are reachable.") },
  "svc.security_agent": { t: ["T1562.001"], how: t("Bez agenta detekce útok projde bez upozornění.", "Without a detection agent an attack goes unnoticed.") },
  "log.auditd": { t: ["T1562.012"], how: t("Bez auditd nejde zpětně zjistit, co útočník na serveru dělal.", "Without auditd nobody can tell afterwards what the attacker did on the server.") },
  "upd.security": { t: ["T1210", "T1068"], how: t("Neopravené zranitelnosti jsou nejčastější vstupní bod.", "Unpatched vulnerabilities are the most common entry point.") },
  "kernel.ptrace": { t: ["T1055.008"], how: t("Neomezený ptrace umožní číst paměť jiných procesů včetně hesel.", "Unrestricted ptrace allows reading other processes' memory, passwords included.") },
  "boot.usb_storage": { t: ["T1091"], how: t("Vložené USB médium může přenést škodlivý kód nebo odnést data.", "A plugged-in USB medium can bring malware or carry data away.") },
  "ctr.privileged": { t: ["T1611"], how: t("Privilegovaný kontejner snadno unikne na hostitele.", "A privileged container easily escapes to the host.") },
  "ctr.engine_socket": { t: ["T1611", "T1610"], how: t("Přístup k soketu Dockeru = root na hostiteli.", "Access to the Docker socket means root on the host.") },
  "ctr.tcp_socket": { t: ["T1610"], how: t("API Dockeru po síti bez TLS dovolí komukoli spustit kontejner – zneužívají ho kryptominery.", "The Docker API over the network without TLS lets anyone run a container – abused by cryptominers.") },
};

/* ---------- kontext ---------- */

export type HostRole = "domain_controller" | "server" | "workstation";
export interface HardeningContext {
  zoneKind?: ZoneKind | string | null;
  zoneName?: string | null;
  internetFacing?: boolean;
  criticality?: "low" | "medium" | "high" | "critical" | string | null;
  role?: HostRole | null;
  /** CVE z mapování, které jsou v katalogu CISA KEV (true = i ransomware). */
  kev?: Record<string, { ransomware: boolean }>;
}

export const SEV_WEIGHT: Record<HardeningSeverity, number> = { high: 3, medium: 2, low: 1 };

/** Kontroly vzdáleného přístupu a síťové expozice (víc váží v DMZ / u serveru dostupného z internetu). */
const EXPOSURE_CHECKS = new Set(["win.rdp_nla", "win.rdp_encryption", "win.smb1", "win.smb_signing", "win.lockout", "win.firewall", "win.firewall_inbound", "win.risky_services", "win.upd_auto", "win.upd_reboot", "ssh.root_login", "ssh.password_auth", "ssh.weak_ciphers", "upd.security", "ctr.tcp_socket"]);
/** Kontroly krádeže a zneužití přihlašovacích údajů (víc váží na řadiči domény a v zóně správy). */
const CREDENTIAL_CHECKS = new Set(["win.lsa_ppl", "win.wdigest", "win.lm_hash", "win.ntlm", "win.anonymous", "win.smb_signing", "win.llmnr", "win.pw_min_len", "win.lockout", "win.admin_account", "win.no_password_required", "win.audit_logon", "win.audit_credential", "win.audit_accounts", "acc.hash", "fs.perm_accounts", "acc.sudo_nopasswd"]);
const OT_CATEGORIES = new Set<HardeningCategory>(["network", "services", "updates"]);

export interface ContextFactor {
  factor: number;
  /** Důvody navýšení (krátce, česky / anglicky). */
  reasons: Text[];
}

/** Kontextová váha nesplněné kontroly (1 = bez navýšení, nejvýš 4). */
export function hardeningContextFactor(checkId: string, ctx: HardeningContext): ContextFactor {
  const ch = HARDENING_BY_ID.get(checkId);
  const reasons: Text[] = [];
  let f = 1;
  const zone = (ctx.zoneKind ?? "").toLowerCase();
  const exposed = ctx.internetFacing || zone === "dmz" || zone === "internet";
  if (exposed && EXPOSURE_CHECKS.has(checkId)) {
    f *= 2;
    reasons.push(ctx.internetFacing ? t("dostupný z internetu", "internet-facing") : t(`zóna ${zone.toUpperCase()}`, `${zone.toUpperCase()} zone`));
  }
  if (ctx.role === "domain_controller" && CREDENTIAL_CHECKS.has(checkId)) {
    f *= 2;
    reasons.push(t("řadič domény – kompromitace = celá doména", "domain controller – compromise = the whole domain"));
  } else if (zone === "management" && CREDENTIAL_CHECKS.has(checkId)) {
    f *= 1.5;
    reasons.push(t("zóna správy", "management zone"));
  }
  if (zone === "ot" && ch && OT_CATEGORIES.has(ch.cat)) {
    f *= 1.5;
    reasons.push(t("OT zóna", "OT zone"));
  }
  if (ctx.criticality === "critical" || ctx.criticality === "high") {
    f *= ctx.criticality === "critical" ? 1.5 : 1.25;
    reasons.push(t(ctx.criticality === "critical" ? "kritické aktivum" : "vysoká kritičnost aktiva", ctx.criticality === "critical" ? "critical asset" : "high asset criticality"));
  }
  const exploited = (HARDENING_ATTACK[checkId]?.cves ?? []).filter((c) => ctx.kev?.[c]);
  if (exploited.length) {
    const ransom = exploited.some((c) => ctx.kev![c]!.ransomware);
    f *= ransom ? 2 : 1.5;
    reasons.push(ransom ? t("zneužíváno ransomwarem (CISA KEV)", "used by ransomware (CISA KEV)") : t("zneužíváno ve světě (CISA KEV)", "exploited in the wild (CISA KEV)"));
  }
  return { factor: Math.min(4, Math.round(f * 100) / 100), reasons };
}

export interface HardeningContextSummary {
  /** Skóre vážené závažností × kontextem (null = nic ověřitelného). */
  score: number | null;
  /** Nesplněné kontroly podle priority opravy (závažnost × kontext), nejvyšší první. */
  priorities: { id: string; sev: HardeningSeverity; weight: number; factor: number; reasons: Text[]; actual: string | null }[];
  /** Popis kontextu (zóna, role, internet, kritičnost). */
  context: Text[];
}

/** Role serveru z faktů agenta (os.role) – jen Windows hlásí řadič domény. */
export const hostRole = (inv: HostInventory): HostRole | null => {
  const r = inv.hardening?.["os.role"];
  return r === "domain_controller" || r === "server" || r === "workstation" ? r : null;
};

/** Kontextové skóre a pořadí oprav z výsledků hardeningu. */
export function hardeningInContext(results: HardeningResult[], ctx: HardeningContext): HardeningContextSummary {
  let got = 0;
  let max = 0;
  const priorities: HardeningContextSummary["priorities"] = [];
  for (const r of results) {
    if (r.status === "na") continue;
    const { factor, reasons } = r.status === "fail" ? hardeningContextFactor(r.id, ctx) : { factor: 1, reasons: [] };
    const w = SEV_WEIGHT[r.sev] * factor;
    max += w;
    if (r.status === "pass") got += w;
    else priorities.push({ id: r.id, sev: r.sev, weight: Math.round(w * 100) / 100, factor, reasons, actual: r.actual });
  }
  priorities.sort((a, b) => b.weight - a.weight || SEV_WEIGHT[b.sev] - SEV_WEIGHT[a.sev] || a.id.localeCompare(b.id));
  const context: Text[] = [];
  const kind = (ctx.zoneKind ?? "") as ZoneKind;
  if (ctx.zoneName || ctx.zoneKind) context.push(t(`zóna ${ctx.zoneName ?? ZONE_KIND_LABELS[kind] ?? ctx.zoneKind}`, `zone ${ctx.zoneName ?? ZONE_KIND_EN[kind] ?? ctx.zoneKind}`));
  if (ctx.internetFacing) context.push(t("dostupný z internetu", "internet-facing"));
  if (ctx.role === "domain_controller") context.push(t("řadič domény", "domain controller"));
  // kritičnost aktiva česky (v1.195 – dřív „kritičnost medium“)
  if (ctx.criticality) context.push(t(`kritičnost ${CRIT_CS[ctx.criticality] ?? ctx.criticality}`, `criticality ${ctx.criticality}`));
  return { score: max ? Math.round((got / max) * 100) : null, priorities, context };
}

const CRIT_CS: Record<string, string> = { low: "nízká", medium: "střední", high: "vysoká", critical: "kritická" };
const ZONE_KIND_EN: Record<string, string> = { internet: "Internet", dmz: "DMZ", guest: "Guests", user: "Users", server: "Servers", management: "Management", ot: "OT / industrial control", custom: "Custom" };

/** CVE ze všech mapování (pro dotaz na KEV). */
export const hardeningAttackCves = (): string[] => [...new Set(Object.values(HARDENING_ATTACK).flatMap((a) => a.cves ?? []))];
