# ADR-254: Vzorové katalogy hrozeb pro systémy řízení a schéma hierarchie

Stav: **přijato** (v1.167.0). Navazuje na ADR-253 (hierarchie rizik) a ADR-252 (katalog hrozeb AI).

## Kontext

Rizika lze od v1.166 označit systémem řízení (ISO 9001, 14001, 45001, 50001…), katalog hrozeb a zranitelností
ale obsahoval jen informační bezpečnost (příloha č. 3 vyhl. 409, AI). Pokrytí katalogu hrozeb posuzuje každou
aktivní hrozbu u každého primárního aktiva – hrozby kvality, BOZP nebo energií tam nepatří. Zákazník chtěl i
názornější grafiku hierarchie.

## Rozhodnutí

1. Vzorové hrozby a slabá místa pro kvalitu, životní prostředí, BOZP a energie jsou **vlastní formulace CONTIX**
   z praxe integrovaných systémů (`packages/shared/src/managementThreats.ts`), ne text norem ISO (placené,
   nepřebírají se). Doplňují se na pokyn (sady qms / ems / ohs / enms), idempotentně podle kódu, jako nevýchozí
   položky se zdrojem „CONTIX – vzorový katalog systémů řízení“.
2. Položka katalogu má `systems` (stejný číselník jako rizika a dokumenty); prázdné = informační bezpečnost.
   **Pokrytí katalogu hrozeb u aktiv** bere jen hrozby bez systému nebo se systémem `isms`. Vzorové položky mají
   C/I/A vypnuté (nejde o důvěrnost / integritu / dostupnost informací).
3. Výběr hrozby nebo slabého místa ve formuláři rizika doplní riziku jejich systémy (sjednocení, nic neodebírá).
4. Schéma hierarchie = organigram v HTML/CSS (spojnice pseudo-elementy, bez knihovny): strategická → oblasti
   vedle sebe → provozní rizika jako sloupec dlaždic (jinak by schéma bylo neúměrně široké). Barva pruhu =
   nejhorší úroveň větve. Seznam zůstává jako alternativa (lepší pro velký počet rizik a čtečky).
5. Souhrn větve sčítá i ALE (FAIR) kvantifikovaných rizik – na rozdíl od skóre je očekávaná roční ztráta sčitatelná.

## Důsledky

- Hodnocení rizik kvality / BOZP / energií používá stupnici společnosti; samostatné kritérium (např. významnost
  environmentálního aspektu) je možné přes vlastní metodiku.
- Návrh do budoucna: what-if simulace změny hodnocení ve větvi, bow-tie diagram rizika.
