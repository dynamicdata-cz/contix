# ADR-296: Menu podle role a přehled pro vedení

Stav: **přijato** (v1.224.0). Navazuje na předvolby uspořádání menu z v1.196 (rozbalení skupin), na filtrování
menu podle oprávnění a modulů a na Zprávu pro vedení (ADR-086, ADR-217).

## Kontext

Menu se filtrovalo jen podle oprávnění a zapnutých modulů. To řeší, co role **smí**, ne co **potřebuje**.
Role se širokým čtením (CISO, manažer, auditor, čtenář) viděly přes 40 položek ve stejném pořadí jako admin.
Předvolba z v1.196 jen sbalovala skupiny a uživatel si ji musel najít a zapnout sám. Pro jednatele, který
nese odpovědnost za kybernetickou bezpečnost, ale není odborník, chyběla role i srozumitelná úvodní stránka.

## Rozhodnutí

1. **Profily menu** (`shared/navProfiles.ts`):
   - profily jsou `management`, `manager`, `auditor`, `soc`, `it` a `privacy`;
   - každý profil má seřazený seznam cest odkazů menu (`NAV_PRIMARY`);
   - profil se odvozuje ze systémových rolí uživatele (`ROLE_NAV_PROFILE`, `navProfilesForRoles`);
   - admin, role bez profilu i vlastní role mají celé menu; s více rolemi se položky sloučí.
2. **Menu:** sekce „Pro vaši roli“ nahoře. Bere položky z registru, který plní skupiny při vykreslení, takže jen to,
   co role smí a co je zapnuté. Ostatní skupiny jsou pod „Další“, sbalené skryté, ale v DOM kvůli rychlému
   hledání. Skupina s otevřenou stránkou je vidět vždy. Položky z role se ve skupinách neopakují. **Oprávnění
   se nemění** a dál rozhodují o dostupnosti stránek i API.
3. **Přepnutí profilu** (uživatelská nabídka → Menu podle role, předvolba v prohlížeči):
   - `auto` (podle rolí), `all` (celé menu) nebo jeden profil;
   - admin si tak prohlédne menu jiné role. Mění se jen uspořádání, je to pohled, ne zosobnění uživatele;
   - staré předvolby z v1.196 se převedou (ciso → manager, compact → auto).
4. **Systémová role „Vedení / statutární orgán“** (`management`): čtení ISMS, rizik, opatření, incidentů, auditů,
   dokumentů, BIA a dodavatelů, schvalování dokumentů, vlastní povinnosti, AI. Bez technických modulů a bez
   zápisu. U existujících instalací ji doplní `ensureSystemRoles`.
5. **Přehled pro vedení** (`/leadership`):
   - stejná data jako Zpráva pro vedení za 30 dní;
   - celkový stav a „k rozhodnutí“ (sdílený `ExecutivePanel`) a položky čekající na schválení;
   - lidské shrnutí (`plainItems`): plnění předpisu, rizika, incidenty, plán, audity a termíny, u každého proč na tom
     záleží;
   - uživatel jen s profilem Vedení (bez ruční předvolby) se z `/` přesměruje sem.

## Důsledky

- Seznam položek profilů je kód. Úpravu profilů pro organizaci (administrace) lze doplnit později, zatím stačí
  přepnutí a oblíbené položky.
- Slučování stránek do pracovních celků se záložkami (Shoda, Nálezy, Předpisy) je další krok. Adresy se nemění.
- Texty přehledu pro vedení záměrně necitují konkrétní paragrafy. Odpovědnost vedení vysvětluje obecně a
  podrobnosti nechává na manažerovi kybernetické bezpečnosti.
