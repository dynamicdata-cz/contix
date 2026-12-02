# ADR-225: Denní předávka směny SOC

Stav: **přijato** (v1.136.0) – navazuje na ADR-055 (upozornění SOC) a ADR-051 (AI triáž).

## Kontext

Tým SOC si při střídání směn předává stav ústně nebo v chatu. Co bylo nové, co se eskalovalo, které případy
nemají řešitele a co je po lhůtě, CONTIX zná – ale jen na obrazovkách.

## Rozhodnutí

1. `buildHandover` sestaví pro společnost přehled za posledních 24 h: nové alerty podle závažnosti, eskalace
   na incident, uzavřené (skutečný útok / falešný poplach), otevřené alerty a případy (bez analytika, po lhůtě SLA),
   pět nejzávažnějších otevřených alertů mimo případy a **doporučené kroky podle pravidel** (klíče i18n).
2. Nastavení v SOC → Reakce: `handoverHour` (0–23, Europe/Prague; výchozí vypnuto) a `handoverAi` (výchozí ano).
   Plánovač po nastavené hodině pošle e-mail / Teams uživatelům s `soc:read` jednou denně (klíč s datem
   v notification_log). Společnost bez aktivity a bez otevřených alertů/případů se přeskočí.
3. S AI se na začátek přidá krátké shrnutí od modelu (bez jmen osob). Chyba nebo vypnuté AI = předávka bez shrnutí.
4. `GET /api/soc/handover` (náhled, `soc:read`) a `POST /api/soc/handover/send` (ruční odeslání, `admin:settings`).
