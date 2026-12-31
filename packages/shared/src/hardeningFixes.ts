/* ============================================================
 * Připravené postupy opravy hardeningu (v1.245, ADR-317) – H2 z návrhu „AI v hardeningu“.
 * Ke kontrolám katalogu pevné šablony (ne generované AI): pro Linux konfigurační soubor, příkazy a úloha
 * Ansible, pro Windows hodnoty registru, cesta v GPO a skript PowerShell. CONTIX opravu jen připraví ke stažení,
 * nic na serverech nespouští (agent zůstává jen pro čtení). První sada: 20 častých kontrol (12 Linux, 8 Windows).
 * Hodnoty odpovídají tomu, co kontrola ověřuje (`HARDENING_CHECKS.run`).
 * ============================================================ */

type L = { cs: string; en: string };
const t = (cs: string, en: string): L => ({ cs, en });

export interface RegValue {
  /** Klíč registru (HKLM:\…). */
  key: string;
  name: string;
  /** DWORD. */
  value: number;
  /** Nastavit jen, když klíč už existuje (např. ovladač mrxsmb10 – jinak by vznikl prázdný klíč služby). */
  onlyIfExists?: boolean;
}

export type HardeningFix =
  | { family: "linux"; kind: "sshd"; lines: string[]; caution: L }
  | { family: "linux"; kind: "sysctl"; lines: string[]; caution: L }
  | { family: "linux"; kind: "package"; caution: L; debian: string[]; rhel: string[]; files: { path: string; content: string }[]; verify: string }
  | { family: "windows"; kind: "registry"; values: RegValue[]; gpo: L | null; extra?: string[]; caution: L; restart: boolean }
  | { family: "windows"; kind: "command"; commands: string[]; gpo: L; verify: string; caution: L };

/** Drop-in sshd: v Debianu / Ubuntu / RHEL 9 je `Include /etc/ssh/sshd_config.d/*.conf` na začátku sshd_config a sshd bere první výskyt volby – proto „00-“. */
export const SSHD_DROPIN = "/etc/ssh/sshd_config.d/00-contix-hardening.conf";
export const SYSCTL_FILE = "/etc/sysctl.d/60-contix-hardening.conf";

const AUDIT_RULES = `## CONTIX – základní auditní pravidla (účty, oprávnění, sudo, konfigurace SSH, spuštění s právy roota)
-w /etc/passwd -p wa -k identity
-w /etc/group -p wa -k identity
-w /etc/shadow -p wa -k identity
-w /etc/gshadow -p wa -k identity
-w /etc/sudoers -p wa -k scope
-w /etc/sudoers.d/ -p wa -k scope
-w /etc/ssh/sshd_config -p wa -k sshd
-a always,exit -F arch=b64 -S execve -C uid!=euid -F euid=0 -k privilege
-a always,exit -F arch=b32 -S execve -C uid!=euid -F euid=0 -k privilege
`;

