# ADR-266: Model prostředí pro další systémy řízení

Stav: **přijato** (v1.179.0). Navazuje na ADR-254 (vzorové katalogy systémů řízení), ADR-253 (hierarchie a systémy
řízení u rizik) a ADR-259 (model prostředí).

## Kontext

Model prostředí (v1.172) skládá strom kybernetických rizik ze schopností a scénářů z dat. Organizace s integrovaným
systémem řízení potřebují stejnou strukturu i pro kvalitu, životní prostředí, BOZP a energii. Technická data jako
u kybernetiky tu nejsou; oporou je vzorový katalog hrozeb (v1.167) s kategoriemi a rizika označená systémem řízení.

## Rozhodnutí

1. Strom na systém (`qms`, `ems`, `ohs`, `enms`): strategické riziko systému (pevný název) → oblasti = kategorie
   hrozeb vzorového katalogu (kódy `QMS-`, `ENV-`, `OHS-`, `EN-` podle prefixu sady) → provozní uzly:
   - neuzavřené provozní riziko se systémem v `systems` a bez klíče modelu: oblast podle kategorie hlavní hrozby,
     jinak „Ostatní rizika systému“; akce *zařadit* (bez nadřazeného), *už na místě* (pod oblastí modelu),
     *jinde* (jiné nadřazené – nemění se),
   - hrozba katalogu, kterou žádné neuzavřené riziko společnosti nemá jako hlavní: *nové riziko*.
2. Kořen a oblasti se ukládají s `model_key` `ms:<systém>:root` / `ms:<systém>:area:<slug kategorie>` (slug max. 40
   znaků, sloupec má 60); provozní rizika klíč nedostávají. Založení jde přes běžné API rizik (kontroly, audit).
3. Úroveň oblasti a kořene je nejhorší úroveň dětí – jen orientačně, hodnotí vlastník.
4. Výchozí výběr v UI: kořen, oblasti a zařazení; nepokryté hrozby jen na výslovný výběr (katalog má desítky
   položek a ne všechny se organizace týkají).
5. Stavba stromu je čistá funkce `buildMsModelTree` ve sdíleném balíčku; kybernetický model se nemění.

## Důsledky

- Bez migrace. Simulace „co kdyby“, revize AI a bariéry ze schopností jsou jen u kybernetického modelu.
