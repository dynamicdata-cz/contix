# ADR-269: Moje rizika dnes

Stav: **přijato** (v1.182.0). Navazuje na ADR-058 (podněty), ADR-257/262 (KRI) a ADR-268 (průvodce).

## Kontext

Vlastník rizika musel úkoly hledat na několika místech: podněty v detailu rizika, KRI na záložce, akce v plánu
zvládání. Povinnosti (ADR-262) připomínaly, ale rozhodnutí se dělalo jinde.

## Rozhodnutí

1. `GET /api/risks/today` vrací pro rizika pozic, které uživatel zastává (`position_holders`), čtyři seznamy:
   k přehodnocení (podněty > 0 nebo propadlé pravidelné hodnocení), ruční KRI ve stavu `stale` / `none`, akce
   plánu zvládání po termínu (plánované / rozpracované) a neakceptovatelná rizika bez rozhodnutí o zvládání.
   `?all=1` jen s `risks:write` (správce rizik) – všechna otevřená rizika společnosti.
2. Stránka akce neprovádí po svém: volá existující endpointy (`POST /:id/review`, `POST /kris/:id/values`,
   `PATCH /actions/:id`) – stejná oprávnění vlastníka a stejná auditní stopa.
3. Oprava zprávy pro vedení: počty podnětů se počítají přes `riskTriggers` (dříve se nepředávaly).

## Důsledky

- Bez migrace. Automatické KRI (z dat CONTIX) se na stránce neobjeví – zapisují se samy.
