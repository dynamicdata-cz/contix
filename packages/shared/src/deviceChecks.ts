import { z } from "zod";

/* ============================================================
 * Kontrolní seznam zabezpečení zařízení bez agenta (v1.209, ADR-285): router, modem, NAS, Wi-Fi AP.
 * U takových zařízení nejsou SCA ani fakta sběrače – bezpečné nastavení potvrzuje technik ručně (stav + datum).
 * Nesplněná položka nebo potvrzení starší než rok = nález v semaforu aktiva. Čistá funkce, ukládá se do `attributes.deviceChecklist`.
 * ============================================================ */

export const DEVICE_PROFILES = ["router", "modem", "nas", "ap"] as const;
export type DeviceProfile = (typeof DEVICE_PROFILES)[number];

type Text = { cs: string; en: string };
export interface DeviceCheck {
  id: string;
  profiles: DeviceProfile[];
  sev: "high" | "medium" | "low";
  title: Text;
  how: Text;
}

export const DEVICE_PROFILE_LABELS: Record<DeviceProfile, Text> = {
  router: { cs: "Router / firewall", en: "Router / firewall" },
  modem: { cs: "Modem poskytovatele (LTE/5G, DSL, kabel)", en: "ISP modem (LTE/5G, DSL, cable)" },
  nas: { cs: "Síťové úložiště (NAS)", en: "Network storage (NAS)" },
  ap: { cs: "Wi-Fi přístupový bod", en: "Wi-Fi access point" },
};

const ALL: DeviceProfile[] = ["router", "modem", "nas", "ap"];

export const DEVICE_CHECKS: DeviceCheck[] = [
  { id: "fw_current", profiles: ALL, sev: "high", title: { cs: "Firmware je aktuální a podporovaný výrobcem", en: "Firmware is current and supported by the vendor" }, how: { cs: "Porovnat verzi s oznámeními výrobce; zařízení po konci podpory izolovat a naplánovat výměnu.", en: "Compare the version with vendor advisories; isolate end-of-support devices and plan replacement." } },
  { id: "admin_password", profiles: ALL, sev: "high", title: { cs: "Výchozí heslo správce změněno na silné (16+ znaků, ve správci hesel)", en: "Default admin password changed to a strong one (16+ chars, in a password manager)" }, how: { cs: "Nepoužívat heslo ze štítku; uložit ho do správce hesel dřív, než se potvrdí.", en: "Do not use the label password; store it in a password manager before confirming." } },
  { id: "mgmt_wan_off", profiles: ALL, sev: "high", title: { cs: "Správa zařízení není dostupná z internetu", en: "Device management is not reachable from the internet" }, how: { cs: "Vypnout vzdálenou správu z WAN, případně ji omezit na konkrétní IP.", en: "Disable remote management from WAN or restrict it to specific IPs." } },
  { id: "mgmt_https", profiles: ALL, sev: "medium", title: { cs: "Správa jen přes HTTPS/SSH, Telnet a HTTP vypnuté", en: "Management only over HTTPS/SSH; Telnet and HTTP disabled" }, how: { cs: "Vypnout nešifrované protokoly správy.", en: "Disable unencrypted management protocols." } },
  { id: "ports_minimal", profiles: ["router", "modem"], sev: "high", title: { cs: "Přesměrování portů jen pro nutné služby, DMZ vypnutá", en: "Port forwarding only for required services, DMZ off" }, how: { cs: "Projít pravidla přesměrování; každé musí mít důvod a vlastníka.", en: "Review forwarding rules; each needs a reason and an owner." } },
  { id: "upnp_off", profiles: ["router", "modem"], sev: "medium", title: { cs: "UPnP vypnuté", en: "UPnP disabled" }, how: { cs: "UPnP umožňuje zařízením v síti otevírat porty do internetu bez vědomí správce.", en: "UPnP lets LAN devices open ports to the internet without the admin knowing." } },
  { id: "vpn_modern", profiles: ["router"], sev: "high", title: { cs: "Vzdálený přístup přes moderní VPN (WireGuard, IPsec IKEv2 s certifikáty), PPTP a L2TP bez šifrování vypnuté", en: "Remote access via modern VPN (WireGuard, IKEv2 with certificates); PPTP and unencrypted L2TP off" }, how: { cs: "Klíč pro každé zařízení zvlášť; nepoužívané VPN servery vypnout a zavřít jejich porty.", en: "Separate key per device; disable unused VPN servers and close their ports." } },
  { id: "vpn_accounts", profiles: ["router"], sev: "medium", title: { cs: "Účty a klienti VPN odpovídají skutečným uživatelům", en: "VPN accounts and peers match actual users" }, how: { cs: "Pravidelně projít seznam; účty bývalých uživatelů a ztracená zařízení zrušit.", en: "Review regularly; remove former users and lost devices." } },
  { id: "unused_services_off", profiles: ALL, sev: "medium", title: { cs: "Nepoužívané služby vypnuté (DDNS, FTP, SMB1, ALG, cloudový přístup výrobce)", en: "Unused services disabled (DDNS, FTP, SMB1, ALG, vendor cloud access)" }, how: { cs: "Každá zapnutá služba je další plocha útoku.", en: "Every enabled service is additional attack surface." } },
  { id: "syslog", profiles: ["router", "nas", "ap"], sev: "medium", title: { cs: "Logy se posílají do SIEM (syslog do Wazuhu) a čas je synchronizovaný (NTP)", en: "Logs are sent to the SIEM (syslog to Wazuh) and time is synchronised (NTP)" }, how: { cs: "Bez centrálních logů nejde zjistit přihlášení ani útoky na zařízení.", en: "Without central logs, logins and attacks on the device cannot be detected." } },
  { id: "config_backup", profiles: ["router", "modem", "ap"], sev: "low", title: { cs: "Záloha konfigurace po každé změně uložená mimo zařízení", en: "Configuration backup stored off-device after each change" }, how: { cs: "Umožní rychlou obnovu po výměně nebo resetu.", en: "Enables fast recovery after replacement or reset." } },
  { id: "nas_no_internet", profiles: ["nas"], sev: "high", title: { cs: "NAS není vystavený do internetu (QuickConnect, přesměrování portů, UPnP)", en: "NAS is not exposed to the internet (QuickConnect, port forwarding, UPnP)" }, how: { cs: "Vzdálený přístup jen přes VPN.", en: "Remote access only via VPN." } },
  { id: "nas_2fa", profiles: ["nas"], sev: "medium", title: { cs: "Dvoufázové ověření správců, výchozí účet admin vypnutý, automatické blokování IP", en: "Admin 2FA, default admin account disabled, automatic IP blocking" }, how: { cs: "Snižuje riziko převzetí účtu hádáním hesla.", en: "Reduces account takeover by password guessing." } },
  { id: "nas_offline_copy", profiles: ["nas"], sev: "high", title: { cs: "Data zálohovaná i mimo NAS (offline nebo neměnná kopie)", en: "Data also backed up off the NAS (offline or immutable copy)" }, how: { cs: "Ransomware šifruje i NAS dostupný ze sítě.", en: "Ransomware also encrypts network-reachable NAS." } },
  { id: "wifi_wpa", profiles: ["ap", "router", "modem"], sev: "high", title: { cs: "Wi-Fi s WPA2/WPA3, WPS vypnuté, silné heslo sítě", en: "Wi-Fi uses WPA2/WPA3, WPS off, strong network password" }, how: { cs: "Pokud zařízení Wi-Fi nemá, označit „neplatí“.", en: "If the device has no Wi-Fi, mark as not applicable." } },
  { id: "wifi_guest", profiles: ["ap", "router"], sev: "medium", title: { cs: "Síť pro hosty oddělená od interní sítě", en: "Guest network isolated from the internal network" }, how: { cs: "Hosté a IoT mají vlastní SSID a VLAN bez přístupu do LAN.", en: "Guests and IoT get their own SSID and VLAN without LAN access." } },
];

