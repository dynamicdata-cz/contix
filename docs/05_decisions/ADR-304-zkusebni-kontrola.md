# ADR-304: Zkušební kontrola

Stav: **přijato** (v1.232.0). Navazuje na pokrytí předpisu (ADR-038) a důkazy k opatřením.

## Kontext

Organizace se bojí kontroly NÚKIB a auditu, ale nemají jak si ji nanečisto vyzkoušet. Data, ze kterých kontrolor
vychází (opatření, míra shody, dokumentace, důkazy a jejich platnost, nálezy), CONTIX už má.

## Rozhodnutí

1. **Výběr požadavků** (`sampleRequirements`): použitelné požadavky vyhlášky podle režimu společnosti, rovnoměrně
   z oddílů (kolem dokola), v oddílu náhodně; deterministický generátor se semínkem (uloží se, výběr jde zopakovat).
   Přísný kontrolor (`weak`) bere v oddílu nejdřív požadavky s mezerami pokrytí.
2. **Návrh zjištění** (`inspectRequirement`) z řádku pokrytí (`computeCoverage`) a důkazů (přímo k požadavku a přes
   opatření): nedoloženo (nic), nesplněno (opatření nesplňuje, nebo chybí opatření i platný dokument), splněno
   (shoda, schválený dokument, platný důkaz, bez závažného nálezu, dokumentace nechybí), jinak částečně; s důvody.
3. **Uložení:** tabulka `inspections`, položky jako JSON (≤ 60) – výběr a automatická zjištění se uloží při založení
   (stav k danému dni), podklady k odpovědi se načítají aktuálně. Ukončená kontrola je neměnná; nerozhodnuté položky
   převezmou návrh. Volitelně úkoly (`tasks.source_kind = inspection`) k nesplněným a nedoloženým požadavkům.
4. **API** `/api/inspections` (controls:read / controls:write, modul controls), protokol `/:id/protocol.html`.
5. **UI** Audity → Zkušební kontrola: seznam, průchod otázkami s podklady, pruh stavu, ukončení, protokol.

## Důsledky

- Zkušební kontrola je interní nácvik; protokol to výslovně uvádí.
- Migrace 0173: tabulka `inspections`.
