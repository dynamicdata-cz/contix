# ADR-212: Graf aktiv a lokality po úrovních

Stav: **přijato** (v1.121.0) – navazuje na ADR-063 (graf vazeb) a ADR-198 (lokality, racky).

## Kontext

V grafu vazeb byly budovy a místnosti ve vrstvě „Lidé, dodavatelé a prostory“, racky ve vrstvě „Síť“
a umístění („umístěno v“) se kreslilo stejně jako technická závislost. Hierarchie budova › místnost › rack ›
zařízení nebyla vidět. V Lokalitách navíc vznikaly „lokality“ pojmenované jako racky.

## Rozhodnutí

1. Nová vrstva `premises` (Prostory) – aktiva typu `facility` a `rack`; vrstva `people` jen lidé a dodavatelé.
2. Hrana `placed` („Umístěno v“) = technická závislost `located_in`; vlastní barva a čára, lze ji v grafu
   vypnout a odebrat jako ostatní závislosti.
3. V pásu Prostory jsou řádky podle hloubky umístění (`placementDepth`, `layoutGraph` volba `rowGroup`):
   budovy nahoře, pod nimi patra, místnosti a racky.
4. Lokality: tlačítko „Nový rack“ založí aktivum typu rack a rovnou ho umístí; formulář lokality upozorní,
   když název vypadá jako rack (`looksLikeRack`).

## Důsledky

- Uložené filtry vrstev v prohlížeči neznají novou vrstvu – zobrazí se, protože výchozí výběr obsahuje všechny.
