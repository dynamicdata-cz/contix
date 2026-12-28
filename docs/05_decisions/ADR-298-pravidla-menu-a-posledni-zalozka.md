# ADR-298: Sdílená pravidla menu a poslední záložka celku

Stav: **přijato** (v1.226.0). Navazuje na menu podle role (ADR-296) a pracovní celky menu (ADR-297).

## Kontext

Podmínky, kdo položku menu uvidí, byly zapsané přímo v `Layout.tsx` a podmínky záložek celků v `moduleNav.tsx`.
Profily menu podle role (`NAV_PRIMARY`) jen vyjmenovávaly klíče. Nešlo proto automaticky ověřit, že systémová
role uvidí položky svého profilu. Ve v1.225.1 jsme ručně našli dvě položky, které role kvůli chybějícímu
oprávnění neviděla, a nová kontrola našla třetí: správce IT, který incidenty jen hlásí, měl v profilu
„Incidenty“, ale jeho položka měla jiný klíč (`/incidents/new`), takže se v „Pro vaši roli“ neobjevila.

## Rozhodnutí

1. **`shared/navItems.ts`** je jediné místo s pravidly viditelnosti menu:
   - `NAV_ITEMS`: samostatné položky (klíč = `to` odkazu, pravidlo = oprávnění a moduly, stačí kterékoli);
   - `NAV_UNITS`: záložky pracovních celků (cesta, i18n klíč popisku, pravidlo), klíč celku = první záložka;
   - `navRuleOk`, `navUnitTabs`, `navKeyVisible`, `NAV_KEYS`.

   `Layout.tsx` používá `show(klíč)`, `moduleNav.tsx` k záložkám jen doplní popisky a `visibleTabs` vyhodnocuje
   stejnou funkcí. Položky s podmínkou, kterou nejde zapsat pravidlem (přehled skupiny, AI, administrace,
   portál auditora), zůstávají v `Layout.tsx` a do profilů nepatří.
2. **Test v `unit.test.ts`:** každý klíč profilu je v `NAV_KEYS` a každá systémová role s profilem vidí (se všemi
   moduly zapnutými) všechny položky svého profilu.
3. **Incidenty** mají stálý klíč `/incidents`. Kdo jen hlásí, vidí pod ním „Nahlásit událost“ (`IncidentsLink`).
4. **Poslední záložka celku** (`lib/unitTabs.ts`): položka celku vede na záložku, kde uživatel v celku naposledy
   byl, pokud ji pořád smí vidět, jinak na první viditelnou. Ukládá se jen v prohlížeči (localStorage, chyby
   úložiště se ignorují).

## Důsledky

- Nová položka menu nebo záložka celku = záznam v `navItems.ts`. Profil s položkou, kterou role neuvidí, neprojde testem.
- Zapamatovaná záložka je per prohlížeč, ne per uživatel; na jiném počítači celek začne první záložkou.
