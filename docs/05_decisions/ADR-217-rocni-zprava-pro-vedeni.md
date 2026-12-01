# ADR-217: Roční zpráva pro vedení

Stav: **přijato** (v1.126.0) – rozšiřuje ADR-018 (zpráva pro vedení).

## Kontext

Zpráva pro vedení (ADR-018) už měla semafor ukazatelů, shodu, rizika, incidenty, ověřování opatření a platné
dokumenty za zvolené období (výchozí 12 měsíců). Pro roční přezkoumání a jednání Výboru v ní chyběla
zralost, stav povinných evidencí, povědomí, činnost Výboru a návrh cílů na další období.

## Rozhodnutí

1. `managementExtra` (`reports/managementExtra.ts`) doplní do `ManagementReport.extra` jen čtením stávajících dat:
   poslední hodnocení zralosti hlavního rámce (průměr, cíl, cíle po termínu, 3 největší rozdíly), mapu evidencí
   (vedené / prázdné / neaktualizované), pokrytí témat povědomí podle vyhlášky, jednání Výboru v období
   a otevřené úkoly z jednání, otevřené a nesplněné cíle ISMS seřazené podle termínu.
2. Nové ukazatele semaforu: zralost (oranžová při cíli po termínu), evidence (červená při prázdné evidenci),
   témata povědomí (oranžová při chybějícím tématu), jednání Výboru (červená, když se v období žádné nekonalo).
3. Nové oddíly tisku a Wordu: 6.1 Zralost, 6.2 Evidence a povědomí, 6.3 Výbor, 8. Cíle a plán na další období.
4. Dotazy mapy evidencí běží souběžně; souhrn pro konzultanta (ADR-215) přebírá zralost a evidence ze zprávy
   a zpracovává společnosti po pěti souběžně.

## Důsledky

- Zpráva je o několik dotazů pomalejší; souběh to vyrovnává.
