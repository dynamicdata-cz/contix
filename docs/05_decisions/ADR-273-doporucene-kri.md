# ADR-273: Doporučené ukazatele rizik

Stav: **přijato** (v1.186.0). Navazuje na ADR-257, ADR-261 (KRI z dat CONTIX) a ADR-265 (schopnosti rizika).

## Kontext

Automatické KRI (v1.174) musel uživatel vybírat ze seznamu a sám nastavit prahy. U rizik ze scénářů přitom CONTIX
ví, které schopnosti riziko zmírňují, a tedy i které ukazatele dávají smysl.

## Rozhodnutí

1. Schopnosti rizika: ze šablon přijatých / navázaných scénářů; u oblasti Modelu prostředí ze šablon oblasti, u
   kořene ze všech (společná funkce s bow-tie).
2. Doporučení = automatické KRI (`RISK_KRI_AUTO`), jejichž schopnost riziko zmírňuje a které riziko ještě nemá;
   výchozí prahy `RISK_KRI_SUGGEST` (procenta 5–20 / 15–50, počty 1 / 3–10), směr „víc je horší“, frekvence měsíčně;
   dnešní hodnota z profilu schopností.
3. Přidání volá běžné založení KRI (`POST /:id/kris`) – stejná oprávnění a audit.

## Důsledky

- Bez migrace. Ruční rizika bez scénářů doporučení nemají.
