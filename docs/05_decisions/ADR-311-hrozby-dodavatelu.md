# ADR-311: Hlídání dodavatelů – produkty proti aktivně zneužívaným zranitelnostem

Stav: **přijato** (v1.239.0). Navazuje na katalog CISA KEV a EPSS (ADR-049), evidenci dodavatelů a vazbu
dodavatel ↔ aktivum. Inspirace: veřejné mapy incidentů (jen jako nápad, žádná data ani kód se nepřebírá).

## Kontext

Požadavky na dodavatele (vyhláška 409/410, NIS2) chtějí průběžné sledování rizik dodavatelů. CONTIX katalog KEV
stahoval jen kvůli zranitelnostem vlastních aktiv. Když se objevila aktivně zneužívaná zranitelnost v produktu,
který dodavatel dodává nebo provozuje (firewall, VPN, poštovní server, SaaS), nikdo na to v CONTIXu neupozornil.

## Rozhodnutí

1. **Produkty dodavatele** (`supplier_products`): výrobce, produkt, verze, volitelně navázané aktivum. Návrhy z
   výrobce a modelu aktiv navázaných na dodavatele potvrzuje člověk.
2. **Shoda** (`matchSupplierProducts`, shared): normalizace bez diakritiky, interpunkce a právních přípon (Inc.,
   Corporation, s.r.o., a.s.…); produkt se shoduje, když se rovná nebo ho druhý obsahuje jako celá slova.
   Shoda výrobce i produktu = zásah, jen výrobce = návrh (u výrobců jako Microsoft by jinak vznikal šum).
   Záznam KEV přidaný dřív než 90 dní před zadáním produktu se nebere.
3. **Zásahy** (`supplier_threat_hits`, migrace 0177): klíč dodavatel + zdroj + CVE je unikátní, opakované kontroly
   nic nezdvojí. Zdroje: KEV × produkty, zranitelnost z KEV na aktivu dodavatele (vyřeší se sama, když zranitelnost
   z aktiva zmizí), ruční hlášení incidentu dodavatelem.
4. **Úkol** k zásahu (ne k návrhu): zdroj úkolu „supplier“, řešitel = vedoucí funkční místo útvaru, který dodavatele
   vlastní; termín z KEV, jinak 14 dní; vysoká priorita u ransomwaru nebo významného dodavatele. Vyřešeno / netýká se
   úkol uzavře; „netýká se“ vyžaduje zdůvodnění. Změny jdou do auditního logu.
5. **Běh**: po každém uložení katalogu KEV (`storeKev`), v pravidelném běhu plánovače (zranitelnosti aktiv) a
   tlačítkem *Zkontrolovat teď* / po přidání produktu.
6. **UI**: záložka *Produkty a hrozby* na kartě dodavatele, štítek v seznamu dodavatelů, řádek v rekapitulaci Přehledu.

## Důsledky

- Kvalita závisí na tom, jak se produkty vyplní (názvy v KEV jsou anglické a nejednotné); proto návrhy jen podle
  výrobce a ruční potvrzení.
- Veřejné mapy incidentů a výpisy z leak webů ransomwarových skupin nejsou zdrojem – licence dat, API a spolehlivost
  nejsou ověřené.
