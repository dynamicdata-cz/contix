# ADR-270: Akce přímo z problému

Stav: **přijato** (v1.183.0). Navazuje na ADR-114, ADR-258, ADR-264, ADR-265 a ADR-266.

## Kontext

CONTIX ukazoval, že je schopnost slabá nebo bariéra neověřená, ale co s tím udělat, musel uživatel dohledat sám.

## Rozhodnutí

1. `capabilityFixes` (sdílený balíček, čistá funkce) převádí metriky schopnosti na kroky s počtem a odkazem
   (chybějící = `total − value`, jinak hodnota metriky). Silná schopnost nemá kroky; neznámá bez metrik dostane
   „připojte zdroj, nebo deklarace“ (u segmentace a firewallu odkaz na zóny).
2. Bow-tie: u opatření s účinností `unknown` / `ineffective` odkaz *Naplánovat test* – `POST /api/assurance/tests`
   (provozní, inspekce, termín za 30 dní, název s opatřením). Oprávnění jako u testů (`controls:test` nebo
   `controls:write`); bez nich se odkaz nezobrazí.
3. Model systému řízení bez katalogu: tlačítko doplnění katalogu volá existující import (`risks:catalog`).

## Důsledky

- Bez migrace a bez nových endpointů. Texty kroků jsou v balíčcích `rsc.fix.*`.