export const DEVICE_CHECK_BY_ID = new Map(DEVICE_CHECKS.map((c) => [c.id, c]));
export const deviceChecksFor = (p: DeviceProfile) => DEVICE_CHECKS.filter((c) => c.profiles.includes(p));

export const DeviceCheckState = z.enum(["ok", "fail", "na"]);
export type DeviceCheckState = z.infer<typeof DeviceCheckState>;
export const DeviceChecklist = z.object({
  profile: z.enum(DEVICE_PROFILES),
  items: z.record(z.string().max(40), z.object({ state: DeviceCheckState, at: z.string().max(40), by: z.string().max(200).nullable().optional(), note: z.string().max(1000).nullable().optional() })).default({}),
});
export type DeviceChecklist = z.infer<typeof DeviceChecklist>;
export const DeviceChecklistInput = z.object({
  profile: z.enum(DEVICE_PROFILES),
  /** Změněné položky; null = zrušit potvrzení. */
  items: z.record(z.string().max(40), z.object({ state: DeviceCheckState, note: z.string().max(1000).nullable().optional() }).nullable()).default({}),
});
export type DeviceChecklistInput = z.infer<typeof DeviceChecklistInput>;

/** Platnost potvrzení (dny) – pak se položka musí znovu ověřit. */
export const DEVICE_CHECK_VALID_DAYS = 365;

export interface DeviceChecklistSummary {
  profile: DeviceProfile;
  total: number;
  ok: number;
  fail: { id: string; sev: DeviceCheck["sev"] }[];
  missing: number;
  expired: number;
}

export function evaluateDeviceChecklist(raw: unknown, now = new Date()): DeviceChecklistSummary | null {
  const p = DeviceChecklist.safeParse(raw);
  if (!p.success) return null;
  const checks = deviceChecksFor(p.data.profile);
  const s: DeviceChecklistSummary = { profile: p.data.profile, total: checks.length, ok: 0, fail: [], missing: 0, expired: 0 };
  for (const c of checks) {
    const it = p.data.items[c.id];
    if (!it) {
      s.missing++;
      continue;
    }
    const age = (now.getTime() - new Date(it.at).getTime()) / 86_400_000;
    if (!(age <= DEVICE_CHECK_VALID_DAYS)) s.expired++;
    if (it.state === "fail") s.fail.push({ id: c.id, sev: c.sev });
    else s.ok++;
  }
  return s;
}
