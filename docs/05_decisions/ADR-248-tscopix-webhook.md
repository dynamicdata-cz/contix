# ADR-248: Webhook stavu běhu TscopiX (push)

Stav: **přijato** (v1.159.0). Navazuje na ADR-243 (control API, polling) a ADR-246 (schvalování kroků v pull režimu).
Podklad: handoff `contix-webhook-handoff.md` z repozitáře TscopiX (TscopiX commit `5d7fa2f`).

## Kontext

V režimu push CONTIX spouští běhy přes control API TscopiX a stav si dotahuje pollingem. TscopiX umí stav posílat sám
(`CONTIX_WEBHOOK_URL`, volitelně `CONTIX_WEBHOOK_TOKEN`) při každé změně – best-effort, bez fronty a opakování.

## Rozhodnutí

1. Příjemce `POST /api/v1/tscopix/runs/webhook`, mimo session a CSRF.
2. **Token je povinný a je to servisní token připojení** (`ctxt_…`): CONTIX podle něj pozná připojení a společnost
   a nepotřebuje druhý tajný údaj. Běh se páruje podle `id` (= `externalId`) jen v rámci připojení tokenu; běh jiného
   připojení nebo běh v režimu pull → `404`.
3. Webhook i polling používají stejnou funkci (`applyPushState`): evidence je směrodatná (hotový běh se nepřepíše),
   `awaiting-approval` uloží čekající krok do řízení běhu, ostatní stavy ho smažou.
4. **Schvalování v režimu push** jde stejnou cestou v UI jako v pull; rozhodnutí CONTIX pošle do control API
   (`POST /api/v1/runs/{id}/approvals/{stepId}` s `approve`, `by`, `note`) a uloží ho až po úspěchu; chyba control API se
   zobrazí a krok zůstane nerozhodnutý.
5. Polling zůstává (tlačítko obnovit u běhu); webhook jen snižuje latenci. U připojení je vidět adresa webhooku a čas
   posledního webhooku.

## Ověření

API test: `401` (token), `400` (tělo), `404` (cizí běh), stav `running`, `awaiting-approval` s krokem, schválení přes
control API (volání a jeho tělo), opakované rozhodnutí `409`, `done` s kroky a nálezy, čas posledního webhooku.
