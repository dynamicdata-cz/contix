# ADR-232: Registr informací DORA jako balíček xBRL-CSV (taxonomie EBA 4.0)

Stav: **přijato** (v1.142.0) – nahrazuje export CSV z ADR-069.

## Kontext

ADR-069 exportoval registr informací jako CSV v rozvržení sloupců ITS 2024/2956 s číselníky jako pořadovým číslem
možnosti. Pro podání do SDAT ČNB (rámec EBA_DORA) je ale potřeba **balíček xBRL-CSV** podle taxonomie EBA: kódy členů
domén (`eba_CT:x12`), parametry, filing indicators a sloupce podle taxonomie, které se od ITS místy liší (B_06.01 nemá
sloupec 0110, B_03.03 má „Link“ c0031, B_02.03 a B_03.01 mají sloupec „Link“, přibyla B_99.01 s popisy stupnic).

Ověřeno ze zdrojů EBA (uloženy v `Legislativa/DORA`):

- Technický balíček frameworku 4.3 (23. 6. 2026) modul DORA **neobsahuje** (jen TCB a AMLA) – pro referenční datum
  2026-12-31 platí **DORA 4.0**, modul 1.1.0 (`dora.json`, ModuleVersion 1.1.0, od 2025-03-31, bez konce).
- Taxonomický balíček 4.0 errata 5 (`EBA_XBRL_4.0_Reporting_Frameworks_4.0.0.0.zip`): tabulky `tab/b_*/b_*.json`
  – sloupce, typy, povolené hodnoty, `tc:keys` (primární klíče a 22 vazeb R1–R22).
- Vzorový balíček `DUMMYLEI123456789012.CON_FR_DORA010100_DORA_2024-12-31_…zip`: tvar `reportPackage.json`,
  `report.json`, `parameters.csv` (refPeriod ve tvaru rrrr-mm-dd, `decimalsMonetary` -3), `FilingIndicators.csv`.
- Validační pravidla modulu (`val/vr-*.xml`) a seznam vypnutých pravidel (`dora-ignore-val.xml`).

## Rozhodnutí

1. **Struktura z taxonomie, ne ručně**: `shared/doraTaxonomy.ts` generuje `infra/scripts/dora-taxonomy.py`
   z taxonomického balíčku (tabulky, číselníky GA/CU/licencované činnosti, klíče, vazby). Ručně se neupravuje; při nové
   verzi modulu se přegeneruje.
2. **Šablony rovnou v kódech taxonomie**: `buildDoraRegister` skládá řádky podle sloupců taxonomie (objekt sloupec →
   hodnota), číselníky CONTIX → členy domén v `shared/doraXbrl.ts` (`DORA_ENTITY_TYPE_CODES`, `DORA_HIERARCHY_CODES`,
   `DORA_CODES`, druh kódu `doraCodeType` – i starší zápis „CZ_CRN“). Čísla možností typu subjektu 1–22 se nemění
   (používá je `doraWeekendOf`), přibyly 23–24 (nefinanční subjekt skupiny, jen B_01.02).
3. **Kontrola před exportem** `validateDoraTables`: sloupce taxonomie, povinná pole podle pravidel EBA e236xx/v88xx,
   povolené hodnoty, formáty (datum, celé číslo, částka, true/false), jedinečnost primárního klíče, vazby `tc:keys`
   (prázdné hodnoty se nekontrolují), podmínky v8803, v8804, v8805, v8825, v8826 a měna částek. Pravidla, která EBA
   v taxonomii vypnula (B_07.01 e23681, v8821), jsou jen upozornění. Chyba = balíček se nevydá (`422`).
4. **Balíček** `buildDoraPackage`: `{LEI}.{IND|CON}_{země}_DORA010100_DORA_{refDate}_{yyyyMMddHHmmssSSS}` – složka
   se stejným názvem, `META-INF/reportPackage.json`, `reports/report.json` (extends `…/dora/4.0/mod/dora.json`),
   `parameters.csv` (entityID `rs:{LEI}.{IND|CON}`, refPeriod, baseCurrency = měna vykazujícího subjektu, decimals),
   `FilingIndicators.csv` (všech 15 šablon `true`), soubory šablon (prázdné jen s hlavičkou).
5. API: `GET /api/suppliers/dora/package?refDate&level` (kontrola a název), `GET /api/suppliers/dora/package.zip`
   (stažení, audit `dora.exported`). Výchozí referenční datum 31. 12. běžného roku od července, jinak předchozího.
6. Doplněné údaje: u poskytovatele název a země nejvyššího mateřského podniku (vykazuje se v B_05.01, vazba R18),
   u subdodavatele v řetězci země; licencovaná činnost funkce = kód z číselníku EBA (prázdné / „support functions“ =
   `x276` supporting function, volný text → nález `function_activity`).

## Odvozená pravidla (ověřitelná jen nepřímo)

- Klíčové sloupce B_02.02.0130/0150/0160 mají v číselníku navíc člen `eba_GA:qx2007` („Not applicable“) – CONTIX ho
  použije, když země není známá (jen tam, kde to číselník dovoluje).
- B_05.01.0110/0120 jsou podle pravidel EBA povinné vždy; poskytovatel mimo skupinu uvádí vlastní kód (ITS u 0120).
- B_04.01.0040 (pobočka) a B_05.02.0060/0070 (příjemce u pořadí 1) jsou klíčové sloupce, ITS je ale u nepobočky
  a u pořadí 1 nechává prázdné – CONTIX je nechává prázdné.
- Popisy stupnic v B_99.01 jsou výchozí texty CONTIX (anglicky); od v1.144 je lze přepsat (ADR-234).
- Měny: od v1.144 přepočet kurzy z nastavení balíčku (ADR-234); bez kurzu je částka v jiné měně chyba.
- Pobočky (B_01.03, B_04.01): od v1.144 (ADR-234).

## Neověřeno

- ČNB nezveřejňuje vlastní pravidla pro název souboru ani vzor; kód země v názvu = země vykazujícího subjektu.
- Zda ČNB přijme `baseCurrency` CZK (FI ve Švédsku připouští SEK nebo EUR).
- Úplná sada validačních pravidel EBA (DPM) se neimplementuje – jen pravidla z taxonomického balíčku 4.0.

## Důsledky

- Export CSV v pořadových číslech (`/suppliers/dora/export.zip`) zanikl; nástroj třetí strany už není potřeba.
- Nová verze modulu DORA (např. ve frameworku 4.4) = přegenerovat `doraTaxonomy.ts`, upravit kód modulu a mapování.
