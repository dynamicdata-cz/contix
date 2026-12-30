# ADR-312: Změna v ISMS a výjimka s kompenzačním opatřením z balíčku oprav

Stav: **přijato** (v1.240.0). Navazuje na balíčky oprav hardeningu (ADR-310), řízení změn v ISMS (§ 11 vyhlášky)
a přehled výjimek s kompenzačními opatřeními (ADR-039, ADR-107). Druhá fáze návrhu „AI v hardeningu“ (H5, H6).

## Kontext

Balíček oprav (ADR-310) vytvořil úkol garantovi, ale změna konfigurace na více serverech je změna, kterou má
ISMS evidovat (kdo ji schválil, plán návratu, dotčená aktiva). A u části serverů opravu provést nejde (aplikace
vyžaduje původní nastavení) – pak je potřeba výjimka s důvodem, termínem a kompenzací, ne nekonečně otevřený úkol.

## Rozhodnutí

1. **Změna v ISMS z balíčku** (`createBundleChange`, `POST /api/hosts/hardening/bundles/change`, assets:read +
   isms:write): jen když existuje otevřený balíček kontroly. Jedna změna na kontrolu a společnost, uložená
   v `hardening_bundles.change_id` (migrace 0178) u všech otevřených balíčků; opakované volání vrátí existující.
   Změna: technická, „navržená“, `affectsSecurity`, vlastník = funkční místo z úkolu balíčku, plánované datum =
   nejbližší termín úkolu, navázaná aktiva serverů. Text (`bundleChangeDraft`) skládá CONTIX z katalogu kontrol –
   žádná AI, pravidla mají přednost (zásada návrhu).
2. **Výjimka** (`createBundleException`, `POST /api/hosts/hardening/bundles/exception`, assets:write): vybrané
   otevřené nálezy téže kontroly a společnosti → stav „accepted“ s důvodem (≥ 10 znaků), termínem (zítra až
   `HARDENING_EXCEPTION_MAX_DAYS` = 366 dní) a poznámkou o kompenzaci; volitelně kompenzační opatření z registru
   (`exception_controls`, stejně jako u ostatních výjimek). Úkoly k nálezům se zruší; balíček, kde jsou všechny
   nálezy opravené nebo přijaté, se uzavře (`closeFinishedBundles`). Po termínu nález znovu otevře existující
   `reopenExpiredHostFindings`.
3. **Typická kompenzační opatření** (`HARDENING_COMPENSATIONS`) podle oblasti kontroly – pevný text, uživatel je
   jen kliknutím přidá a upraví.

## Důsledky

- Výjimku uděluje uživatel s assets:write ve společnosti (v praxi technický garant nebo manažer KB); kdo ji udělil,
  je u nálezu i v auditním logu.
- Stav změny se po opravě sám nemění – schválení a provedení změny zůstává v řízení změn ISMS.
