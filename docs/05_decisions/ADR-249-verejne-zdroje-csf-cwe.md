# ADR-249: Veřejné zdroje – NIST CSF 2.0 a názvy CWE

Stav: **přijato** (v1.160.0). První krok doplnění veřejných zdrojů (CSF 2.0, ASVS, D3FEND, ATLAS, OWASP Top 10 pro LLM).

## Kontext

Klienti s americkými mateřskými společnostmi chtějí posouzení podle NIST CSF 2.0. U zranitelností CONTIX zobrazoval
jen číslo CWE. Data mají pocházet z oficiálních strojově čitelných zdrojů s jasnými podmínkami užití.

## Rozhodnutí

1. **NIST CSF 2.0 jako vestavěný rámec `csf2`** (volitelný, jako ISO 27001 nebo CIS): požadavek = subkategorie
   (106), oddíl = kategorie (22), kontext = výsledek kategorie, vodítko = příklady implementace NIST. Původní anglické
   znění (`language: "en"`, `fullText: true`) – oficiální český překlad CSF 2.0 NIST nevydal; vlastní překlad by byl
   výklad. Zdroj: oficiální OSCAL katalog NIST (`usnistgov/oscal-content`), prvky `withdrawn` vynechány. Data jsou
   generovaná skriptem do `frameworks/data/csf.ts`.
2. **Bez automatického mapování** z vyhlášky 409 / ISO 27001 – oficiální informativní reference NIST (OLIR) nejsou
   v repozitáři OSCAL a vlastní mapování by nebylo ověřitelné. Uživatel mapuje opatření ručně; mapování lze doplnit
   z exportu NIST Informative References.
3. **Názvy CWE na serveru** (`cweNames.ts`, MITRE CWE 4.14, oficiální XML z balíčku `cwe2`), API vrací `cweName`;
   web ukazuje `CWE-n: název` s odkazem na cwe.mitre.org. Katalog se do webu neposílá (velikost).
4. **Přehled zdrojů dat** `docs/00_overview/zdroje-dat.md` – zdroj, verze a podmínky; podmínky CWE vyžadují uvést
   copyright MITRE a licenci u každé kopie (v přehledu i v hlavičce datového souboru).

## Důsledky

- Aktualizace CSF/CWE = znovu vygenerovat datový soubor a upravit přehled zdrojů.
- CWE novější než 4.14 se zobrazí jen číslem (odkaz funguje).
