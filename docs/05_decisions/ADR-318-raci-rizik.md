# ADR-318: RACI rizik podle typu hrozby

Stav: **přijato** (v1.246.0). Bod 5 návrhu rozšíření SOC a dodavatelů (v1.238+).

## Kontext

CONTIX znal RACI jen u kroků procesů a u rizika jen vlastníka. Pro audit a vedení je potřeba u rizik ukázat,
kdo odpovídá, kdo schvaluje, koho se ptají a koho informují – v rolích podle zákona č. 264/2025 Sb.,
ne v korporátních funkcích.

## Rozhodnutí

1. **Role RACI**: vrcholné vedení, manažer KB, architekt KB, garant aktiva, auditor KB, pověřenec GDPR. Kdo roli
   zastává, se dohledá z funkčních míst (bezpečnostní role; vrcholné vedení = vedoucí útvaru bez nadřazeného).
   Ukládá se po rolích, ne po osobách, aby změna obsazení nevyžadovala úpravu rizik.
2. **Šablona podle kategorie hrozby** z vestavěného katalogu (8 kategorií) + výchozí pro vlastní kategorie.
   Výchozí matice je v kódu (`DEFAULT_RACI`) a je výslovně **návrhem, ne výkladem zákona**; společnost ji
   může po kategoriích upravit (`risk_raci_templates`, migrace 0180) a vrátit.
3. **Riziko** se předvyplní ze šablony podle kategorie své hrozby (bez uloženého řádku). Úprava u rizika se uloží
   do `risk_raci`; návrat smaže úpravu. Vždy právě jedno A (kontrola ve vstupu i v UI). Vlastník rizika je
   vždy R a zobrazuje se zvlášť. Upravuje vlastník rizika nebo správce rizik; šablonu správce rizik.
4. Role s písmenem, kterou nikdo nezastává, je zvýrazněná; v nižším režimu jsou architekt a auditor KB nepovinní
   (nezvýrazňují se). Matice jde vytisknout. Úpravy jsou v auditu.

## Důsledky

- Rozdělení A/R v `DEFAULT_RACI` je potřeba ověřit proti vymezení rolí v zákoně a vyhláškách – nebylo
  ověřeno a UI i nápověda to říkají.
- RACI se zatím nepropisuje do dokumentů (bezpečnostní politika) – jen tisk stránky.
