# ADR-211: Výbor – zápis z jednání a výchozí program

Stav: **přijato** (v1.120.0) – navazuje na ADR-207 (evidence Výboru).

## Kontext

§ 4 odst. 3 písm. d) vyhlášky 409/2025 Sb. vyžaduje záznam o průběhu jednání Výboru; vrcholné vedení se má
prokazatelně seznámit s podklady podle § 4 odst. 2. Evidence Výboru (1.116.0) data měla, ale zápis se psal ručně.

## Rozhodnutí

1. Nové jednání má předvyplněný program `COMMITTEE_AGENDA` a seznam podkladů `COMMITTEE_MATERIALS`
   (§ 4 odst. 2 písm. a)–e)) – `registerDefaults(kind)`, jen ve formuláři, uživatel je může upravit.
2. `GET /api/registers/committee/:id/minutes.html` a `.docx`: záznam o průběhu jednání (údaje jednání,
   účastníci, program, podklady, průběh, rozhodnutí, úkoly, ověření podpisy) – jen `minutesHtml` přes
   `printPage` / `htmlToDocx`, vše escapované; export Wordu do auditního logu. U jiných druhů evidence 404.

## Důsledky

- Zápis je výstup z dat, nepersistuje se; podepsaný zápis se ukládá jako dokument v DMS dle zvyklostí organizace.
