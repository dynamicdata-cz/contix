# ADR-310: Balíčky oprav hardeningu a měření doby opravy

Stav: **přijato** (v1.238.0). Navazuje na nálezy serveru s životním cyklem (ADR-158), katalog hardeningu
(ADR-277, ADR-279) a AI komentář hardeningu (ADR-281). První fáze návrhu „AI v hardeningu a v přehledu“ (H1, H4, H7).

## Kontext

Nálezy hardeningu se řešily po serverech: u 12 serverů se stejnou nesplněnou kontrolou vzniklo až 12 úkolů,
i když jde o jednu změnu konfigurace. Nebylo vidět, která kontrola nejvíc drží skóre dole, ani jak rychle se
nálezy skutečně odstraňují.

## Rozhodnutí

1. **Seskupení** (`groupHardeningFindings`, shared): otevřené nálezy hardeningu (`host_findings.code = hardening`,
   `subject` = ID kontroly) podle společnosti a kontroly. Závažnost a název z katalogu kontrol. Řazení podle
   ztracených bodů (váha závažnosti × počet serverů). Odhad nárůstu skóre serveru = váha kontroly / součet vah
   ověřitelných kontrol serveru.
2. **Balíček = kontrola × technický garant** (`hardening_bundles`, migrace 0176): schvaluje a provádí technický
   garant aktiva (rozhodnutí uživatele 2026-12-30), proto jeden úkol na garanta (`splitByGarant`). Servery bez
   garanta tvoří úkol bez řešitele. Úkol má `sourceKind: "hardening_bundle"`, lhůtu podle závažnosti
   (14 / 30 / 90 dní) nebo zvolenou, popis s postupem a odkazy na servery.
3. **Sloučení**: otevřené úkoly k jednotlivým nálezům balíčku se zruší s poznámkou „sloučeno do balíčku“.
   Nález v otevřeném balíčku nedostane další úkol – ruční ani automatický (`bundledFindingIds`).
4. **Uzavření** (`closeFinishedBundles`): po hlášení agenta, které opraví nálezy, a po ruční změně stavu nálezu.
   Balíček se uzavře, když jsou všechny jeho nálezy opravené, přijaté nebo zamítnuté (smazaný nález = vyřešený).
   Úkol se uzavře jako splněný s počtem ověřených serverů.
5. **Metriky** (`hardeningFixMetrics`): za 90 dní otevřené nálezy a po lhůtě, počet opravených, medián doby od
   `first_seen_at` po `fixed_at` a podíl opravených v lhůtě.
6. **API**: `GET /api/hosts/hardening/bundles` (assets:read, rozsah společností), `POST /api/hosts/hardening/bundles/tasks`
   (assets:write + actions:write ve společnosti). UI: záložka *Balíčky oprav* na Aktiva → Hardening.

## Důsledky

- CONTIX ani agent nic na serverech nemění; ověření je jen další hlášení agenta (agent zůstává jen pro čtení).
- Nálezy nízké závažnosti nejsou nálezy serveru (evaluateHost), proto nejsou ani v balíčcích.
- Další fáze: změna v ISMS z balíčku a výjimka s kompenzačním opatřením (H5, H6), pevné šablony oprav (H2).
