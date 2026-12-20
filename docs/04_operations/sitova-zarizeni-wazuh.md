# Síťová zařízení bez agenta: syslog do Wazuhu, firmware a kontrolní seznam

Návod pro routery, modemy, NAS a Wi-Fi AP, na které nejde nainstalovat agenta (ADR-285).

## 1. Aktivum v CONTIXu

1. Založte aktivum typu **Síťové zařízení** (router, modem, AP) nebo **Úložiště** (NAS).
2. Vyplňte **IP adresu** (podle ní se přiřazují alerty ze syslogu), **výrobce**, **model** včetně revize HW
   (např. `ER7206 v2.0`) a do pole **Verze OS** verzi firmwaru (např. `2.3.11 Build 20261123`).
3. Na kartě aktiva → **Bezpečnost** je panel **Zabezpečení zařízení**: stav firmwaru podle oznámení výrobce,
   postup aktualizace a kontrolní seznam (router, modem, NAS, AP). Potvrzení platí 365 dní.

## 2. Syslog do Wazuhu

Na Wazuh manageru přidejte do `/var/ossec/etc/ossec.conf` (vedle bloku pro agenty):

```xml
<remote>
  <connection>syslog</connection>
  <port>514</port>
  <protocol>udp</protocol>
  <allowed-ips>IP_ZARIZENI/32</allowed-ips>
  <local_ip>IP_MANAGERU</local_ip>
</remote>
```

Restart `systemctl restart wazuh-manager`, kontrola `ss -ulnp | grep ':514'`. Na zařízení nastavte vzdálený syslog
na IP manageru, UDP 514 (TP-Link Omada: System Tools → System Log → Remote Log).

Kontrola příjmu: `tcpdump -n -i any udp port 514 and src host IP_ZARIZENI`. Pro ladění dekodérů lze dočasně zapnout
`<logall>yes</logall>` a číst `/var/ossec/logs/archives/archives.log` – po ladění vypnout.

## 3. Pravidla pro TP-Link Omada

Administrace → Konektory → Wazuh → **Stáhnout dekodéry a pravidla pro TP-Link Omada**. Skript spusťte na manageru:
`sudo sh install-wazuh-tplink-omada.sh`. Ověření: `sudo /var/ossec/bin/wazuh-logtest` a vložit řádek ze syslogu.

| Pravidlo | Úroveň | Událost |
|---|---|---|
| 100701 / 100702 | 3 / 2 | přihlášení / odhlášení správce |
| 100703 | 5 | neúspěšné přihlášení do správy |
| 100704 | 10 | 5 neúspěšných přihlášení za 2 min ze stejné IP (hádání hesla) |
| 100706 / 100707 | 4 / 5 | vyjednávání IPsec z internetu / neúspěšné |
| 100708 | 10 | 4 neúspěšná vyjednávání IPsec za 30 min (skenování VPN) |
| 100709 / 100710 | 4 / 10 | výpadek linky WAN / opakované výpadky (kolísání) |
| 100711 / 100712 | 10 / 3 | internet nedostupný / obnoven |
| 100714 / 100715 | 3 / 2 | přihlášení / odhlášení ke vzdálené správě (přes VPN nebo z WAN) |
| 100716 | 5 | neúspěšné přihlášení ke vzdálené správě |
| 100717 | 10 | 5 neúspěšných přihlášení ke vzdálené správě za 2 min ze stejné IP |

CONTIX načítá alerty od úrovně nastavené u konektoru (výchozí 10) a přiřadí je k aktivu podle IP odesílatele.
Zprávy z jiných zařízení je třeba ladit podle jejich formátu – pošlete vzorky do podpory CONTIXu.

## 4. Lokální pravidla pro vlastní sítě

Pravidla, která znají vaše sítě (LAN, VPN), patří do samostatného souboru, aby je aktualizace z CONTIXu nepřepsala.
Wazuh načítá soubory pravidel abecedně a `if_sid` musí odkazovat na už načtená pravidla – soubor proto pojmenujte tak,
aby se řadil **za** `tplink_omada_rules.xml`, např. `tplink_omada_rules_local.xml`. Příklad (ID 100720 a výš):

```xml
<group name="tplink,omada,network_device,local,">
  <!-- vzdálená správa odjinud než z VPN = správa dostupná z internetu -->
  <rule id="100724" level="10">
    <if_sid>100714</if_sid>
    <srcip negate="yes">10.2.0.0/24</srcip>
    <description>TP-Link Omada: remote management login from outside VPN $(srcip)</description>
    <group>authentication_success,policy_violation,</group>
  </rule>
</group>
```
