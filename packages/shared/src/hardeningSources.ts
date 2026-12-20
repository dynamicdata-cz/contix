import { HARDENING_CHECKS, summarizeHardening, type HardeningCheck, type HardeningSummary, type HostFamily } from "./hardening";

/* ============================================================
 * Metodiky u kontrol hardeningu (v1.193, ADR-280): ke každé kontrole ID z volně použitelných metodik.
 * - ANSSI-BP-028 v2.0 „Configuration recommendations of a GNU/Linux system“ (ANSSI, Licence Ouverte v2.0) –
 *   R-číslo a úroveň (minimal → intermediary → enhanced → high).
 * - DISA STIG (dílo vlády USA, volné dílo): Canonical Ubuntu 22.04 LTS V2R8, Canonical Ubuntu 24.04 LTS V1R6 (v1.208), Red Hat Enterprise Linux 9 V2R10,
 *   Microsoft Windows Server 2022 V2R11.
 * Linux: vazba kontrola → pravidla ComplianceAsCode (BSD-3-Clause, controls anssi / stig_ubuntu2204 / stig_rhel9,
 * stav 2026-12-14) → ID metodik. Windows: ID ze SCAP benchmarku DISA (NIWC, 2026-11-17).
 * Vazba = související požadavek; prahové hodnoty CONTIX se mohou lišit (např. STIG chce nejvýš 3 pokusy).
 * Kontrola bez vazby nemá v metodice odpovídající požadavek. Kontejnery a virtualizace KVM (v1.213) zatím bez vazby.
 * ============================================================ */

export interface HardeningSourceRefs {
  /** ANSSI-BP-028: "R31:minimal" */
  anssi?: string[];
  ubuntu2204?: string[];
  /** Ubuntu 24.04 LTS V1R6 (v1.208): odvozeno z vazby UBTU-22 → pravidla ComplianceAsCode → UBTU-24 (controls stig_ubuntu2404, 2026-12-18). */
  ubuntu2404?: string[];
  rhel9?: string[];
  ws2022?: string[];
}

