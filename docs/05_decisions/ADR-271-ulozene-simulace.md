# ADR-271: Předvolby a uložené simulace „co kdyby“

Stav: **přijato** (v1.184.0). Navazuje na ADR-263 (simulace) a ADR-267 (zpráva pro vedení).

## Kontext

Simulace se po přepočtu ztratila a nastavovat schopnosti po jedné bylo zdlouhavé. Vedení potřebuje vidět, co
investice přinese, ve zprávě, ne v aplikaci.

## Rozhodnutí

1. Předvolby `SIM_PRESETS` (sdílený balíček) – osm častých investic a výpadků; volba nastaví schopnosti a spočítá.
2. Uložená simulace = název, přepsané schopnosti a výsledek v době uložení (strategické riziko, počty, ALE), autor
   a čas. Ukládá se do nastavení (`app_settings`, klíč `risks.simulations.<společnost>`), nejvýš 20, nejnovější
   první – bez migrace. Ukládat a mazat smí `risks:write`, číst `risks:read`.
3. Výpočet simulace je vyčleněný do funkce `simulate` (stejný pro náhled i uložení).
4. Zpráva pro vedení vypíše tři nejnovější uložené simulace.

## Důsledky

- Výsledek uložené simulace se nepřepočítává – je to snímek k datu uložení; *Načíst* spočítá znovu s dnešními daty.
