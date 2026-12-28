# ADR-299: Úvodní stránka podle role, odznaky „čeká na vás“ a hledání záložek

Stav: **přijato** (v1.227.0). Navazuje na menu podle role (ADR-296), pracovní celky (ADR-297) a sdílená
pravidla menu (ADR-298).

## Kontext

- Uživatel jen s rolí Vedení byl z Přehledu přesměrován na Přehled pro vedení vždy, i když na Přehled klikl
  záměrně. Ostatní role začínaly vždy na Přehledu, i když denně pracují jinde (SOC, aktiva, opatření).
- Odznak u položek menu měly jen Moje povinnosti, Předpisy (varování NÚKIB) a Identity a přístupy. Z menu
  nebylo vidět, ve kterém celku na uživatele něco čeká.
- Rychlé hledání (Ctrl+K) četlo stránky z vykresleného menu, takže po sloučení do celků nenašlo stránky,
  které jsou jen záložkou (SOC 2, cvičení, Informační servis…).

## Rozhodnutí

1. **Úvodní stránka** (`NAV_HOME`, `navHomeFor` v `shared/navItems.ts`, `lib/homePage.ts`):
   - podle prvního profilu menu: vedení → Přehled pro vedení, SOC → SOC, správce IT → Aktiva, auditor → Opatření,
     manažer a pověřenec → Přehled;
   - v profilu si uživatel zvolí „podle role“, Přehled nebo kteroukoli položku menu, kterou vidí (prohlížeč);
     nedostupná volba = Přehled;
   - přesměruje se **jen jednou** po otevření karty / přihlášení a jen když aplikace začíná na Přehledu
     (`noteStartPath`, `startRedirect`, příznak v sessionStorage, po odhlášení se vynuluje). Odkaz na konkrétní
     stránku i pozdější kliknutí na Přehled vedou tam, kam vedou.
2. **Odznaky „čeká na vás“** (`OBLIGATION_NAV`, `obligationNavCounts`): z fronty Moje práce, kterou menu už
   načítá (žádný další dotaz). Úkol se přiřadí k položce menu podle druhu (akce a přehodnocení rizik → Rizika,
   schválení a seznámení s dokumenty → Dokumentace, testy opatření → Opatření, dotazníky dodavatelů → Dodavatelé…).
   Počítají se úkoly s termínem do týdne a po termínu (jako odznak Moje povinnosti), červeně, je-li něco po termínu.
   Předpisy a Identity a přístupy si nechávají své odznaky.
3. **Ctrl+K hledá i záložky** modulů a celků (Opatření, Aktiva, Rizika a všechny celky). Záložky se filtrují stejnými
   pravidly (`visibleTabs`); záložky Opatření, Aktiv a Rizik jen tomu, kdo modul vidí v menu. U výsledku je
   „záložka v …“.

## Důsledky

- Vedení už na Přehled pro vedení nepřesměrovává každé kliknutí na Přehled, jen otevření aplikace.
- Volba úvodní stránky je per prohlížeč (stejně jako menu podle role a vzhled).
- Nový druh úkolu v Moje práce → zvážit zařazení do `OBLIGATION_NAV`.
