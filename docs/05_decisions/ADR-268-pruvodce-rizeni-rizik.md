# ADR-268: Průvodce řízením rizik

Stav: **přijato** (v1.181.0). Navazuje na ADR-114, ADR-253, ADR-257, ADR-259 a ADR-267.

## Kontext

Řízení rizik má v CONTIXu mnoho obrazovek (scénáře, schopnosti, model, hierarchie, bow-tie, KRI, simulace, zpráva).
Uživatel nevěděl, v jakém pořadí je použít a kde je organizace hotová.

## Rozhodnutí

1. Stránka *Rizika → Postup* s devíti kroky v pevném pořadí; stav každého kroku se počítá při načtení z dat
   (`GET /api/risks/scenarios/guide`), nic se neukládá a nic se neodškrtává ručně.
2. Pravidla „hotovo“: aktiva – existují primární aktiva a všechna mají C/I/A; schopnosti – žádná neznámá; scénáře –
   existují návrhy a žádný není nerozhodnutý; strom – existuje strategické riziko a žádné riziko není mimo strom;
   vlastníci a hodnocení – žádné otevřené riziko bez vlastníka / provozní bez hodnocení; zvládání a KRI – každé
   vysoké a kritické riziko má rozhodnutí o zvládání / ukazatel (bez vysokých rizik hotovo); zpráva – existuje
   strategické riziko.
3. Každý krok vede odkazem na místo, kde se dělá; první nehotový je „další krok“.

## Důsledky

- Bez migrace. Výpočet měří profil schopností (jako stránka scénářů), načtení trvá o něco déle.
