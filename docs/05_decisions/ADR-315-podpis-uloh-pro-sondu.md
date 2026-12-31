# ADR-315: Podpis úloh pro sondu TscopiX

Stav: **přijato** (v1.243.0). Navazuje na pull protokol sondy (ADR-246) a zapracovává návrh TscopiX z podkladu
„podpis úloh“ (docs/03_api v repozitáři TscopiX). S TscopiX se nesdílí kód, jen API.

## Kontext

Sonda věří úloze z `GET /api/v1/sondy/jobs/next` jen na základě TLS a servisního tokenu. Kdo by se dostal mezi
schválení v CONTIXu a sondu (nebo k tokenu), mohl by změnit cíle nebo vektor úlohy.

## Rozhodnutí

1. CONTIX podepíše **Ed25519 přesné bajty těla** odpovědi `jobs/next`. Podpis (base64) je v hlavičce
   `X-Contix-Signature`, ID klíče v `X-Contix-Key-Id`. Tělo se serializuje jednou a stejné bajty se podepíší
   i odešlou.
2. Tělo nově vždy nese `sondaId` (z posledního heartbeatu) a `issuedAt`, aby úlohu nešlo použít u jiné sondy
   nebo znovu. Ostatní pole jsou beze změny.
3. **Jeden klíč pro celou instanci** (`app_settings`, klíč `sectest.jobSigning`). Soukromá část jen šifrovaně
   stejně jako tajemství připojení (`encrypt` s APP_SECRET), nikdy v odpovědi, chybě ani auditu. ID klíče je
   `ctx-` + 16 hex znaků SHA-256 veřejného klíče.
4. **Výměna klíče**: nový klíč podepisuje hned, dosavadní se vyřadí a jeho **soukromá část se smaže**; veřejná část
   zůstane v seznamu, dokud ji správce neodebere, takže sondy mohou mít během přechodu oba klíče (podle
   `X-Contix-Key-Id`). Aktivní klíč odebrat nejde. Podepisování lze vypnout (vyřazení aktivního klíče).
5. Bez klíče se nepodepisuje a sonda bez veřejného klíče funguje jako dosud – nasazení může jít postupně.
   Sonda s klíčem nepodepsanou úlohu odmítne (rozhoduje TscopiX).
6. Klíč spravuje jen správce (admin:settings); vytvoření, výměna, vypnutí a odebrání jsou v auditu.

## Důsledky

- Podpis chrání obsah úlohy, ne kanál; TLS a servisní token zůstávají.
- Kontrolu čerstvosti `issuedAt` a shody `sondaId` dělá sonda (TscopiX); CONTIX je jen dodává.
- Ztráta APP_SECRET znamená nový klíč a jeho doplnění do sond.
