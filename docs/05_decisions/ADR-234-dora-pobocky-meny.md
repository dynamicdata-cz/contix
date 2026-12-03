# ADR-234: DORA – pobočky, přepočet měn a popisy stupnic v balíčku xBRL-CSV

Stav: **přijato** (v1.144.0) – doplňuje ADR-232.

## Kontext

Balíček z v1.142 (ADR-232) vykazoval B_01.03 vždy prázdnou a v B_04.01 každou smlouvu jako „není pobočka“; částky
v jiné měně než měna vykazujícího subjektu blokovaly vydání; B_99.01 měla jen výchozí texty CONTIX.

## Rozhodnutí

1. **Pobočky** jsou součástí `DoraEntity.branches` (kód, název, země; kód jedinečný v rámci subjektu). B_01.03 = pobočky
   všech subjektů v B_01.02 (c0020 = LEI subjektu – vazba R3). Smlouva má `branchCode`; je-li vyplněn, B_04.01 uvádí
   `eba_ZZ:x838` a kód pobočky, jinak `x839` a prázdný kód. Kód, který u subjektu smlouvy neexistuje, je nález
   `contract_branch` (vazba B_04.01 → B_01.03 v taxonomii 4.0 není, kontroluje ji CONTIX).
2. **Přepočet měn**: základní měna balíčku = měna vykazujícího subjektu. Kurzy `fxRates` (hodnota 1 jednotky měny
   v základní měně), `fxDate`, `fxSource` jsou u vykazujícího subjektu. Částky B_01.02.0110, B_02.01.0050 a B_05.01.0100
   v jiné měně se násobí kurzem a zaokrouhlí na celé jednotky; měnový sloupec pak nese základní měnu. Bez kurzu zůstane
   původní měna, vznikne nález `fx_rate` a kontrola balíček zablokuje (pravidlo `currency`).
3. **Kurzy ČNB**: `GET /suppliers/dora/fx/cnb?date=` stáhne denní kurzovní lístek (`denni_kurz.txt?date=DD.MM.RRRR`),
   přepočte kurzy přes Kč na základní měnu a vrátí je spolu s datem lístku; nic neukládá – uloží je uživatel
   (`PUT /suppliers/dora/settings`). Při nedostupnosti ČNB 502 a ruční zadání.
4. **Popisy stupnic** `scaleTexts` (sloupce c0010–c0190) přepíší výchozí texty v B_99.01; prázdné pole = výchozí.
5. `PUT /suppliers/dora/settings` slučuje nastavení do `companies.dora` vykazujícího subjektu; ostatní údaje zůstanou.

## Neověřeno

- Dostupnost `www.cnb.cz` ze serveru CONTIX závisí na síti zákazníka; z vývojového prostředí nebyla ověřena (proxy).
  Formát lístku (hlavička „datum #pořadí“, řádky `země|měna|množství|kód|kurz`, desetinná čárka) je pokryt testem
  na vzorovém textu, ne na živé odpovědi.
- Zda ČNB / ESA očekávají konkrétní kurz (k referenčnímu datu, průměrný) – CONTIX nabízí lístek k referenčnímu datu
  a datum kurzu ukládá.
