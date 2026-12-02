# ADR-229: Struktura odkazů – záložky jako podstránky, adresy pod svými moduly

Stav: **přijato** (v1.139.0) – navazuje na ADR-102 (stav filtrů v adrese).

## Kontext

Adresy byly nejednotné: část modulů měla záložky jako podstránky (`/risks/plan`), jiné jako parametr (`/soc?tab=cases`).
Detail alertu ležel přímo pod `/soc/:id` vedle `/soc/cases/…`, detail cyklu hodnocení visel samostatně v `/cycles/:id`,
povinnosti k ohlášení NÚKIB vedly jen na seznam společností a formulář nahlášení události byl na `/incidents/report`.
Kontrola odkazů navíc odhalila mrtvý odkaz `/continuity` (stránka neexistuje).

## Rozhodnutí

1. **Záložky jako podstránky** u SOC, Identit, Povědomí a Trust Center: `/soc/cases`, `/identity/reviews`, `/awareness/certs`,
   `/trust/library`… Výchozí záložka je základní adresa (`/soc`). Hook `usePathTab` (lib/urlState); SOC, Identity a Trust
   používají volitelný parametr (`/soc/{-$tab}`), takže přepnutí záložky stránku nepřekreslí a nepřijde o rozpracovaný stav.
   Drobečková navigace zná všechny záložky (detail případu: SOC › Případy › …).
2. **Detail alertu** `/soc/alerts/:id`. **Cykly hodnocení** `/risks/cycles/:id` a `/bia/cycles/:id`.
   **Nahlášení události** `/incidents/new` (jako u ostatních modulů). Parametr dotazníku `$questionnaireId`.
3. **Ohlášení NÚKIB**: odkazy z Moje práce, e-mailů a funkčních míst vedou na `/admin/companies?company=…#registrace`
   – vybere se společnost a stránka sjede na kartu ohlášení. Karta je dál jen pro správce (`admin:settings`).
4. **Staré adresy fungují dál**: `?tab=` se přesměruje na podstránku (ostatní parametry zůstanou), `/soc/:id` → `/soc/alerts/:id`,
   `/cycles/:id` → podle druhu cyklu, `/incidents/report` → `/incidents/new`. Odkazy v odeslaných e-mailech a záložkách se nerozbijí.
5. **Test odkazů** (review.test): každý odkaz do aplikace v kódu serveru a sdílených typů musí odpovídat existující stránce
   (ne staré adrese s přesměrováním). Opraven mrtvý odkaz `/continuity` → `/bia`.
6. **Beze změny** (vědomě): `/compliance-path` a `/tags` jsou průřezové (přes všechny moduly), zůstávají v kořeni.
   `/suppliers/locations` (kde dodavatelé zpracovávají data) a `/assets/locations` (fyzické lokality) jsou různé evidence.
   Ostatní moduly (bezpečnostní testy, CRA, scénáře rizik) zatím drží záložky v `?tab=` – převedou se, až se budou upravovat.
