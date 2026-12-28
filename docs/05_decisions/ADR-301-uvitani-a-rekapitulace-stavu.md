# ADR-301: Uvítání a rekapitulace stavu na Přehledu

Stav: **přijato** (v1.229.0). Navazuje na Přehled (ADR-196 technické karty jedním dotazem) a úvodní stránku
podle role (ADR-299).

## Kontext

Přehled ukazoval desítky dlaždic po oblastech. Odpověď na otázku „hoří něco?“ si uživatel musel poskládat sám
z dlaždic, KPI a fronty úkolů.

## Rozhodnutí

1. **Karta „Jak jsme na tom“** nahoře na Přehledu (jen pro jednu společnost, ne v souhrnu skupiny): pozdrav
   podle denní doby, datum, společnost, jedna věta souhrnu a seznam položek s odkazem.
2. **`buildBriefing`** (`shared/briefing.ts`) je čistá funkce nad daty, která Přehled už načítá: souhrn Přehledu,
   technické karty, souhrn zranitelností a rizik, Moje práce a počet neposouzených varování NÚKIB (stejný dotaz
   a cache jako odznak v menu). Žádný nový endpoint, nic se neukládá.
3. **Hoří:** vaše úkoly po termínu, neposouzené bezpečnostní události, kritické alerty SOC a alerty po lhůtě,
   neposouzená varování NÚKIB, zneužívané zranitelnosti (KEV), kritické nálezy identit a monitoringu, vypršelé
   certifikáty, selhané kontroly provozu, závažné neshody z auditu. **Pozor:** úkoly na dnešek, otevřené incidenty,
   alerty bez řešitele, zranitelnosti po termínu, chyby zdrojů identit, brzy končící certifikáty, varování provozu,
   zjištění auditu po termínu, nepřijatelná rizika bez ošetření, rizika k přehodnocení, významné změny ISMS, DPIA.
4. Oblast, kterou uživatel nevidí (modul vypnutý, chybí oprávnění), má vstup null – nehodnotí se a nepočítá se
   do „ostatní oblasti jsou v pořádku“.
5. Pozdrav je bez oslovení jménem – správný 5. pád jména nejde spolehlivě odvodit.

## Důsledky

- Nové hlídané téma = vstup a pravidlo v `buildBriefing` a i18n klíč `brief.*`.
