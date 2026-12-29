# ADR-302: Dosah výpadku aktiva nebo dodavatele

Stav: **přijato** (v1.230.0). Navazuje na graf vazeb aktiv (ADR-063) a analýzu odolnosti (ADR-065).

## Kontext

Analýza odolnosti hledá slabá místa celkově (jediné body selhání, mezery v kritičnosti a plánech). Při plánování
kontinuity, cvičení i skutečném výpadku je ale potřeba opačná otázka: *co se zastaví, když vypadne tohle?*

## Rozhodnutí

1. **Výpočet `analyzeImpact`** (`shared/impact.ts`) nad stejným grafem jako odolnost (vazby primární → podpůrné
   aktivum, technické závislosti, proces → aktivum): od výchozích uzlů proti směru hran (BFS = nejkratší cesta
   a „přes co“). Výstup: zasažená aktiva s hloubkou, procesy s RTO/RPO z BIA, časová osa překročení RTO, pokrytí
   plánem kontinuity (proces, nebo jeho zasažené aktivum) s cílovou dobou obnovy.
2. **Závažnost:** kritická při RTO ≤ 4 h nebo zasaženém kritickém aktivu, vysoká při RTO ≤ 24 h nebo vysoké
   kritičnosti, jinak střední/nízká. Je-li na každé cestě redundantní aktivum, o stupeň nižší. Při kritické
   a vysoké závažnosti upozornění na posouzení hlášení NÚKIB – rozhoduje člověk.
3. **Dodavatel:** výchozí body jsou aktiva, která zajišťuje (`supplier_assets`), a procesy, které přímo podporuje.
4. **API** `GET /api/assets/impact?asset=|supplier=` (assets:read; dodavatel navíc suppliers:read). Procesy a BIA jen
   s bia:read + processes:read a zapnutými moduly – jinak `biaHidden`.
5. **UI:** záložka Dosah výpadku u aktiva a dodavatele, Kontinuita → Dosah výpadku s výběrem.

## Důsledky

- Výsledek je jen tak úplný jako evidované vazby; prázdný výsledek uživateli řekne, ať vazby doplní.
- Výpočet je podkladem pro generátor cvičení z vlastních dat (v1.231).
