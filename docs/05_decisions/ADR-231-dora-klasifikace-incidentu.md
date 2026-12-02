# ADR-231: Klasifikace incidentů podle DORA (nař. 2024/1772) a lhůty podle nař. 2025/301

Stav: **přijato** (v1.141.0) – navazuje na ADR-084 (finanční subjekt DORA) a ADR-086 (výstupy podle rámce).

## Kontext

V režimu DORA CONTIX určoval povinnost hlásit stejně jako český zákon: incident ve stanoveném rozsahu, s původem
v kybernetickém prostoru, bez vyloučeného úmyslu a s překročenou únosnou mírou újmy. DORA ale hlásí **závažné incidenty
související s IKT** bez ohledu na útok (i poruchy a chyby) a závažnost určuje nařízení v přenesené pravomoci
(EU) 2024/1772: dotčeny významné služby (čl. 6) a zároveň práh čl. 9 odst. 5 písm. b) (zlovolný přístup), nebo alespoň dva
další prahy čl. 9 odst. 1–6. Lhůta prvotního oznámení běží 4 h od klasifikace (nař. 2025/301 čl. 5), CONTIX ale
okamžik klasifikace neevidoval.

## Rozhodnutí

1. `incidents.dora_criteria` (jsonb, `DoraCriteria`) a `incidents.dora_classified_at`. Klasifikace `doraClassify`
   (`shared/doraIncident.ts`) se počítá při čtení; doba trvání z výskytu (jinak zjištění) do vyřešení, odstávka z pole
   Výpadek (h), klienti výchozí z dotčených uživatelů.
2. `isReportable(…, "dora")` = incident a `doraClassify(...).major`; kritéria ZKB se v režimu DORA nepoužijí.
3. Okamžik klasifikace (`doraStamp` v API): zapíše se, když kritéria poprvé vyjdou jako závažný incident; zruší se,
   když incident přestane být závažný; ručně zadaný okamžik má přednost. Mění ho jen `incidents:write`.
4. Lhůty: `doraInitialDue` (4 h od klasifikace, nejpozději 24 h od zjištění, při pozdější klasifikaci 4 h od ní);
   víkend a svátky ČR → poledne dalšího pracovního dne (`doraWeekendShift`, Europe/Prague). `doraWeekendOf`: `final`
   (úleva jen u závěrečné zprávy) pro úvěrové instituce, ústřední protistrany, obchodní systémy (typ B_01.02.0040 1, 9, 10)
   a subjekty regulované podle ZKB; jinak `all`. Mimo balíček CZ se zatím použijí české svátky.
5. Opakující se incidenty (čl. 8 odst. 2): `doraRecurring` – nezávažné incidenty za 6 měsíců seskupené podle příčiny
   (`cause`, bez „neznámá“), alespoň dva, souhrn kritérií (počty a náklady se sčítají, příznaky „kterýkoli“), jen závažné
   skupiny. API `GET /api/incidents/dora/recurring`, karta v seznamu incidentů. Hlavní příčina je zatím hrubá (číselník
   příčin); jemnější určení je na posouzení uživatele.
