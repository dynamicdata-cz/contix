# ADR-275: Panel „Stav aktiva“ na kartě aktiva

Stav: **přijato** (v1.188.0). Navazuje na ADR-049 (KEV a EPSS), ADR-048 (vazba alertů na zranitelnosti) a ADR-148 (inventář serveru).

## Kontext

Data o aktivu byla rozložena do pěti záložek: stav agenta a hardening v *Přehledu*, zranitelnosti s KEV v
samostatné záložce, rizika a dokumentace v *Řízení*, nálezy a úkoly zvlášť; incidenty karta aktiva neukazovala vůbec.
Z katalogu CISA KEV se ukládal jen název, termín a příznak ransomwaru – chyběl popis útoku a požadovaná náprava.
U KEV nebylo vidět, zda SOC na aktivu zachytil související aktivitu.

## Rozhodnutí

1. **Jeden souhrnný endpoint** `GET /api/assets/:id/status` (`buildAssetStatus`) skládá oddíly *agent*, *hardening*,
   *vulns* (včetně `kevItems` s alerty SOC), *incidents*, *risks* a *governance*. Oddíl, který uživatel nesmí vidět
   (oprávnění `soc:read`, `incidents:read`, `risks:read`, `policies:read`, `actions:read`), je `null`; panel ho nezobrazí.
   Viditelnost aktiva stejně jako `GET /api/assets/:id` (`assetVisible`).
2. **Pravidla barev a úplnosti záznamu** jsou čisté funkce ve sdíleném balíčku (`statusTone`, `assetRecordGaps`) –
   testovatelné bez DB. Úplnost posuzuje jen položky, které pro druh aktiva dávají smysl (zóna u síťových zařízení,
   CIA, rozsah a rizika u primárních aktiv…).
3. **KEV**: `vuln_intel` má nové sloupce `kev_vendor`, `kev_product`, `kev_description`, `kev_action`, `kev_cwes`
   (migrace 0165), plněné z polí katalogu `vendorProject`, `product`, `shortDescription`, `requiredAction`, `cwes`.
   Zobrazí se i v detailu CVE.
4. **Alerty SOC ke KEV**: alerty aktiva za 90 dní, jejichž vazba na zranitelnosti (`exposure.cves`) obsahuje CVE,
   nebo jejichž název či popis CVE zmiňuje. Počet pokusů o zneužití = alerty s `exposure.exploit`.
5. Agent CONTIX je *online*, pokud se ozval za posledních 24 hodin (`AGENT_ONLINE_MS`). Ruční zadání a import nejsou
   zdrojem průběžných dat a do dlaždice agenta se nepočítají.
6. Panel nahrazuje dřívější barevný pruh se semaforem (zachovává jeho obsah) a je nad záložkami, takže je vidět
   ve všech záložkách.

## Důsledky

- Popis útoku a náprava se u existujících instalací objeví až po příští aktualizaci katalogu KEV
  (automaticky jednou denně, je-li zapnuto, nebo ručně *Zdroje hrozeb → Stáhnout nyní*).
- Hledání CVE v textu alertu je jednoduché porovnání řetězce – postačí pro pravidla Wazuhu, která CVE uvádějí v popisu.
- Endpoint načítá až 5000 otevřených zranitelností aktiva; pro jedno aktivum dostatečné.
