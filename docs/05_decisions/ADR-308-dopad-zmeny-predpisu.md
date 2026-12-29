# ADR-308: Dopad změny předpisu napříč společnostmi a úkoly vlastníkům jedním krokem

Stav: **přijato** (v1.236.0). Navazuje na sledování legislativy a posouzení změn.

## Kontext

Posouzení změny předpisu ukazovalo dotčené požadavky, opatření a dokumenty jen v aktivní společnosti. Úkoly se
zakládaly ručně po jednom, takže u rozsáhlé novely se snadno na některé opatření nebo dokument zapomnělo. Konzultant
nebo holding, který stejnou změnu řeší u více společností, neviděl, kde je dopad největší a kde je posouzení hotové.

## Rozhodnutí

1. **`planLegalBulkTasks`** (shared): z dotčených opatření a dokumentů sestaví úkoly – název s předpisem a kódem,
   popis s odkazy na změněné požadavky, vlastník = pozice vlastníka opatření / dokumentu. Položky, které už úkol
   z téhož posouzení mají (`controlId` / `policyId`), přeskočí.
2. **`POST /api/legislation/reviews/:id/tasks/bulk`** (legislation:read + `canEditReview`, ne u uzavřeného posouzení,
   volitelný termín) – založí naplánované úkoly a vrátí počet vytvořených a přeskočených.
3. **`GET /api/legislation/reviews/:id/companies`** – posouzení téže změny ve všech společnostech, kde má uživatel
   `legislation:read` (ne jen v aktivní), se stavem, mírou dopadu, počty dotčených opatření a dokumentů a otevřených
   úkolů; řazeno podle rozsahu dopadu.
4. **UI:** blok „Úkoly vlastníkům dotčených opatření a dokumentů“ pod úkoly posouzení a karta „Dopad ve společnostech“
   (jen při dvou a více společnostech) s tlačítkem pro hromadné úkoly v řádku.

## Důsledky

- Bez migrace. Hromadné úkoly v jiné společnosti hlídá stejné oprávnění jako ruční založení (`canEditReview` v cílové
  společnosti), přehled napříč společnostmi nic neodhalí mimo společnosti s `legislation:read`.
- Opatření nebo dokument bez vlastníka dostane úkol bez odpovědné pozice – je vidět v seznamu úkolů a lze ho doplnit.