export const HARDENING_SOURCES: Record<string, HardeningSourceRefs> = {
  "ssh.root_login": { anssi: ["R33:intermediary"], rhel9: ["RHEL-09-255045"] },
  "ssh.empty_passwords": { ubuntu2204: ["UBTU-22-255025"], ubuntu2404: ["UBTU-24-300031"], rhel9: ["RHEL-09-255040"] },
  "ssh.weak_ciphers": { ubuntu2204: ["UBTU-22-255050"], ubuntu2404: ["UBTU-24-100820"], rhel9: ["RHEL-09-255064", "RHEL-09-255065"] },
  "ssh.weak_macs": { ubuntu2204: ["UBTU-22-255055"], ubuntu2404: ["UBTU-24-100830"], rhel9: ["RHEL-09-255070", "RHEL-09-255075"] },
  "ssh.weak_kex": { ubuntu2204: ["UBTU-22-255060"], ubuntu2404: ["UBTU-24-100840"] },
  "ssh.idle_timeout": { ubuntu2204: ["UBTU-22-255030", "UBTU-22-255035"], ubuntu2404: ["UBTU-24-600000", "UBTU-24-600010"], rhel9: ["RHEL-09-255095", "RHEL-09-255100"] },
  "ssh.forwarding": { ubuntu2204: ["UBTU-22-255040"], ubuntu2404: ["UBTU-24-300022"], rhel9: ["RHEL-09-255155"] },
  "ssh.hostbased": { ubuntu2204: ["UBTU-22-255025"], ubuntu2404: ["UBTU-24-300031"], rhel9: ["RHEL-09-255085", "RHEL-09-255145"] },
  "ssh.log_level": { rhel9: ["RHEL-09-255030"] },
  "acc.empty_password": { ubuntu2204: ["UBTU-22-611060", "UBTU-22-611065"], ubuntu2404: ["UBTU-24-300027", "UBTU-24-300028"], rhel9: ["RHEL-09-611025", "RHEL-09-611155"] },
  "acc.uid0": { rhel9: ["RHEL-09-411100"] },
  "acc.sudo_nopasswd": { ubuntu2204: ["UBTU-22-432011"], ubuntu2404: ["UBTU-24-300020"], rhel9: ["RHEL-09-611085"] },
  "acc.password_policy": { anssi: ["R31:minimal", "R68:minimal"], ubuntu2204: ["UBTU-22-611035"], ubuntu2404: ["UBTU-24-400320"], rhel9: ["RHEL-09-611040", "RHEL-09-611045", "RHEL-09-611090"] },
  "acc.lockout": { anssi: ["R31:minimal"], ubuntu2204: ["UBTU-22-411045"], ubuntu2404: ["UBTU-24-200610"], rhel9: ["RHEL-09-411075", "RHEL-09-411090"] },
  "acc.password_age": { ubuntu2204: ["UBTU-22-411025", "UBTU-22-411030"], ubuntu2404: ["UBTU-24-400300", "UBTU-24-400310"], rhel9: ["RHEL-09-411010", "RHEL-09-611075"] },
  "acc.hash": { anssi: ["R68:minimal"], ubuntu2204: ["UBTU-22-611070"], ubuntu2404: ["UBTU-24-400400"], rhel9: ["RHEL-09-611140"] },
  "acc.umask": { anssi: ["R36:enhanced"], ubuntu2204: ["UBTU-22-412035"], ubuntu2404: ["UBTU-24-300030"], rhel9: ["RHEL-09-412065"] },
  "net.firewall": { ubuntu2204: ["UBTU-22-251015", "UBTU-22-251020"], ubuntu2404: ["UBTU-24-100310"], rhel9: ["RHEL-09-251015", "RHEL-09-251020"] },
  "net.ip_forward": { anssi: ["R12:intermediary"], rhel9: ["RHEL-09-253075"] },
  "net.redirects": { anssi: ["R12:intermediary"], rhel9: ["RHEL-09-253015", "RHEL-09-253040", "RHEL-09-253065", "RHEL-09-253070"] },
  "net.source_route": { anssi: ["R12:intermediary"], rhel9: ["RHEL-09-253020", "RHEL-09-253045"] },
  "net.rp_filter": { anssi: ["R12:intermediary"], rhel9: ["RHEL-09-253035", "RHEL-09-253050"] },
  "net.log_martians": { rhel9: ["RHEL-09-253025", "RHEL-09-253030"] },
  "net.syncookies": { anssi: ["R12:intermediary"], ubuntu2204: ["UBTU-22-253010"], ubuntu2404: ["UBTU-24-600190"], rhel9: ["RHEL-09-253010"] },
  "net.icmp": { anssi: ["R12:intermediary"], rhel9: ["RHEL-09-253055", "RHEL-09-253060"] },
  "net.ipv6_ra": { rhel9: ["RHEL-09-254010", "RHEL-09-254030"] },
  "net.risky_modules": { rhel9: ["RHEL-09-213060", "RHEL-09-213065"] },
  "kernel.aslr": { anssi: ["R9:intermediary"], ubuntu2204: ["UBTU-22-213020"], ubuntu2404: ["UBTU-24-700310"], rhel9: ["RHEL-09-213070"] },
  "kernel.ptrace": { anssi: ["R11:intermediary"], rhel9: ["RHEL-09-213080"] },
  "kernel.info_leak": { anssi: ["R9:intermediary"], ubuntu2204: ["UBTU-22-213010"], ubuntu2404: ["UBTU-24-600140"], rhel9: ["RHEL-09-213010", "RHEL-09-213025"] },
  "kernel.bpf": { anssi: ["R9:intermediary"], rhel9: ["RHEL-09-213075"] },
  "kernel.links": { anssi: ["R14:intermediary"], rhel9: ["RHEL-09-213030", "RHEL-09-213035"] },
  "kernel.core_dumps": { anssi: ["R14:intermediary"], rhel9: ["RHEL-09-213090", "RHEL-09-213095"] },
  "fs.tmp": { anssi: ["R28:intermediary"], rhel9: ["RHEL-09-231015", "RHEL-09-231125", "RHEL-09-231130", "RHEL-09-231135"] },
  "fs.dev_shm": { rhel9: ["RHEL-09-231110", "RHEL-09-231115", "RHEL-09-231120"] },
  "fs.var_tmp": { anssi: ["R28:intermediary"], rhel9: ["RHEL-09-231035", "RHEL-09-231175", "RHEL-09-231180", "RHEL-09-231185"] },
  "fs.var_log": { anssi: ["R28:intermediary", "R71:enhanced"], rhel9: ["RHEL-09-231025", "RHEL-09-231030"] },
  "fs.perm_accounts": { anssi: ["R50:intermediary"], rhel9: ["RHEL-09-232055", "RHEL-09-232065", "RHEL-09-232075", "RHEL-09-232150", "RHEL-09-232270"] },
  "fs.perm_config": { anssi: ["R29:enhanced", "R50:intermediary"], rhel9: ["RHEL-09-232230", "RHEL-09-255115"] },
  "svc.risky": { anssi: ["R62:minimal"], ubuntu2204: ["UBTU-22-215030", "UBTU-22-215035"], ubuntu2404: ["UBTU-24-100030", "UBTU-24-100040"], rhel9: ["RHEL-09-215015", "RHEL-09-215040", "RHEL-09-215060"] },
  "svc.timesync": { anssi: ["R71:enhanced"], rhel9: ["RHEL-09-252015", "RHEL-09-252020"] },
  "log.auditd": { anssi: ["R33:intermediary", "R73:enhanced"], ubuntu2204: ["UBTU-22-653010", "UBTU-22-653015"], ubuntu2404: ["UBTU-24-100400", "UBTU-24-100410"], rhel9: ["RHEL-09-653010", "RHEL-09-653015"] },
  "log.central": { anssi: ["R71:enhanced"], ubuntu2204: ["UBTU-22-653020"], ubuntu2404: ["UBTU-24-100450"], rhel9: ["RHEL-09-652055"] },
  "upd.security": { anssi: ["R61:minimal"], rhel9: ["RHEL-09-211015"] },
  "upd.auto": { anssi: ["R61:minimal"] },
  "mac.enabled": { anssi: ["R37:enhanced", "R45:enhanced", "R79:intermediary"], ubuntu2204: ["UBTU-22-431015"], ubuntu2404: ["UBTU-24-100510"], rhel9: ["RHEL-09-431010"] },
  "mac.complain": { anssi: ["R45:enhanced"] },
  "boot.password": { anssi: ["R5:intermediary"], ubuntu2204: ["UBTU-22-212010"], ubuntu2404: ["UBTU-24-102000"], rhel9: ["RHEL-09-212010"] },
  "boot.usb_storage": { ubuntu2204: ["UBTU-22-291010"], ubuntu2404: ["UBTU-24-300039"], rhel9: ["RHEL-09-291010"] },
  "boot.fs_modules": { rhel9: ["RHEL-09-231195"] },
  "win.pw_min_len": { ws2022: ["WN22-AC-000070"] },
  "win.pw_history": { ws2022: ["WN22-AC-000040"] },
  "win.pw_max_age": { ws2022: ["WN22-AC-000050"] },
  "win.lockout": { ws2022: ["WN22-AC-000020"] },
  "win.lockout_duration": { ws2022: ["WN22-AC-000010"] },
  "win.guest": { ws2022: ["WN22-SO-000010"] },
  "win.admin_account": { ws2022: ["WN22-SO-000030"] },
  "win.no_password_required": { ws2022: ["WN22-00-000200"] },
  "win.uac": { ws2022: ["WN22-SO-000440"] },
  "win.uac_prompt": { ws2022: ["WN22-SO-000400"] },
  "win.wdigest": { ws2022: ["WN22-CC-000020"] },
  "win.lm_hash": { ws2022: ["WN22-SO-000300"] },
  "win.ntlm": { ws2022: ["WN22-SO-000310"] },
  "win.anonymous": { ws2022: ["WN22-SO-000220", "WN22-SO-000230", "WN22-SO-000240"] },
  "win.firewall": { ws2022: ["WN22-00-000280"] },
  "win.smb1": { ws2022: ["WN22-00-000380", "WN22-00-000390", "WN22-00-000400"] },
  "win.smb_signing": { ws2022: ["WN22-SO-000160", "WN22-SO-000190"] },
  "win.rdp_encryption": { ws2022: ["WN22-CC-000380"] },
  "win.defender": { ws2022: ["WN22-00-000110"] },
  "win.risky_services": { ws2022: ["WN22-00-000330"] },
  "win.audit_logon": { ws2022: ["WN22-AU-000190", "WN22-AU-000200", "WN22-AU-000160"] },
  "win.audit_credential": { ws2022: ["WN22-AU-000070", "WN22-AU-000080"] },
  "win.audit_accounts": { ws2022: ["WN22-AU-000110", "WN22-AU-000100"] },
  "win.audit_policy_change": { ws2022: ["WN22-AU-000260", "WN22-AU-000280"] },
  "win.audit_privilege": { ws2022: ["WN22-AU-000300", "WN22-AU-000310", "WN22-AU-000210"] },
  "win.audit_process": { ws2022: ["WN22-AU-000140"] },
  "win.audit_system": { ws2022: ["WN22-AU-000360", "WN22-AU-000370", "WN22-AU-000380"] },
  "win.security_log_size": { ws2022: ["WN22-CC-000280"] },
  "win.ps_logging": { ws2022: ["WN22-CC-000460"] },
  "win.secure_boot": { ws2022: ["WN22-00-000470"] },
};

