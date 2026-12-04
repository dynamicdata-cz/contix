# ADR-241: Vazby po jedné z obou stran

Stav: **přijato** (v1.151.0) – rozšiřuje ADR-238 (rychlé vazby) a ADR-101 (zpětné vazby).

## Kontext

Kontrola vazeb (Playwright: aktivum, proces, riziko, opatření a dodavatel navzájem propojené přes API, pak hledání
názvů v každém detailu) ukázala, že vazby se ukládají správně, ale:

- z aktiva šlo jen založit nové riziko; procesy, rizika, opatření ani dodavatele nešlo navázat ani odebrat,
- detail procesu měl vlastní lištu záložek bez rolí `tab` a bez záložky v adrese; dodavatelé a další zpětné vazby
  byly dole na „Procesní kartě“, názvy Kroky/Rizika/Verze nebyly přeložené,
- rychlé přidání (v1.148) přepisovalo u dodavatele celý seznam (souběžná úprava mohla vazbu ztratit) a nešlo odebírat.

## Rozhodnutí

1. **API po jedné vazbě** – `POST` přidá, `DELETE` odebere jednu vazbu; vrací detail záznamu, na jehož straně je vazba
   uložená (riziko, opatření, proces, dodavatel). Oprávnění stejně jako úprava toho záznamu. Druhý záznam ověřuje
   `links/single.ts` (`assertLinkable`): proces, riziko a opatření stejné společnosti; aktivum stejné společnosti,
   sdílené se společností záznamu (`asset_companies`) nebo jinak viditelné uživateli – stejně jako výběr aktiv.
   Neplatné ID → 404. Opakované přidání nic nezdvojí.
2. **UI** – `QuickAdd` a ✕ u: aktiva (procesy, rizika, opatření, dodavatelé v kartě Vazby aktiva; opatření
   a dodavatelé se proto nevypisují znovu v obecných zpětných vazbách), procesu (rizika, dodavatelé), rizika (aktiva,
   procesy, opatření), opatření (aktiva, požadavky, rizika), dodavatele (aktiva, procesy, rizika). Po změně se
   formulář úprav srovná s novým detailem, aby pozdější uložení vazbu nevrátilo.
3. **Detail procesu** – sdílené `Tabs` + `useTab` (záložka v adrese `?tab=`), nová záložka Vazby.

## Důsledky a otevřené body

- Hromadný `PATCH` se seznamem vazeb (riziko, opatření, dodavatel) zatím neověřuje, že navázané záznamy patří stejné
  společnosti – ověřují to jen nové endpointy po jedné. Doplnit stejnou kontrolu do `PATCH` je samostatná úprava
  (s testem na dvou společnostech).

## Doplnění v1.152

Otevřený bod výše je vyřešený v ADR-242 (kontrola společnosti i u hromadných seznamů vazeb).
