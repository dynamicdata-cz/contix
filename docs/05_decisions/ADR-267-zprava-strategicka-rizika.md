# ADR-267: Jednostránková zpráva o strategických rizicích pro vedení

Stav: **přijato** (v1.180.0). Navazuje na ADR-253 (hierarchie rizik), ADR-257/262 (KRI) a ADR-058 (podněty).

## Kontext

Vedení potřebuje na jedné straně vidět, jak na tom organizace se strategickými riziky a co vyžaduje rozhodnutí.
Zpráva o hodnocení rizik (snapshot) je podrobná a dlouhá; hierarchie v aplikaci se netiskne dobře.

## Rozhodnutí

1. `GET /api/risks/strategic-report/{html|docx|pdf}` pro jednu společnost (hlavička nebo `_co`): HTML přes
   `printPage` (vzhled společnosti), Word přes `htmlToDocx`, PDF přes převodní službu (bez ní 409 s výzvou
   k tisku do PDF; hierarchie vrací `pdfAvailable`, tlačítko PDF se jinak nezobrazí).
2. Obsah počítá jen z otevřených rizik: klíčová čísla, strategická rizika se souhrnem větve (`buildRiskTree` – nejhorší
   úroveň, počty, nezvládnutá, ALE, systémy) doplněným o podněty, rizika s KRI v pásmu překročení, akce plánu po
   termínu (plánované / rozpracované s termínem v minulosti) a rizika nad apetitem ve větvi; pak pět nejzávažnějších
   neakceptovatelných rizik mimo strategickou úroveň.
3. Rozvržení na A4 na výšku: menší písmo a okraje v tiskovém CSS; ověřeno na pěti strategických rizicích s dlouhými
   názvy (jedna strana). Při více strategických rizicích zpráva pokračuje na další straně – nic se nezkracuje.
4. Export se zapisuje do auditní stopy (`risk.strategic_report_exported`).

## Důsledky

- Bez migrace. Texty zprávy jsou v jazyce uživatele (balíčky `srv.srep.*`).
