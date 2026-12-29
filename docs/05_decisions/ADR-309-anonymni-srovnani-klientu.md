# ADR-309: Anonymní srovnání klientů pro konzultanta

Stav: **přijato** (v1.237.0). Navazuje na konzultantský přehled (ADR-215) a vývoj klienta v čase (v1.130).

## Kontext

Konzultant má od klientů denní souhrny (jen počty a stav, ADR-215). Klient se často ptá, jak si stojí proti
srovnatelným organizacím. Ruční srovnání je pracné a snadno při něm unikne údaj jiného klienta.

## Rozhodnutí

1. **`buildConsultantBenchmark`** (shared, čistá funkce): pro každou společnost klienta vybere srovnatelné společnosti
   **jiných** klientů se stejným profilem (porovnání bez ohledu na velikost písmen a mezery). Je-li jich méně než
   `CONSULTANT_BENCH_MIN_PEERS` (3), použije všechny společnosti ostatních klientů; ani tak ne → bez srovnání.
2. Ukazatele: míra shody, stávající zralost (vyšší = lepší), povinnosti po termínu, podíl neošetřených rizik, úkoly
   plánu po termínu, hlášení incidentů po lhůtě (nižší = lepší). Pro každý medián, 25. a 75. percentil (lineární
   interpolace) a „lepší než X %“ (horší hodnoty + polovina shodných). Ukazatel s méně než 3 hodnotami se nesrovnává.
3. **`GET /api/admin/consultant/clients/:id/benchmark`** a **`…/benchmark.html`** (admin:settings) – data a
   jednostránkový tiskový výstup. Odpojení klienti se do srovnání nepočítají.
4. **UI:** blok v detailu klienta v konzultantském přehledu s odkazem na tiskový výstup.

## Důsledky

- Bez migrace; počítá se při čtení z posledních souhrnů. Výstup obsahuje jen agregace – žádné názvy ani hodnoty
  jednotlivých ostatních klientů; minimum 3 hodnot brání zpětnému dopočtu jednoho klienta.
- Kvalita závisí na vyplněném profilu u zákazníka; bez profilu se srovnává se všemi.
