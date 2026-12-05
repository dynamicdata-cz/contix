# ADR-246: Pull protokol pro sondu TscopiX

Stav: **přijato** (v1.156.0). Navazuje na ADR-243 (integrace TscopiX) a ADR-244 (subjekt nálezu).
Podklad: handoff „Pull protokol pro sondu (TscopiX)“ z repozitáře TscopiX (ADR-006 TscopiX: sonda jen odchozí spojení).

## Kontext

V zákaznické síti je sonda TscopiX za NAT/firewallem a CONTIX se k jejímu control API zvenčí nedostane. Všechna
spojení proto iniciuje sonda (odchozí HTTPS k CONTIXu). Příchozí control API (v1.153) zůstává pro lab a samostatný
provoz.

## Rozhodnutí

1. **Režim podle připojení**: připojení TscopiX s adresou control API = push (beze změny), bez adresy = pull.
   Sonda se ověřuje servisním tokenem připojení (`ctxt_…`, Bearer) – stejně jako u evidence. Doporučení: jeden token
   na sondu; `sondaId` z heartbeatu se zapíše k připojení (změna sondy pod tokenem jde do auditu).
2. **Úlohu vydává CONTIX**: `Spustit vektor` u připojení v režimu pull založí běh `queued` s `externalId = JOB-<16 hex>`
   a `probeId` = připojení. Úlohu dostane jen sonda tohoto připojení (tím je dán výběr sondy: uživatel volí připojení,
   rozsah a cíle; zóny řeší přiřazení tokenu ke sondě).
3. **Vydání** (`GET /api/v1/sondy/jobs/next`): nejstarší čekající úloha, převzetí atomicky (`queued → running`
   s `dispatchedAt`). Rozsah se ověří znovu (schválený, platný, ID engagementu a LOA, cíle v rozsahu); neplatná úloha
   skončí `failed` a sondě se nepředá. `windowTo` = `validTo` 21:59:59 UTC (vždy před půlnocí v Praze).
4. **Long-poll** `wait` 0–30 s (CONTIX kontroluje frontu po 1 s); heartbeat doporučeně každých 60 s, sonda je online,
   když poslala heartbeat do 3 minut. Heartbeat s `vektory` nahradí katalog vektorů připojení.
5. **Stav** (`POST …/jobs/{jobId}/status`): `awaiting-approval` = běh `running` s `pendingStep`; `done`/`failed`/
   `cancelled` běh ukončí. Ukončený běh se pozdním hlášením nevrací. Řízení běhu je v `sec_test_runs.control` (jsonb):
   režim, sonda, převzetí, poslední hlášení, stav podle sondy, čekající krok, rozhodnutí, žádost o zrušení.
6. **Schválení invazivního kroku** v CONTIXu (`POST /api/security-tests/tscopix/runs/{id}/approvals/{stepId}`) smí
   uživatel s `sectests:approve` (kdo smí schválit rozsah, smí schválit i krok v něm), jen pro právě čekající krok a jen
   jednou; zapisuje se do auditu. Sonda rozhodnutí vyzvedne (`GET …/approvals/{stepId}`); zrušený nebo ukončený běh
   vrací vždy `approve: false` – invazivní krok nesmí proběhnout bez platného souhlasu.
7. **Zrušení**: nevyzvednutá úloha se zruší hned; převzatá dostane `cancelRequested` (v odpovědi na status i přes
   `…/control`), sonda ohlásí `cancelled`.
8. **Výpadek sondy**: převzatý běh bez hlášení stavu 15 minut skončí `failed` (plánovač a vyzvedávání úloh).
   Nevyzvednutá úloha čeká, dokud ji uživatel nezruší (sonda může být dočasně offline).
9. **Evidence** beze změny; `run.id = jobId` spáruje nálezy s úlohou (jeden běh), `Idempotency-Key = tscopix-<jobId>`.
10. **TLS** je věc sondy: v produkci certifikát CONTIXu od důvěryhodné CA, v labu volba „neověřovat certifikát“ v TscopiX.

## Důsledky

- TscopiX implementuje smyčku sondy podle těchto odpovědí (zadání pro TscopiX je mimo repozitář CONTIXu).
- Cesty `/api/v1/sondy/*` jsou mimo session a CSRF (ověření tokenem v handleru, jako evidence).

## Ověření

API test: 401/400 heartbeatu, sonda online a katalog vektorů, prázdná fronta `204`, vydání úlohy s očekávanými poli a
jen jednou, neznámá úloha `404`, neplatný stav `400`, krok čekající na schválení, schválení jen čekajícího kroku a jen
jednou, rozhodnutí pro sondu, `done` + evidence s `run.id = jobId` = jeden běh s nálezy, pozdní hlášení běh nevrátí,
zrušení nevyzvednuté i převzaté úlohy (`cancelRequested`, krok zamítnut), výpadek po 15 minutách, úloha k neschválenému
rozsahu se nepředá. E2E: heartbeat, úloha, schválení kroku v UI, rozhodnutí pro sondu.
