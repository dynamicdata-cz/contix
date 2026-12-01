# ADR-214: Hodnocení zralosti po oddílech rámce

Stav: **přijato** (v1.123.0) – navazuje na ADR-038 (pokrytí) a ADR-074 (rámce v rozsahu).

## Kontext

Míra shody v prohlášení o aplikovatelnosti říká, *zda* je požadavek splněn. Vedení a GAP analýza ale potřebují
i *jak vyspělé* je řízení v jednotlivých oblastech, kam se chce organizace dostat a dokdy – a vidět vývoj v čase
(„loni 1,8, letos 2,6, cíl 3,5“).

## Rozhodnutí

1. Stupnice 0–5 (`MATURITY_LEVELS`, popisky a vodítka v `shared/maturity.ts`): neexistuje, počáteční, opakovatelné,
   definované, řízené a měřené, optimalizované.
2. Jednotkou je **oddíl rámce** (`section` požadavků – § vyhlášky, kapitola nebo téma přílohy A ISO, článek DORA …),
   takže hodnocení funguje pro každý vestavěný i vlastní rámec bez dalších dat.
3. Hodnocení = snímek k datu (`maturity_assessments`, skóre v `jsonb`): stávající a cílová úroveň, termín cíle,
   poznámka za oddíl. Historie vzniká řadou hodnocení; srovnává se vždy s předchozím hodnocením téže společnosti
   a rámce. Skóre se při uložení očistí na oddíly rámce (`cleanScores`).
4. Orientační návrh úrovně `suggestedLevel` z míry shody oddílu (posouzené = ruční posouzení nebo navázané
   opatření, včetně skupinových) – počítá se při čtení, neukládá se a nepřepisuje ruční hodnocení.
5. Radar `maturityRadarSvg` je čisté SVG ze sdíleného balíčku (web i tisk); Word dostane tabulku bez grafu.
6. API `/api/isms/maturity` (modul ISMS, `isms:read` / `isms:write`), `/sections` pro návrhy, `report.html|docx`.
   Stránka Řízení ISMS → Zralost.

## Důsledky

- Změna oddílů rámce (nová verze vyhlášky) staré hodnocení nerozbije – neznámé oddíly se jen nezobrazí.
- Poslední hodnocení každé společnosti a rámce vrací `latestMaturity` (pro zprávu pro vedení a konzultantský přehled).

## Doplněk v1.128: úkoly z mezer

Z oddílu, kde stávající úroveň nedosahuje cíle, se zakládá úkol (`tasks.source_kind = "maturity"`,
`source_id` = hodnocení, `source_step` = pořadí oddílu v rámci). Jeden nezrušený úkol na oddíl a hodnocení;
termín = termín cíle, priorita vysoká při mezeře ≥ 2. Úkoly se zakládají z uloženého hodnocení.
