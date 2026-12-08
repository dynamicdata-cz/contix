# ADR-257: Ukazatele rizika (KRI) u jednotlivých rizik

Stav: **přijato** (v1.170.0). Navazuje na ADR-058 (podněty k přehodnocení) a ADR-120 (ochota riskovat a KRI).

## Kontext

Zákazníci s hierarchií rizik (ADR-253) chtějí u strategických rizik sledovat ukazatele jako fluktuaci zaměstnanců
nebo prostoje strojů a při jejich zhoršení riziko přehodnotit. Stávající KRI (`kri_settings`) jsou pevně dané
systémové metriky celé společnosti počítané z dat CONTIXu a s jednotlivým rizikem se spojují jen přes scénář.

## Rozhodnutí

1. Nové tabulky `risk_kris` (ukazatel u rizika: název, jednotka, směr `max` / `min`, práh varování a překročení,
   perioda) a `risk_kri_values` (datum měření, hodnota, poznámka, autor). Hodnoty zadává člověk – zdroj (HR,
   výroba, energetika) je mimo CONTIX; automatický import lze doplnit později přes API.
2. Stav se počítá při čtení (`riskKriStatus`): pásmo poslední hodnoty podle prahů; je-li v pořádku a měření starší
   než 1,5× perioda, je ukazatel *neaktuální*. Překročení a varování mají přednost před stářím.
3. **Podnět k přehodnocení** používá stávající druh `kri`: poslední hodnota (podle data měření) ve varování nebo
   překročení, **zapsaná** po základně rizika (poslední hodnocení / potvrzení). Rozhoduje čas zápisu, ne datum
   měření – hodnota zapsaná po hodnocení je nová informace, i když se týká dřívějšího období. Překročení je silný
   podnět. Úroveň hrozby / zranitelnosti CONTIX nenavrhuje – co ukazatel znamená, posoudí vlastník.
4. Úpravy jen vlastník rizika nebo správce rizik (stejně jako riziko), vše v auditní stopě. Uzavřená rizika
   podněty negenerují.

## Důsledky

- Migrace 0162, `risk_kris` v `RELATION_COVERAGE` (detail). Smazání rizika smaže ukazatele i hodnoty.
- Hierarchie rizik vrací nejhorší stav ukazatelů u rizika (`kri`); souhrn zdola nahoru se zatím nedělá – stav
  ukazatele je vlastnost rizika, ne větve.
