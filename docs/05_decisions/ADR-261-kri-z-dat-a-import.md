# ADR-261: Ukazatele rizik z dat CONTIX, import CSV a API

Stav: **přijato** (v1.174.0). Navazuje na ADR-257 (KRI u rizik) a ADR-258 (schopnosti).

## Kontext

Ruční zápis hodnot KRI se v praxi neudrží. Část ukazatelů CONTIX zná z vlastních dat (profil schopností), zbytek
pochází z jiných systémů (HR, výroba) – ty potřebují hromadný import a strojový zápis.

## Rozhodnutí

1. Ukazatel má **zdroj** (`risk_kris.source`): `manual` nebo `contix:<klíč>`. Klíče jsou pevný číselník
   (`RISK_KRI_AUTO`) nad metrikami profilu schopností; hodnota = metrika (počet), chybějící podíl v % nebo
   chybějící počet (`autoKriValue`). Bez metriky nebo s nulovým základem se nic nezapíše – nevymýšlíme nulu.
2. Automatické hodnoty zapisuje plánovač jednou denně (poznámka „Automaticky z dat CONTIX“, bez autora); profil
   se měří jednou za společnost a ukazatele s dnešní hodnotou se neměří znovu. Při založení a tlačítkem *Načíst
   teď* se dnešní automatická hodnota nahradí.
3. **Import CSV** je jen pro ruční ukazatele: tolerantní formát (oddělovače, ISO i české datum, desetinná čárka),
   chyby po řádcích, existující datum se nepřepisuje. Zápis z jiného systému používá stávající endpoint hodnot
   s API tokenem (oprávnění k rizikům) – nový mechanismus nevzniká.
4. Podnět k přehodnocení funguje pro všechny zdroje stejně (ADR-257): automatická hodnota zapsaná po hodnocení
   je nová informace.

## Důsledky

- Migrace 0164. Denní měření prodlouží běh plánovače o měření profilu u společností s automatickými ukazateli.