/** Názvy doporučení ANSSI-BP-028 v2.0 (anglický název z ANSSI). */
export const ANSSI_TITLES: Record<string, string> = {
  R5: "Boot loader password",
  R9: "Kernel configuration options",
  R11: "Yama module sysctl configuration",
  R12: "IPv4 configuration options",
  R14: "File system configuration options",
  R28: "Partitioning type",
  R29: "Access Restrictions on /boot",
  R31: "User password strength",
  R33: "Use of dedicated administration accounts",
  R36: "Changing the default value of UMASK",
  R37: "Using access control features",
  R45: "Enable AppArmor security profiles",
  R50: "Rights to access sensitive files and directories",
  R61: "Regular updates",
  R62: "Minimization of installed services",
  R68: "Protecting stored passwords",
  R71: "Implement a logging system",
  R73: "Logging activity by auditd",
  R79: "Hardening and monitoring of exposed services",
};

export const HARDENING_SOURCE_INFO = {
  anssi: { name: "ANSSI-BP-028 v2.0", url: "https://cyber.gouv.fr/sites/default/files/document/linux_configuration-en-v2.pdf" },
  ubuntu2204: { name: "DISA STIG Ubuntu 22.04 LTS V2R8", url: "https://public.cyber.mil/stigs/downloads/" },
  ubuntu2404: { name: "DISA STIG Ubuntu 24.04 LTS V1R6", url: "https://public.cyber.mil/stigs/downloads/" },
  rhel9: { name: "DISA STIG RHEL 9 V2R10", url: "https://public.cyber.mil/stigs/downloads/" },
  ws2022: { name: "DISA STIG Windows Server 2022 V2R11", url: "https://public.cyber.mil/stigs/downloads/" },
} as const;

