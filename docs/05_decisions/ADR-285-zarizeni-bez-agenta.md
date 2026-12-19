# ADR-285: Zabezpečení zařízení bez agenta (firmware, kontrolní seznam, syslog)

Stav: **přijato** (v1.209.0). Navazuje na [ADR-180](ADR-180-hardening-a-kontejnery-z-agenta.md) (hardening serveru),
[ADR-047](ADR-047-soc-cases-sla-suppression.md) (SOC) a [ADR-282](ADR-282-podpora-vice-verzi-wazuhu.md) (Wazuh 4 a 5).

## Kontext

Routery, modemy poskytovatele, NAS a Wi-Fi AP nemají agenta Wazuhu ani CONTIXu: chybí inventář balíčků, SCA i fakta
sběrače, takže semafor aktiva o jejich zabezpečení nic neříkal. Přitom právě tato zařízení bývají přímo dosažitelná
z internetu (VPN, přesměrování portů) a jejich firmware mívá kritické zranitelnosti (např. brány TP-Link Omada
v letech 2025–2026, NAS Synology s DSM 6.2 po konci podpory). Wazuh od nich přijímá syslog, ale alerty ukládá
pod agenta 000 (samotný manager), takže je CONTIX přiřazoval k serveru Wazuhu.

## Rozhodnutí

1. **Katalog firmwaru** (`packages/shared/src/firmware.ts`): rodina zařízení = výrobce, model, revize HW (atribut
   `hardwareVersion`, jinak z modelu „ER7206 v2.0“), oznámení výrobce (CVE, opraveno ve verzi, odkaz), nejnovější verze,
   **cesta aktualizace** podle minimálních výchozích verzí výrobce a konec podpory. Verze firmwaru = atribut
   `firmwareVersion`, jinak pole „Verze OS“. Porovnání: číslo verze, při shodě build. Do katalogu jdou jen data
   z oznámení a poznámek k vydání výrobce; zařízení mimo katalog se nehodnotí (žádný odhad).
2. **Semafor aktiva:** zranitelný firmware = `fw_vulnerable` (kritické oznámení červeně, jinak oranžově, v textu
   cesta aktualizace); konec podpory = `fw_eol` (červeně při `redOnEol`).
3. **Kontrolní seznam zařízení** (`deviceChecks.ts`): profily router, modem, NAS, AP; technik u položky potvrdí
   splněno / nesplněno / neplatí, uloží se datum a autor (`attributes.deviceChecklist`, `PUT /assets/:id/device-checklist`).
   Nesplněná položka nebo potvrzení starší než 365 dní = oranžový semafor (`device_check`, `device_check_expired`).
   Bez vyplněného seznamu žádný nález – seznam je nástroj, ne povinnost.
4. **Alerty ze syslogu:** alert agenta 000, jehož `location` je IPv4 odesílatele, se přiřadí k aktivu s touto IP
   (ve společnosti připojení; dvě aktiva se stejnou IP = nepřiřazeno). Skupina alertů nese IP, takže každé zařízení
   má vlastní návrh v SOC frontě.
5. **Pravidla Wazuhu ke stažení:** dekodéry a pravidla pro brány TP-Link Omada (přihlášení do správy, hádání hesla,
   IPsec zvenku a skenování VPN, výpadky WAN). Úroveň 10 mají ty, které má CONTIX ve výchozím nastavení načítat.
   Zprávy se slovy „failed/error“ zachytí obecné pravidlo Wazuhu 1002 – pravidlo 100713 je vrací do této sady.

## Důsledky

- U zařízení bez agenta je v semaforu vidět zastaralý firmware i nesplněná nastavení; katalog se rozšiřuje s vydáními CONTIXu.
- Firmware se nezjišťuje automaticky – verzi zapisuje technik (nebo konektor, pokud ji zná). Omada Open API přijde jako konektor, až bude potřeba.
- Kontrolní seznam nenahrazuje SCA; u serverů zůstává hardening podle agenta (ADR-180, ADR-280).
