# ADR-256: Bow-tie diagram rizika

Stav: **přijato** (v1.169.0). Navazuje na ADR-253 (hierarchie rizik) a ADR-255 (simulace).

## Kontext

Zákazníci z výroby a BOZP (ISO 45001, 14001) rozebírají rizika metodou bow-tie: příčiny → událost → následky,
s preventivními bariérami před událostí a zmírňujícími za ní. CONTIX má u rizika hrozbu, slabé místo, dotčené
složky C/I/A, navázaná opatření a akce plánu zvládání – diagram z nich jde z velké části sestavit.

## Rozhodnutí

1. Diagram se **skládá při čtení**: příčiny = hrozba a slabé místo rizika + vlastní texty; následky = složky C/I/A,
   které hrozba ohrožuje + vlastní texty; bariéry = navázaná opatření a akce plánu. Uložená je jen uživatelská část
   v tabulce `risk_bowties` (1:1 k riziku, `causes`, `consequences`, `barriers` jako JSON) – žádná kopie dat rizika,
   takže se diagram nerozchází s registrem.
2. **Strana bariéry** (preventivní / zmírňující / nezobrazovat) se ukládá podle id opatření nebo akce. Bez uložení
   ji CONTIX navrhne podle názvu (klíčová slova obnovy, záloh, detekce, monitoringu, reakce, pojištění → zmírňující)
   a diagram návrh odliší čárkovaným rámečkem. Typ opatření (preventivní / nápravné) do katalogu opatření
   nepřidáváme – totéž opatření může být u jednoho rizika preventivní a u jiného zmírňující.
3. Diagram nemění hodnocení rizika; ukládá jen ten, kdo smí riziko upravovat, a změna jde do auditní stopy.
4. Kreslení: HTML karty v pěti sloupcích a SVG vrstva se spojnicemi (Bézierovy křivky) přepočítaná podle skutečných
   rozměrů karet (`ResizeObserver`) – bez knihovny pro grafy.

## Důsledky

- Migrace 0161, vazba `risk_bowties` je v `RELATION_COVERAGE` (detail). Smazání rizika smaže diagram.
- Bariéra může později nést účinnost a sloužit jako vstup simulace „co kdyby“ (ADR-255).