export const ANSSI_LEVELS = ["minimal", "intermediary", "enhanced", "high"] as const;
export type AnssiLevel = (typeof ANSSI_LEVELS)[number];

/** Profily pro výběr kontrol v detailu serveru. */
export const HARDENING_PROFILES = ["all", "anssi_minimal", "anssi_intermediary", "anssi_enhanced", "stig"] as const;
export type HardeningProfile = (typeof HARDENING_PROFILES)[number];

export const HARDENING_PROFILE_LABELS: Record<HardeningProfile, { cs: string; en: string }> = {
  all: { cs: "Všechny kontroly CONTIX", en: "All CONTIX checks" },
  anssi_minimal: { cs: "ANSSI BP-028 – minimal", en: "ANSSI BP-028 – minimal" },
  anssi_intermediary: { cs: "ANSSI BP-028 – intermediary", en: "ANSSI BP-028 – intermediary" },
  anssi_enhanced: { cs: "ANSSI BP-028 – enhanced", en: "ANSSI BP-028 – enhanced" },
  stig: { cs: "DISA STIG", en: "DISA STIG" },
};

/** Parsované odkazy ANSSI: [{ id: "R31", level: "minimal" }]. */
export const anssiRefs = (checkId: string): { id: string; level: AnssiLevel }[] =>
  (HARDENING_SOURCES[checkId]?.anssi ?? []).map((s) => {
    const [id, level] = s.split(":");
    return { id: id!, level: level as AnssiLevel };
  });

/**
 * Verze STIG podle serveru: Windows → Windows Server 2022; Ubuntu 24.04 a novější → Ubuntu 24.04 (v1.208), ostatní Ubuntu
 * a Debian → Ubuntu 22.04; RHEL a odvozené → RHEL 9; jinak oba Linuxové.
 */
export const stigKeysFor = (family: HostFamily, os?: string | null): ("ubuntu2204" | "ubuntu2404" | "rhel9" | "ws2022")[] => {
  if (family === "windows") return ["ws2022"];
  const o = (os ?? "").toLowerCase();
  const ub = /ubuntu\s+(\d+)\./.exec(o);
  if (ub && Number(ub[1]) >= 24) return ["ubuntu2404"];
  if (/ubuntu|debian/.test(o)) return ["ubuntu2204"];
  if (/red hat|rhel|rocky|alma|centos|oracle linux|fedora/.test(o)) return ["rhel9"];
  return ["ubuntu2204", "rhel9"];
};

/** Patří kontrola do profilu? STIG: má ID pro rodinu OS serveru; ANSSI: má doporučení do zvolené úrovně (jen Linux). */
export function inHardeningProfile(check: Pick<HardeningCheck, "id" | "os">, profile: HardeningProfile, os?: string | null): boolean {
  if (profile === "all") return true;
  const family: HostFamily = check.os === "windows" ? "windows" : "linux";
  if (profile === "stig") {
    const s = HARDENING_SOURCES[check.id];
    return !!s && stigKeysFor(family, os).some((k) => (s[k]?.length ?? 0) > 0);
  }
  const max = ANSSI_LEVELS.indexOf(profile.replace("anssi_", "") as AnssiLevel);
  return anssiRefs(check.id).some((r) => ANSSI_LEVELS.indexOf(r.level) <= max);
}

/** Výsledky a skóre jen pro kontroly zvoleného profilu. */
export function hardeningForProfile(summary: HardeningSummary, profile: HardeningProfile, os?: string | null): HardeningSummary {
  if (profile === "all") return summary;
  const byId = new Map(HARDENING_CHECKS.map((c) => [c.id, c]));
  return summarizeHardening(summary.results.filter((r) => {
    const c = byId.get(r.id);
    return !!c && inHardeningProfile(c, profile, os);
  }));
}
