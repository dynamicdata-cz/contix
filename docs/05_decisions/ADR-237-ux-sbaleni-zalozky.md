# ADR-237: Sbalený panel Jak postupovat, lišta přehledu rizik a záložky modulů

Stav: **přijato** (v1.147.0) – vychází z UX procházky (dokument „UX procházka CONTIX“, úpravy 1–3).

## Kontext

Procházka ukázala, že hlavní tabulka modulů začíná hluboko pod okrajem obrazovky (Rizika ~1300 px, Opatření ~950 px,
Aktiva ~770 px). Důvody: rozbalený panel Jak postupovat (ADR-144), na Rizicích teplotní mapa, souhrn úrovní a návrhy
ze zranitelností nad tabulkou, a na Opatřeních a Aktivech řada tlačítek vpravo nahoře, která míchala navigaci (podsekce)
s akcemi. Rizika už podsekce jako záložky měla, ostatní moduly ne.

## Rozhodnutí

1. **Jak postupovat** – výchozí stav sbalený do řádku záhlaví (průběh, odkaz „Další krok“). Bez uložené volby je panel
   rozbalený jen tehdy, když v modulu není hotový žádný krok (nový uživatel návod vidí). Uložená volba
   (`contix.guide.<modul>` v localStorage) má přednost.
2. **Rizika** – teplotní mapa, souhrn úrovní a návrhy ze zranitelností jsou za jednou lištou „Přehled rizik“
   (`RiskSummaryBar`), která v jednom řádku ukazuje počty podle úrovní a upozornění (bez ošetření, po termínu,
   k přehodnocení, návrhy ze zranitelností). Výchozí stav sbalený, volba v `contix.risks.summary`.
3. **Záložky** – podsekce Opatření a Aktiv jsou záložky pod nadpisem (`components/moduleNav.tsx`, stejný `SubNav`
   jako Rizika). Vpravo nahoře zůstávají jen akce. `SubNav` má pro všechny moduly vzhled záložek s podtržením a aktivní
   záložka nese `aria-current="page"`.

## Důsledky

- Tabulka je na Rizicích, Opatřeních a Aktivech výrazně výš; přehledy zůstávají o jedno kliknutí.
- Stránka Bezpečnostní zóny nemá `PageHeader`; záložky jsou vložené ručně pod popis.
- E2E: test panelu Jak postupovat počítá s výchozím sbalením; nový test lišty přehledu a záložek.
