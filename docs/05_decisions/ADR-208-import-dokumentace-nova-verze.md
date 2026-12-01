# ADR-208: Import dokumentace jako nová verze existujících dokumentů

Stav: **přijato** (v1.117.0) – rozšiřuje ADR-033 (hromadný import dokumentace).

## Kontext

Import dokumentace přeskočil dokument, jehož označení už ve společnosti existuje. Konsolidovaná sada 409 v3
používá stejná označení hlavních dokumentů (POL-01 až POL-16, SM-01-01, MET-03-01…) a nahrazuje řadu starších
dokumentů (směrnice, postupy, evidenční listy). U zákazníka se starou sadou ji proto nešlo nahrát jedním ZIPem.

## Rozhodnutí

1. Volba importu `updateExisting`: dokument se stejným označením dostane **novou verzi jako návrh** se souborem
   z archivu. Platná verze zůstává do schválení (běžný oběh kontrola → schválení). Verze = verze z tabulky, je-li
   vyšší než všechny existující, jinak další hlavní verze (`nextImportVersion`). Dokument s rozpracovanou verzí
   (návrh, kontrola, schvalování) se přeskočí. Požadavky předpisů z tabulky se k dokumentu přidají, nic se neodebírá.
   Název, role ani složka se nemění.
2. Sloupec tabulky **„Nahrazuje“** (označení oddělená `;`, `,` nebo mezerou): náhled ukáže existující dokumenty,
   které nová sada nahrazuje a které v importu nejsou (`replaced`). Volba `retireReplaced` je při importu vyřadí
   (stav Zrušený, `retired_at`, poznámka „Nahrazeno dokumentem …“). Verze ani soubory se nemažou.
3. Výsledek importu má `updated` a `retired`; každá změna jde do auditního logu (`policy.import_updated`,
   `policy.retired_by_import`).

## Důsledky

- Obě volby jsou ve výchozím stavu vypnuté – opakovaný import se chová jako dosud.
- Vyřazení nahrazených dokumentů je okamžité; nová verze nahrazujícího dokumentu se schvaluje až potom. Kdo chce
  souvislou platnost, vyřadí staré dokumenty až po schválení nových (import bez `retireReplaced`, vyřazení ručně).
