# ADR-276: Pravidla výjimek pro zranitelnosti (CVE + produkt + verze)

Stav: **přijato** (v1.189.0). Navazuje na ADR-095 (triáž nálezů) a ADR-200 (utlumení historických zranitelností).

## Kontext

Skener (typicky Wazuh) může stejnou zranitelnost chybně hlásit na desítkách počítačů – např. když špatně vyhodnotí
verzi programu. Výjimku nebo „falešně pozitivní“ šlo dosud nastavit jen u jednotlivého nálezu, a nový nález
z další synchronizace (nový počítač, přeinstalace) se znovu objevil jako otevřený. Pravidla utlumení (ADR-200) míří
na stáří nálezu a dostupnost aktiva, ne na konkrétní CVE a verzi produktu. Plošné označení podle samotného CVE nebo
produktu by přitom utlumilo i skutečně zranitelné starší verze.

## Rozhodnutí

1. Nová tabulka `vuln_exception_rules` (migrace 0166): CVE, produkt, verze, režim verze (`exact`, `atLeast`, `any`),
   rozsah (`company`, `group` = i dceřiné společnosti rekurzivně přes `companies.parent_id`), stav (`accepted`,
   `false_positive`), zdůvodnění, platnost do, `autoApply`, `active`. Pravidlo musí mít CVE nebo produkt;
   verze vyžaduje produkt a je povinná, pokud režim není „všechny verze“.
2. Shoda (`vulnExceptionMatches`, sdílený balíček): CVE a produkt bez ohledu na velikost písmen, verze porovnáním
   po částech (`compareVersions`), nález bez verze pravidlu s verzí neodpovídá. CVE, produkt a společnost se filtrují
   v SQL, verze v aplikaci (různé formáty verzí).
3. Nález označený pravidlem nese `asset_vulnerabilities.exception_rule_id`. Stav výjimky se nastaví stejnými poli jako
   ruční výjimka / triáž (důvod s předponou „Pravidlo výjimky:“), takže semafor, lhůty a přehledy fungují beze změny.
4. `applyExceptionRules` běží po synchronizaci Wazuhu a Action1 (před pravidly utlumení), po importu skenu, z CI/CD
   a DefectDojo. Pravidlo bez `autoApply` se použije jen při založení nebo úpravě. Nálezy, které po úpravě pravidlu
   neodpovídají, a nálezy vypnutého, prošlého nebo smazaného pravidla se vrátí mezi otevřené.
5. Ruční zásah má přednost: nález, který uživatel znovu otevře, si vazbu ponechá a pravidlo ho znovu neoznačí;
   ruční výjimka nebo jiná triáž vazbu zruší. Vyřešený nález vazbu ztrácí, aby se po opětovném objevení označil znovu.
6. Náhled před uložením ukáže počet nálezů a aktiv a verze téhož CVE / produktu, které pravidlo vynechá.

## Důsledky

- Prošlé pravidlo vrátí nálezy mezi otevřené i s ručními „znovu otevřeními“ – po prodloužení platnosti je pravidlo
  označí znovu.
- Název produktu se porovnává přesně (bez velikosti písmen); různé názvy téhož programu u různých skenerů vyžadují
  samostatná pravidla.
- Pravidla jsou na úrovni společnosti; pravidlo jen pro vybraná aktiva není (k tomu slouží výjimka u nálezu).
