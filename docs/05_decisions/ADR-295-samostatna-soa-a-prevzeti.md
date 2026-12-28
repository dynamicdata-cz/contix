# ADR-295: Samostatné prohlášení o aplikovatelnosti pro každý rámec a převzetí z regulatorního rámce

Stav: **přijato** (v1.223.0). Navazuje na ADR-074 (sledované rámce), ADR-079 (mapování z knihovny rámců)
a ADR-290 (SK 227/2025 jako rámec napevno od v1.222).

## Kontext

Posouzení požadavků (`requirement_assessments`) se vede pro každý požadavek zvlášť, takže každý rámec má
v datech samostatné prohlášení. Stránka SoA ale ukazovala jen jeden rámec s nenápadným výběrem. Nebylo
poznat, že ISO/IEC 27001 nebo DORA je **další prohlášení ke stejným opatřením**, a mapování požadavků se nedalo
použít k jeho založení. Uživatel (auditor a implementátor) vede samostatné prohlášení pro každý předpis
a standard. ISO/IEC 27001 ho vyžaduje vlastní (kap. 6.1.3 d), včetně zdůvodnění vyloučení.

## Rozhodnutí

1. **Záložky na stránce SoA:** regulatorní rámec profilu (`defaultFramework`) první s označením „regulatorní“,
   pak sledované rámce (`inScope`). Ostatní rámce zůstávají ve výběru. Data ani export se nemění.
2. **Převzetí** (`POST /api/controls/soa-prefill`, `controls:write`), zdroj je vždy regulatorní rámec společnosti:
   - **vazby opatření:** `crosswalkItems(…, viaDecree)`, tedy výchozí katalog podle crosswalku vyhlášky a u všech
     opatření mapování z knihovny. U převzetí navíc crosswalk 409/410 podle § požadavků, které opatření už
     pokrývá (`relatedOfRequirement`). `/crosswalk` zůstává beze změny;
   - **neaplikovatelnost:** požadavek cíle bez výslovného posouzení, jehož všechny namapované požadavky zdroje
     jsou neaplikovatelné. Zdůvodnění „Neaplikovatelné podle prohlášení {zdroj}: {§} – {zdůvodnění zdroje}“;
   - **bez vazby:** počet požadavků cíle bez mapování na zdroj, k ručnímu posouzení;
   - bez `apply` jen náhled. Zápis jen doplňuje (`onConflictDoNothing`) a zapíše `soa.prefilled` do auditu.
3. Převzetí z regulatorního rámce do sebe sama vrací 400.

## Důsledky

- Kvalita převzetí závisí na mapování: crosswalk 409 a mapování dodávaných balíčků (SK 227/2025 → 409/410/ISO).
  Mapování je orientační, proto vždy náhled a výsledek kontroluje člověk.
- Převzatý stav shody se neukládá. Odvozuje se z vazeb opatření jako u každého rámce, takže se automaticky
  mění se stavem opatření.
- Opačný směr (ze standardu do regulatorního rámce) a převzetí mezi dvěma standardy zatím nejsou.
