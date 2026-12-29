# ADR-306: Měsíční prohlášení vedení

Stav: **přijato** (v1.234.0). Navazuje na Přehled pro vedení (ADR-296).

## Kontext

Zákon 264/2025 klade odpovědnost za kybernetickou bezpečnost na vedení (statutární orgán). Kontrola se ptá, jak
vedení o stavu ví a jak se zapojuje. Přehled pro vedení stav ukazuje, ale nezanechává stopu, že ho někdo z vedení
viděl.

## Rozhodnutí

1. **Prohlášení** (`leadership_statements`, jedno na společnost a měsíc): zpráva pro vedení za posledních 30 dní
   v den vzniku, uložená celá a neměnná. Vzniká plánovačem (běžný měsíc) nebo při prvním čtení.
2. **Potvrzení seznámení:** uživatel s přístupem ke zprávě pro vedení potvrdí jednou za prohlášení; uloží se jméno,
   role, datum a poznámka. Druhé potvrzení téhož uživatele 409. Do auditu `leadership.acknowledged`.
3. **Shrnutí lidskou řečí** `plainItems` se přesunulo do shared – web i tisk prohlášení používají stejnou logiku.
4. **API** `/api/leadership/statements` (seznam, `current`, detail, `/:id/ack`, `/:id/print.html`); oprávnění jako
   zpráva pro vedení (isms:read, risks:read nebo controls:read).
5. **UI:** karta nahoře na Přehledu pro vedení – výzva k potvrzení, kdo potvrdil, archiv s tiskem.

## Důsledky

- Migrace 0175. Prohlášení je důkaz pro kontrolu; nenahrazuje formální schválení dokumentů vedením.
