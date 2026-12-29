# ADR-303: Cvičení z vlastních dat

Stav: **přijato** (v1.231.0). Navazuje na cvičení (ADR-066) a dosah výpadku (ADR-302).

## Kontext

Šablony scénářů (ransomware, výpadek cloudu…) jsou obecné. Cvičení má větší hodnotu, když pracuje se skutečnými
systémy, procesy a jejich RTO – účastníci pak ověřují své plány, ne vymyšlenou firmu.

## Rozhodnutí

1. **`buildExerciseDraft`** (`shared/exerciseGen.ts`) – čistá funkce: z dosahu výpadku (`impactFor`), plánů
   kontinuity kryjících zasažené procesy nebo aktiva a otevřených zranitelností z katalogu KEV na zasažených
   aktivech sestaví název, scénář, cíle (obnova procesů do RTO, postup podle plánu, náhradní postup pro procesy
   bez plánu, rozhodnutí o hlášení, komunikace) a vstupy s časem (zjištění, šíření na závislá aktiva, dotaz vedení,
   lhůta hlášení, překročení RTO podle časové osy). Typy: výpadek aktiva, ransomware, výpadek dodavatele.
2. **API:** `GET /api/exercises/suggest` (aktiva, jejichž výpadek nejvíc bolí – podle analýzy odolnosti: nejkratší
   RTO, nejvíc závislých), `POST /api/exercises/generate` – vrací návrh, nic neukládá. Oprávnění bia:write a
   assets:read.
3. **UI:** dialog „Navrhnout z vlastních dat“ s náhledem; vytvoření jde přes běžné `POST /api/exercises`.
4. Texty návrhu jsou česky (stejně jako šablony scénářů v češtině); uživatel je v detailu cvičení upraví.

## Důsledky

- Kvalita návrhu závisí na evidovaných vazbách a BIA, stejně jako dosah výpadku.
