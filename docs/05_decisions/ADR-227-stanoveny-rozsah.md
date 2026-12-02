# ADR-227: Stanovený rozsah řízení kybernetické bezpečnosti (§ 12 zákona)

Stav: **přijato** (v1.138.0) – navazuje na ADR-085 (sdílená aktiva) a ADR-157 (ohlášení regulované služby).

## Kontext

§ 12 zákona č. 264/2025 Sb. ukládá poskytovateli regulované služby (vyšší i nižší režim) určit všechna primární aktiva,
posoudit, zda souvisí s poskytováním regulované služby, k souvisejícím určit podpůrná aktiva a evidovat aktiva ve
stanoveném rozsahu i primární aktiva z rozsahu vyjmutá **včetně důvodu vyjmutí**. Neposouzená primární a neurčená
podpůrná aktiva jsou ze zákona součástí rozsahu (§ 12 odst. 4) a rozsah se pravidelně přezkoumává (§ 12 odst. 5).
CONTIX dosud evidoval jen třídu aktiva a vazby primární ↔ podpůrné; posouzení rozsahu a důvod vyjmutí chyběly.

## Rozhodnutí

1. Sloupce `assets.scope_state` (`unassessed` / `in_scope` / `excluded`, výchozí `unassessed`), `scope_reason`,
   `scope_reviewed_at`, `scope_reviewed_by_id`. Posuzuje se jen u **primárních** aktiv; vyjmutí vždy s důvodem
   (`scopeInputProblem`, jinak 400). Razítko posouzení se zapíše jen při změně stavu nebo důvodu. Změna třídy na
   podpůrné vrátí stav na `unassessed`.
2. Rozsah podpůrných aktiv se nepersistuje – počítá ho `scopeOverview` (`shared/scope.ts`) z vazeb `asset_links`:
   v rozsahu, když podporuje aspoň jedno nevyjmuté primární aktivum; bez vazby = neurčené → v rozsahu (§ 12 odst. 4);
   jen vyjmutá primární aktiva = mimo rozsah. Vyřazená a zlikvidovaná aktiva se nepočítají.
3. Mezery: neposouzená primární aktiva, vyjmutá bez důvodu, primární v rozsahu bez podpůrných (§ 12 odst. 2 písm. c)),
   podpůrná bez vazby a přezkum starší než `SCOPE_REVIEW_MONTHS` (12 měsíců).
4. API `GET /api/assets/scope` (přehled), `/scope/print.html` a `/scope/print.docx` (doklad pro kontrolu NÚKIB, jen
   podmnožina HTML pro `htmlToDocx`), filtr seznamu `scope`. Stránka **Aktiva → Stanovený rozsah** (`/assets/scope`),
   pole ve formuláři a detailu primárního aktiva.
5. Oprava (ohlášení, ADR-157): změny hlášených údajů do 14 dnů (§ 11 odst. 2), změna režimu nebo služeb do 60 dnů
   (§ 9 odst. 1) – `registrationChangeDays`.
