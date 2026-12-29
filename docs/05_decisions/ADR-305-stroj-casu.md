# ADR-305: Stroj času

Stav: **přijato** (v1.233.0).

## Kontext

Auditor, kontrolor i soud se ptají, jak to bylo k určitému dni (den auditu, den incidentu). CONTIX počítá stav
při čtení a auditní log ukládá jen nové hodnoty (vstup změny), ne původní stav – zpětné dopočítání by nebylo
spolehlivé. Dokumenty mají historii verzí s datem schválení a účinnosti.

## Rozhodnutí

1. **Denní snímek** (`state_snapshots`, jeden na společnost a den): rizika (úroveň a skóre včetně zbytkového podle
   metodiky společnosti, stav, ošetření), opatření (stav, účinnost), požadavky hlavního rámce režimu (použitelnost,
   míra shody). Ukládá plánovač jednou denně; retence 400 dní denně, starší jen první den v měsíci (`keepSnapshotDay`).
2. **Pohled k datu** `GET /api/history?date=` (controls:read nebo risks:read nebo policies:read; oblasti podle
   oprávnění): nejbližší snímek ≤ datum proti dnešnímu stavu (`diffState`), míra shody tehdy/dnes (`complianceRate`).
   Dokumenty přesně z `policy_versions`: verze schválená a účinná k danému dni proti dnes platné.
3. **UI** Audity → Stroj času: datum, souhrn, záložky Rizika / Opatření / SoA / Dokumenty, změny zvýrazněné.
4. Bez snímku pro daný den to stránka řekne a ukáže jen dokumenty – nic se nevymýšlí.

## Důsledky

- Historie rizik, opatření a SoA začíná nasazením verze 1.233. Migrace 0174: tabulka `state_snapshots`.
