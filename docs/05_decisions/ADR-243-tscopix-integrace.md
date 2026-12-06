# ADR-243: Integrace s TscopiX (evidence a ovládání běhů)

Stav: **přijato** (v1.153.0). Podklad: `docs/03_api/contix-handoff.md`, `contix-strana-zadani.md`, `evidence-contract.md`
a `evidence.schema.json` v repozitáři TscopiX (stav k 2026-12-04, commit e5f637a).

## Kontext

TscopiX je samostatný komerční produkt DynamicData (autorizovaný orchestrátor testů, deterministické vektory).
S CONTIXem (AGPL) se propojuje **jen přes API přes síťovou hranici** – API hranice je licenční hranice (ADR-003
TscopiX). CONTIX přijímá evidenci a ovládá běhy. CONTIX už má bezpečnostní testy (ADR-153): rozsahy se schválením
a podkladem, běhy, nálezy s mapováním na aktiva, CVE do zranitelností, úkoly a vazbu na opatření.

## Rozhodnutí

1. **Engagement = rozsah testů.** Rozsah dostal `engagement_code` (jedinečný ve společnosti) a `authorization_ref`
   (LOA). Evidence musí nést stejné ID i doklad, rozsah musí být schválený, platný a běh musí začít v jeho platnosti.
2. **Servisní token** je připojení `connections.kind = 'tscopix'` vázané na jednu společnost (token `ctxt_…`, v DB jen
   SHA-256, zobrazí se jednou; lze vydat nový). Stejné připojení drží adresu a token control API TscopiX (šifrovaně)
   a katalog vektorů (TscopiX ho zatím přes API nevystavuje).
3. **Příjem** `POST /api/v1/evidence:submit` mimo session a CSRF. Pořadí kontrol: token (401) → Idempotency-Key
   a dřívější dávka (shodné tělo = uložená odpověď, jiné = 409) → schéma (400, `strict` jako
   `additionalProperties: false`) → engagement (403) → mapování. Cíl mimo rozsah se neuloží (`out-of-scope`), cíl bez
   aktiva se uloží bez aktiva (`unknown-asset`, ruční přiřazení jako u sondy). Když nejde napárovat žádný nález → `422`
   a nic se neuloží (po doplnění aktiv lze poslat znovu se stejným klíčem). Jinak `202` s `problems`.
4. **Nálezy** jdou do `sec_test_findings` s `testId = tscopix.<nástroj>`, kód = `ref` nebo název; stejný klíč a pravidla
   znovuotevření jako u sondy. Běh `sec_test_runs.source = 'tscopix'`, `external_id` = ID běhu TscopiX (jedinečné
   ve společnosti a zdroji). Automatické označení „opraveno“ se u TscopiX nedělá – kontrakt v1 neposílá seznam
   otestovaných cílů bez nálezu.
5. **Ovládání**: `POST /api/security-tests/tscopix/runs` ověří rozsah (schválený, s engagementem, cíle v rozsahu)
   a vektor z katalogu a zavolá `POST /api/v1/runs`; stav `…/refresh` (`GET /api/v1/runs/{id}`), zastavení
   `…/cancel` (`POST /api/v1/runs/{id}/cancel`, podle skutečné implementace TscopiX – zadání uvádí i `:cancel`).
   Stav z TscopiX nepřepíše běh, do kterého už přišla evidence. Stav se načítá na vyžádání (UI každých 10 s, dokud běh
   běží); webhook je mimo rozsah.

## Nesoulady se stranou TscopiX (k vyřešení v TscopiX)

- Control API po doběhnutí **evidenci samo neposílá** (`controlapi.execute` jen mění stav) – handoff tvrdí opak.
- Evidence používá jiné ID běhu (`RUN-<engagement>-<unix>`) než control API (`RUN-<n>`); CONTIX spáruje běh
  s evidencí jen při shodném ID.
- Běhy drží TscopiX v paměti – po restartu vrátí `GET /runs/{id}` 404.
- Katalog vektorů ani schvalování invazivních kroků control API zatím nevystavuje (`approval.AutoGate`).

## Ověření

API test (fake control API): 401/400/403/409/422/202, idempotence, mapování na aktivum, CVE do zranitelností, start,
stav a zrušení běhu, vypnutý token. E2E: založení připojení v UI, servisní token, dávka evidence, nález v přehledu.

## Doplnění

- v1.154.0 (ADR-244): kontrakt 1.1 – volitelný subjekt nálezu (účet AD), vazba na modul Identity; účty nejsou aktiva.
- v1.156.0 (ADR-246): pull protokol pro sondu za firewallem (heartbeat, fronta úloh, stav, schválení kroků, zrušení).
- v1.157.0 (ADR-247): katalog vektorů v CONTIXu, sonda ho stahuje (`GET /api/v1/sondy/vektory`, ETag).
- v1.159.0 (ADR-248): webhook stavu běhu z control API (push) a schválení kroku přes control API.
