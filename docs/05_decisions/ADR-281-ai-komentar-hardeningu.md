# ADR-281: AI komentář hardeningu podle role serveru

Stav: **přijato** (v1.194.0). Navazuje na [ADR-278](ADR-278-utoky-a-kontext-hardeningu.md), [ADR-280](ADR-280-metodiky-hardeningu.md)
a vzor plánu oprav nálezů ([ADR-163](ADR-163-kvalita-dat-plan-oprav.md)).

## Kontext

Kontextové skóre a pořadí oprav (ADR-278) jsou pravidla. Správce ale potřebuje i komentář: co je pro roli serveru
podstatné (řadič domény vs. webový server), které kontroly vyřeší jedna změna a co může oprava rozbít.

## Rozhodnutí

1. **Role serveru**: role z agenta (`os.role`, řadič domény) a `hostServiceRoles` – orientační odhad služeb z naslouchajících
   portů mimo loopback a názvů procesů (adresář, web, databáze, pošta, DNS, sdílení, kontejnery, VPN, vzdálená správa,
   monitoring). Zobrazí se i u skóre hardeningu.
2. **Vstup pro model** (`hardeningAdviceRequest`): OS, role, služby, druh zóny, dostupnost z internetu, kritičnost, profil
   metodiky, skóre a nejvýš 40 nesplněných kontrol (pseudonymy K1…) s ID, závažností, očekávaným stavem, technikami ATT&CK,
   KEV, kontextovým faktorem a ANSSI. **Neposílá se** název serveru, FQDN, IP, zjištěné hodnoty (jména účtů, cesty),
   název zóny ani aktiva.
3. **Odpověď** (`parseHardeningAdvice`): JSON se summary, roleNotes, steps (refs, why, effort) a caveats; odkazy se mapují
   zpět na ID kontrol, neznámé a opakované se zahodí, krok bez platného odkazu se vypustí.
4. **Uložení**: `app_settings` klíč `hardening.advice.<server>.<jazyk>` (poslední rozbor) – bez migrace. Pohled doplní
   úkoly kroků, počet stále nesplněných kontrol kroku a nové nesplněné kontroly od rozboru.
5. **Úkoly** jen na pokyn (`POST /hosts/:id/hardening-advice/tasks`, oprávnění `actions:write`): řešitel = technický garant
   aktiva (`technicalAssignee`), termín podle náročnosti (`FINDING_PLAN_DUE_DAYS`), priorita podle nejzávažnější kontroly;
   krok s jednou kontrolou se naváže na nález hardeningu (`host_finding`).
6. Oprávnění: čtení `assets:read`, rozbor `ai:use` ve společnosti serveru, úkoly `actions:write`. Audit
   `host.hardening_advice` a `host.hardening_advice_tasks`.

## Důsledky

- Výstup je návrh; pravidlové pořadí oprav (ADR-278) zůstává vedle něj.
- Odhad služeb je orientační (port 443 může být i jiná služba než web) – model o tom ví z popisu.
