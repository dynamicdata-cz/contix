# ADR-253: Hierarchie rizik – úrovně řízení, nadřazené riziko a souhrn zdola nahoru

Stav: **přijato** (v1.166.0). Požadavek zákazníka: rizika od strategické úrovně po jednotlivé oblasti, graficky,
s výpočtem zdola nahoru; rizika i pro ISO 9001, 14001, 45001 a 50001.

## Kontext

Registr rizik byl plochý: riziko mělo vlastníka (funkční místo), hrozby, zranitelnosti a hodnocení, ale žádnou vazbu
na jiné riziko. Organizace s integrovaným systémem řízení vedou strategická rizika (vedení), rizika oblastí
(útvarů) a provozní rizika a potřebují vidět, co se pod strategickým rizikem skrývá. Stupnice hodnocení se volí
v Administraci (3×3, 4×4, 5×5, vlastní metodika) a v jedné organizaci se mohou potkat rizika hodnocená různě.

## Rozhodnutí

1. U rizika `tier` (strategic / area / operational, výchozí operational – stávající rizika beze změny) a `parent_id`
   (stejná tabulka, `on delete set null`). Nadřazené musí mít vyšší úroveň, stejnou společnost a nesmí vzniknout
   cyklus (`parentProblem` ve sdíleném modulu, kontrola předků na serveru). Změna úrovně, která by porušila pravidlo
   u podřízených, se odmítne (409) – podřízené se musí nejdřív přeřadit. Pravidlo „vyšší úroveň“ cykly vylučuje,
   kontrola cyklu je pojistka.
2. `systems` – pole systémů řízení se **stejným číselníkem jako dokumenty** (`MANAGEMENT_SYSTEMS`), doplněným o
   `enms` (ISO 50001); bez „obecné“. Texty norem ISO nejsou součástí (placené) – jde jen o zařazení.
3. Souhrn zdola nahoru (`buildRiskTree`, sdílený a testovaný): pro každé riziko nejhorší aktuální a zbytková úroveň
   větve včetně rizika samotného, počty úrovní podřízených, počet závažných (vysoké / kritické) bez rozhodnutí
   o zvládání a dotčené systémy. Sčítají se **úrovně CONTIX** (low … critical), na které se mapuje každá stupnice
   i vlastní metodika – proto je souhrn nezávislý na volbě 3×3 / 4×4 / 5×5. Skóre se nesčítá (různé stupnice nejsou
   srovnatelné a součet rizik nemá význam). Uzavřená rizika se nepočítají.
4. Odkaz na riziko mimo dostupnou množinu (jiná společnost mimo rozsah, filtr) nebo cyklus z dat se ve stromu
   rozpojí – riziko se stane kořenem, nic se neztratí.
5. Filtr systému řízení ve stromu ponechá i předky vyhovujících rizik, aby zůstala vidět cesta nahoru.

## Důsledky

- Nová záložka Rizika → Hierarchie, sekce Hierarchie a cesta k předkům v detailu, filtry v registru.
- Agregace pro souhrnnou zprávu vedení nebo trendy po větvích lze doplnit nad `buildRiskTree`.
- Import registru z Excelu zákazník nepotřebuje; případně by šel přes stávající import s doplněním sloupců.