export const HARDENING_FIXES: Record<string, HardeningFix> = {
  /* ===== Linux – SSH ===== */
  "ssh.root_login": {
    family: "linux",
    kind: "sshd",
    lines: ["PermitRootLogin no"],
    caution: t("Nejdřív ověřte, že se přihlásíte jiným účtem se sudo. Původní relaci SSH nechte otevřenou, dokud nové přihlášení nevyzkoušíte.", "First make sure you can log in with another account with sudo. Keep the current SSH session open until you have tested a new login."),
  },
  "ssh.password_auth": {
    family: "linux",
    kind: "sshd",
    lines: ["PasswordAuthentication no"],
    caution: t(
      "Jen když mají všichni správci a služby (zálohy, monitoring) nasazené klíče. U OpenSSH 8.7+ doplňte i KbdInteractiveAuthentication no (u starších ChallengeResponseAuthentication no). Původní relaci nechte otevřenou.",
      "Only when all administrators and services (backups, monitoring) use keys. With OpenSSH 8.7+ also add KbdInteractiveAuthentication no (older: ChallengeResponseAuthentication no). Keep the current session open.",
    ),
  },
  "ssh.max_auth_tries": {
    family: "linux",
    kind: "sshd",
    lines: ["MaxAuthTries 4"],
    caution: t("Uživatel s mnoha klíči v agentovi může narazit na limit – použije IdentitiesOnly a konkrétní klíč.", "A user with many keys in the agent may hit the limit – use IdentitiesOnly with a specific key."),
  },
  "ssh.idle_timeout": {
    family: "linux",
    kind: "sshd",
    lines: ["ClientAliveInterval 300", "ClientAliveCountMax 3"],
    caution: t("Nečinné relace se ukončí zhruba po 15 minutách bez odezvy klienta. Dlouhé ruční úlohy spouštějte v tmux / screen.", "Unresponsive sessions are closed after about 15 minutes. Run long manual jobs in tmux / screen."),
  },
  "ssh.forwarding": {
    family: "linux",
    kind: "sshd",
    lines: ["X11Forwarding no", "AllowTcpForwarding no"],
    caution: t("Přestanou fungovat tunely a ProxyJump přes tento server. scp a sftp fungují dál. Na jump serveru tunely ponechte a výjimku zdůvodněte.", "Tunnels and ProxyJump through this server stop working; scp and sftp keep working. On a jump host keep tunnels and justify an exception."),
  },
  /* ===== Linux – síť a jádro (sysctl) ===== */
  "net.redirects": {
    family: "linux",
    kind: "sysctl",
    lines: [
      "net.ipv4.conf.all.accept_redirects = 0",
      "net.ipv4.conf.default.accept_redirects = 0",
      "net.ipv4.conf.all.secure_redirects = 0",
      "net.ipv4.conf.default.secure_redirects = 0",
      "net.ipv4.conf.all.send_redirects = 0",
      "net.ipv4.conf.default.send_redirects = 0",
      "net.ipv6.conf.all.accept_redirects = 0",
      "net.ipv6.conf.default.accept_redirects = 0",
    ],
    caution: t("Na serveru, který slouží jako směrovač, ověřte, že přesměrování ICMP opravdu nepotřebuje.", "On a server acting as a router, make sure it really does not need ICMP redirects."),
  },
  "net.source_route": {
    family: "linux",
    kind: "sysctl",
    lines: ["net.ipv4.conf.all.accept_source_route = 0", "net.ipv4.conf.default.accept_source_route = 0", "net.ipv6.conf.all.accept_source_route = 0"],
    caution: t("Běžný provoz směrování ze zdroje nepoužívá; dopad se nečeká.", "Normal traffic does not use source routing; no impact is expected."),
  },
  "net.syncookies": {
    family: "linux",
    kind: "sysctl",
    lines: ["net.ipv4.tcp_syncookies = 1"],
    caution: t("Bez známého dopadu na provoz; chrání před zahlcením SYN.", "No known traffic impact; protects against SYN floods."),
  },
  "net.rp_filter": {
    family: "linux",
    kind: "sysctl",
    lines: ["net.ipv4.conf.all.rp_filter = 1", "net.ipv4.conf.default.rp_filter = 1"],
    caution: t("Server s více rozhraními nebo nesouměrným směrováním (VPN, více výchozích bran) může zahazovat pakety – tam použijte hodnotu 2 (volná kontrola), kterou kontrola také přijme.", "A multi-homed server or asymmetric routing (VPN, several gateways) may drop packets – use value 2 (loose mode) there, which the check also accepts."),
  },
  "kernel.ptrace": {
    family: "linux",
    kind: "sysctl",
    lines: ["kernel.yama.ptrace_scope = 1"],
    caution: t("Připojení ladicích nástrojů k cizímu běžícímu procesu (gdb -p, strace -p) pak vyžaduje root.", "Attaching debuggers to a running non-child process (gdb -p, strace -p) then requires root."),
  },
  /* ===== Linux – balíčky ===== */
  "log.auditd": {
    family: "linux",
    kind: "package",
    debian: ["apt-get install -y auditd audispd-plugins", "systemctl enable --now auditd"],
    rhel: ["dnf install -y audit", "systemctl enable --now auditd"],
    files: [{ path: "/etc/audit/rules.d/60-contix.rules", content: AUDIT_RULES }],
    verify: "auditctl -l | wc -l",
    caution: t("Pravidla pro execve zvětší objem auditního logu – ověřte místo v /var/log/audit a odesílání do SIEM. Pravidla načte augenrules --load.", "The execve rules increase the audit log volume – check space in /var/log/audit and SIEM forwarding. augenrules --load loads the rules."),
  },
  "upd.auto": {
    family: "linux",
    kind: "package",
    debian: ["apt-get install -y unattended-upgrades"],
    rhel: ["dnf install -y dnf-automatic", "sed -i 's/^apply_updates *=.*/apply_updates = yes/' /etc/dnf/automatic.conf", "systemctl enable --now dnf-automatic.timer"],
    files: [{ path: "/etc/apt/apt.conf.d/20auto-upgrades", content: 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' }],
    verify: "systemctl list-timers apt-daily-upgrade.timer dnf-automatic.timer --no-pager",
    caution: t("Soubor 20auto-upgrades platí pro Debian / Ubuntu. Výchozí nastavení instaluje bezpečnostní aktualizace; restart po aktualizaci jádra řešte v plánovaném okně.", "The 20auto-upgrades file applies to Debian / Ubuntu. The default installs security updates; plan reboots after kernel updates in a maintenance window."),
  },
  /* ===== Windows ===== */
  "win.smb1": {
    family: "windows",
    kind: "registry",
    values: [
      { key: "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters", name: "SMB1", value: 0 },
      { key: "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\mrxsmb10", name: "Start", value: 4, onlyIfExists: true },
    ],
    extra: ["if (Test-Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\mrxsmb10') { sc.exe config lanmanworkstation depend= bowser/mrxsmb20/nsi }"],
    gpo: null,
    caution: t("Přestanou fungovat zařízení, která umí jen SMB1 (staré skenery, NAS, Windows XP / 2003). Vyžaduje restart. Kde to jde, odeberte místo toho celou funkci SMB 1.0/CIFS.", "Devices that only speak SMB1 (old scanners, NAS, Windows XP / 2003) stop working. Requires a restart. Where possible remove the whole SMB 1.0/CIFS feature instead."),
    restart: true,
  },
  "win.smb_signing": {
    family: "windows",
    kind: "registry",
    values: [
      { key: "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters", name: "RequireSecuritySignature", value: 1 },
      { key: "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanWorkstation\\Parameters", name: "RequireSecuritySignature", value: 1 },
    ],
    gpo: t(
      "Konfigurace počítače → Nastavení systému Windows → Nastavení zabezpečení → Místní zásady → Možnosti zabezpečení: „Server sítě Microsoft: Digitálně podepisovat komunikaci (vždy)“ a „Klient sítě Microsoft: Digitálně podepisovat komunikaci (vždy)“ = Povoleno",
      "Computer Configuration → Windows Settings → Security Settings → Local Policies → Security Options: “Microsoft network server: Digitally sign communications (always)” and “Microsoft network client: Digitally sign communications (always)” = Enabled",
    ),
    caution: t("Starší NAS nebo zařízení bez podpisu SMB se nepřipojí. Na pomalých linkách může klesnout propustnost.", "Older NAS or devices without SMB signing cannot connect. Throughput may drop on slow links."),
    restart: false,
  },
  "win.llmnr": {
    family: "windows",
    kind: "registry",
    values: [{ key: "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows NT\\DNSClient", name: "EnableMulticast", value: 0 }],
    gpo: t("Konfigurace počítače → Šablony pro správu → Síť → Klient DNS: „Vypnout rozlišování názvů pomocí multicastu“ = Povoleno", "Computer Configuration → Administrative Templates → Network → DNS Client: “Turn off multicast name resolution” = Enabled"),
    caution: t("Překlad jmen v síti bez DNS (ad-hoc) přestane fungovat; v doméně s DNS se dopad nečeká.", "Name resolution in networks without DNS (ad hoc) stops working; no impact is expected in a domain with DNS."),
    restart: false,
  },
  "win.wdigest": {
    family: "windows",
    kind: "registry",
    values: [{ key: "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\SecurityProviders\\WDigest", name: "UseLogonCredential", value: 0 }],
    gpo: null,
    caution: t("Hesla už nebudou v paměti v čitelné podobě. Aplikace, které spoléhají na ověřování Digest, ověřte předem. Platí od dalšího přihlášení.", "Passwords will no longer be kept in memory in clear text. Check applications relying on Digest authentication first. Applies from the next logon."),
    restart: false,
  },
  "win.lm_hash": {
    family: "windows",
    kind: "registry",
    values: [{ key: "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Lsa", name: "NoLMHash", value: 1 }],
    gpo: t("Možnosti zabezpečení: „Zabezpečení sítě: Neukládat hodnotu hash LAN Manageru při příští změně hesla“ = Povoleno", "Security Options: “Network security: Do not store LAN Manager hash value on next password change” = Enabled"),
    caution: t("Uložené hodnoty LM zmizí až po další změně hesla. Dopad na provoz se nečeká.", "Stored LM hashes disappear only after the next password change. No operational impact is expected."),
    restart: false,
  },
  "win.rdp_nla": {
    family: "windows",
    kind: "registry",
    values: [{ key: "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server\\WinStations\\RDP-Tcp", name: "UserAuthentication", value: 1 }],
    gpo: t(
      "Konfigurace počítače → Šablony pro správu → Součásti systému Windows → Vzdálená plocha → Hostitel relace vzdálené plochy → Zabezpečení: „Vyžadovat ověřování uživatelů pro vzdálená připojení pomocí ověřování na úrovni sítě“ = Povoleno",
      "Computer Configuration → Administrative Templates → Windows Components → Remote Desktop Services → Remote Desktop Session Host → Security: “Require user authentication for remote connections by using Network Level Authentication” = Enabled",
    ),
    caution: t("Staré klienty RDP bez NLA se nepřipojí. Uživatel musí mít platné heslo (ne „změnit při příštím přihlášení“).", "Old RDP clients without NLA cannot connect. The user needs a valid password (not “change at next logon”)."),
    restart: false,
  },
  "win.ps_logging": {
    family: "windows",
    kind: "registry",
    values: [{ key: "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\PowerShell\\ScriptBlockLogging", name: "EnableScriptBlockLogging", value: 1 }],
    gpo: t("Konfigurace počítače → Šablony pro správu → Součásti systému Windows → Windows PowerShell: „Zapnout protokolování bloků skriptů PowerShell“ = Povoleno", "Computer Configuration → Administrative Templates → Windows Components → Windows PowerShell: “Turn on PowerShell Script Block Logging” = Enabled"),
    caution: t("Log Microsoft-Windows-PowerShell/Operational poroste; skripty s hesly v textu se do něj zapíšou – log chraňte a posílejte do SIEM.", "The Microsoft-Windows-PowerShell/Operational log will grow; scripts with passwords in clear text are recorded – protect the log and forward it to the SIEM."),
    restart: false,
  },
  "win.lockout": {
    family: "windows",
    kind: "command",
    commands: ["net accounts /lockoutthreshold:5 /lockoutduration:15 /lockoutwindow:15"],
    gpo: t("V doméně: Default Domain Policy → Konfigurace počítače → Nastavení systému Windows → Nastavení zabezpečení → Zásady účtů → Zásady uzamčení účtů: Prahová hodnota = 5, doba uzamčení a vynulování čítače 15 min", "In a domain: Default Domain Policy → Computer Configuration → Windows Settings → Security Settings → Account Policies → Account Lockout Policy: threshold = 5, lockout duration and counter reset 15 min"),
    verify: "net accounts",
    caution: t("Na serveru v doméně platí doménová zásada – příkaz net accounts mění jen místní účty. Uzamčení lze zneužít k zablokování účtů; služební účty hlídejte.", "On a domain member the domain policy applies – net accounts changes local accounts only. Lockout can be abused to block accounts; watch service accounts."),
  },
};

export const hardeningFixFor = (checkId: string): HardeningFix | null => HARDENING_FIXES[checkId] ?? null;

/* ---------- generátory (čistý text – stáhne se v prohlížeči) ---------- */

const yq = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
const indent = (s: string, n: number) => s.split("\n").map((l) => (l ? " ".repeat(n) + l : l)).join("\n");

/** Kroky pro ruční provedení na jednom serveru (Linux – shell). */
export function linuxSteps(f: Extract<HardeningFix, { family: "linux" }>): { file: { path: string; content: string } | null; apply: string[]; verify: string; rollback: string } {
  if (f.kind === "sshd")
    return {
      file: { path: SSHD_DROPIN, content: `# CONTIX – připravený postup opravy\n${f.lines.join("\n")}\n` },
      apply: ["# Když grep nic nevypíše, sshd drop-in nečte – volby zapište přímo do /etc/ssh/sshd_config", "grep -i '^Include /etc/ssh/sshd_config.d/' /etc/ssh/sshd_config", "sshd -t", "systemctl reload ssh 2>/dev/null || systemctl reload sshd"],
      verify: `sshd -T | grep -iE '^(${f.lines.map((l) => l.split(" ")[0]!.toLowerCase()).join("|")}) '`,
      rollback: `rm ${SSHD_DROPIN} && sshd -t && (systemctl reload ssh 2>/dev/null || systemctl reload sshd)`,
    };
  if (f.kind === "sysctl")
    return {
      file: { path: SYSCTL_FILE, content: `# CONTIX – připravený postup opravy\n${f.lines.join("\n")}\n` },
      apply: ["sysctl --system"],
      verify: `sysctl ${f.lines.map((l) => l.split("=")[0]!.trim()).join(" ")}`,
      rollback: `rm ${SYSCTL_FILE} && sysctl --system  # hodnoty se vrátí po restartu nebo podle ostatních souborů`,
    };
  return {
    file: f.files[0] ?? null,
    apply: ["# Debian / Ubuntu", ...f.debian, "# RHEL / Rocky / Alma", ...f.rhel, ...(f.files.some((x) => x.path.startsWith("/etc/audit/")) ? ["augenrules --load"] : [])],
    verify: f.verify,
    rollback: f.files.map((x) => `rm ${x.path}`).join(" && ") || "# vrátit balíček / službu podle zálohy",
  };
}

/** Úloha Ansible pro celý balíček (jedna kontrola, více serverů). */
export function ansiblePlaybook(checkId: string, title: string, hosts: string[]): string | null {
  const f = hardeningFixFor(checkId);
  if (!f || f.family !== "linux") return null;
  const head = `# CONTIX – připravený postup opravy: ${title}\n# Kontrola ${checkId}. Nejdřív spusťte s --check --diff a na jednom serveru (--limit).\n- name: ${yq(title)}\n  hosts: contix_${checkId.replace(/[^a-z0-9]/gi, "_")}\n  become: true\n`;
  const inv = `# Inventář (inventory.ini):\n# [contix_${checkId.replace(/[^a-z0-9]/gi, "_")}]\n${hosts.map((h) => `# ${h}`).join("\n")}\n`;
  if (f.kind === "sshd")
    return `${inv}\n${head}  tasks:\n    - name: sshd čte drop-in soubory (Include sshd_config.d)\n      ansible.builtin.command: grep -qi '^Include /etc/ssh/sshd_config.d/' /etc/ssh/sshd_config\n      changed_when: false\n    - name: Drop-in sshd s nastavením\n      ansible.builtin.copy:\n        dest: ${SSHD_DROPIN}\n        owner: root\n        group: root\n        mode: "0600"\n        content: |\n${indent(f.lines.join("\n"), 10)}\n      notify: Reload sshd\n    - name: Kontrola konfigurace sshd\n      ansible.builtin.command: sshd -t\n      changed_when: false\n  handlers:\n    - name: Reload sshd\n      ansible.builtin.service:\n        name: "{{ 'ssh' if ansible_os_family == 'Debian' else 'sshd' }}"\n        state: reloaded\n`;
  if (f.kind === "sysctl")
    return `${inv}\n${head}  tasks:\n    - name: Soubor sysctl\n      ansible.builtin.copy:\n        dest: ${SYSCTL_FILE}\n        owner: root\n        group: root\n        mode: "0644"\n        content: |\n${indent(f.lines.join("\n"), 10)}\n      notify: Apply sysctl\n  handlers:\n    - name: Apply sysctl\n      ansible.builtin.command: sysctl --system\n`;
  const pkgs = (cmds: string[]) => cmds.filter((c) => /install -y /.test(c)).flatMap((c) => c.split("install -y ")[1]!.split(" "));
  const files = f.files
    .map((x) => `    - name: Soubor ${x.path}\n      ansible.builtin.copy:\n        dest: ${x.path}\n        owner: root\n        group: root\n        mode: "0640"\n        content: |\n${indent(x.content.trimEnd(), 10)}${checkId === "upd.auto" ? "\n      when: ansible_os_family == 'Debian'" : ""}${x.path.startsWith("/etc/audit/") ? "\n      notify: Load audit rules" : ""}`)
    .join("\n");
  const svc = checkId === "log.auditd" ? `    - name: Služba auditd\n      ansible.builtin.service:\n        name: auditd\n        state: started\n        enabled: true\n` : `    - name: dnf-automatic – instalovat aktualizace\n      ansible.builtin.lineinfile:\n        path: /etc/dnf/automatic.conf\n        regexp: '^apply_updates'\n        line: apply_updates = yes\n      when: ansible_os_family == 'RedHat'\n    - name: Časovač dnf-automatic\n      ansible.builtin.service:\n        name: dnf-automatic.timer\n        state: started\n        enabled: true\n      when: ansible_os_family == 'RedHat'\n`;
  const handlers = checkId === "log.auditd" ? `  handlers:\n    - name: Load audit rules\n      ansible.builtin.command: augenrules --load\n` : "";
  return `${inv}\n${head}  tasks:\n    - name: Balíčky (Debian / Ubuntu)\n      ansible.builtin.apt:\n        name: [${pkgs(f.debian).map(yq).join(", ")}]\n        state: present\n        update_cache: true\n      when: ansible_os_family == 'Debian'\n    - name: Balíčky (RHEL)\n      ansible.builtin.dnf:\n        name: [${pkgs(f.rhel).map(yq).join(", ")}]\n        state: present\n      when: ansible_os_family == 'RedHat'\n${files}\n${svc}${handlers}`;
}

/** Skript PowerShell pro Windows (spouští správce jako administrátor; před změnou uloží původní hodnoty). */
export function powershellScript(checkId: string, title: string): string | null {
  const f = hardeningFixFor(checkId);
  if (!f || f.family !== "windows") return null;
  const head = `# CONTIX – připravený postup opravy: ${title}\n# Kontrola ${checkId}. Spouštějte jako administrátor, nejdřív na jednom serveru.\n#Requires -RunAsAdministrator\n$ErrorActionPreference = "Stop"\n`;
  if (f.kind === "command") return `${head}\n# Původní nastavení\nnet accounts | Out-File "$env:TEMP\\contix-${checkId}-pred.txt"\n${f.commands.join("\n")}\n# Ověření\n${f.verify}\n`;
  const backup = f.values.map((v) => `  [pscustomobject]@{ Key = ${psq(v.key)}; Name = ${psq(v.name)}; Value = (Get-ItemProperty -Path ${psq(v.key)} -Name ${psq(v.name)} -ErrorAction SilentlyContinue).${v.name} }`).join(",\n");
  const set = f.values
    .map((v) =>
      v.onlyIfExists
        ? `if (Test-Path ${psq(v.key)}) { New-ItemProperty -Path ${psq(v.key)} -Name ${psq(v.name)} -PropertyType DWord -Value ${v.value} -Force | Out-Null }`
        : `if (-not (Test-Path ${psq(v.key)})) { New-Item -Path ${psq(v.key)} -Force | Out-Null }\nNew-ItemProperty -Path ${psq(v.key)} -Name ${psq(v.name)} -PropertyType DWord -Value ${v.value} -Force | Out-Null`,
    )
    .join("\n");
  const verify = f.values.map((v) => `Get-ItemProperty -Path ${psq(v.key)} -Name ${psq(v.name)} -ErrorAction SilentlyContinue | Select-Object ${v.name}`).join("\n");
  return `${head}\n# Záloha původních hodnot (pro návrat)\n@(\n${backup}\n) | Export-Csv -NoTypeInformation -Path "$env:TEMP\\contix-${checkId}-pred.csv"\n\n${set}\n${(f.extra ?? []).join("\n")}\n\n# Ověření\n${verify}\n${f.restart ? '\nWrite-Warning "Změna se projeví po restartu serveru."\n' : ""}`;
}
const psq = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** Textový postup (Markdown) pro balíček – pro ruční provedení i jako příloha změny. */
export function fixRunbook(checkId: string, title: string, hosts: string[], lang: "cs" | "en" = "cs"): string | null {
  const f = hardeningFixFor(checkId);
  if (!f) return null;
  const L = (x: L) => x[lang];
  const cs = lang === "cs";
  const out: string[] = [`# ${cs ? "Postup opravy" : "Remediation procedure"}: ${title}`, "", `${cs ? "Kontrola" : "Check"}: \`${checkId}\``, "", `## ${cs ? "Servery" : "Servers"}`, ...hosts.map((h) => `- ${h}`), "", `## ${cs ? "Na co dát pozor" : "Caution"}`, L(f.caution), ""];
  out.push(`## ${cs ? "Postup" : "Procedure"}`, cs ? "1. Zálohujte původní konfiguraci (nebo snapshot VM)." : "1. Back up the original configuration (or take a VM snapshot).", cs ? "2. Proveďte změnu nejdřív na jednom méně kritickém serveru a ověřte provoz." : "2. Apply the change on one less critical server first and check operation.", cs ? "3. Potom na ostatních serverech. Splnění ověří agent CONTIX při dalším hlášení." : "3. Then on the other servers. The CONTIX agent verifies it in the next report.", "");
  if (f.family === "linux") {
    const s = linuxSteps(f);
    if (s.file) out.push(`### ${cs ? "Soubor" : "File"} ${s.file.path}`, "```", s.file.content.trimEnd(), "```", "");
    out.push(`### ${cs ? "Příkazy" : "Commands"}`, "```sh", ...s.apply, "```", "", `### ${cs ? "Ověření" : "Verification"}`, "```sh", s.verify, "```", "", `### ${cs ? "Návrat" : "Rollback"}`, "```sh", s.rollback, "```");
  } else {
    if (f.gpo) out.push(`### GPO`, L(f.gpo), "");
    if (f.kind === "registry") out.push(`### ${cs ? "Registr" : "Registry"}`, ...f.values.map((v) => `- \`${v.key}\` → \`${v.name}\` = ${v.value} (DWORD)`), "");
    out.push(`### PowerShell`, "```powershell", powershellScript(checkId, title)!.trimEnd(), "```", "", `### ${cs ? "Návrat" : "Rollback"}`, cs ? "Hodnoty z uloženého souboru contix-…-pred.csv / .txt v %TEMP% vraťte stejnými příkazy (nebo zásadu GPO nastavte zpět)." : "Restore the values from the saved contix-…-pred.csv / .txt in %TEMP% with the same commands (or set the GPO back).");
  }
  return out.join("\n") + "\n";
}
