# ADR-228: Lhůta pro hlášení kontaktních a doplňujících údajů (§ 11 odst. 1)

Stav: **přijato** (v1.138.1) – navazuje na ADR-157 (ohlášení regulované služby) a v1.94 (rozhodnutí o registraci).

## Kontext

Podle § 11 odst. 1 zákona č. 264/2025 Sb. poskytovatel regulované služby nejpozději do 30 dnů ode dne doručení
rozhodnutí o registraci hlásí NÚKIB kontaktní údaje (osoby oprávněné jednat ve věcech kybernetické bezpečnosti)
a doplňující údaje (vlastnická struktura, technické údaje, geografické rozšíření a přeshraniční poskytování).
CONTIX hlídal jen lhůtu 1 roku na zavedení bezpečnostních opatření (§ 13 odst. 4) a změny údajů (§ 11 odst. 2).

## Rozhodnutí

1. Nové sloupce `regulation_registrations.data_reported_at` a `data_reported_ref` (migrace 0151).
2. `RegistrationDto.decision` nově nese `dataReportDue` (doručení + 30 dní), `dataReportedAt` a `dataReportedRef`.
3. `PUT /api/regulation/registration/:companyId/data-report` (`admin:settings`) zaznamená podání; `reportedAt: null` záznam zruší.
4. Povinnost v Moje práce `nukib_data_report:<společnost>` (druh `nukib_notice`), dokud je rozhodnutí doručené a podání
   nezaznamenané. Bez data doručení lhůta neběží.
5. Nic se neodesílá – hlášení podává uživatel na Portálu NÚKIB, CONTIX jen hlídá lhůtu a eviduje podání.
