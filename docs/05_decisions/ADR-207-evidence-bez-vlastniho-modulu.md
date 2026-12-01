# ADR-207: Evidence bez vlastního modulu (Výbor, revize pravidel, klíče, vzdálené přístupy)

Stav: **přijato** (v1.116.0) – navazuje na ADR-033 (import dokumentace) a revizi řídicí dokumentace 409 / 410 / ISO 27001.

## Kontext

Konsolidovaná dokumentace (sada 409 v3) nahrazuje evidenční listy ve Wordu dokumentem „Mapa evidencí“: každá
povinná evidence se vede v modulu CONTIXu. Čtyři evidence modul neměly:

- záznamy o jednání Výboru pro řízení kybernetické bezpečnosti (§ 4 odst. 3 vyhl. 409 – jednání alespoň 1× ročně, záznam o průběhu),
- revize detekčních a korelačních pravidel (§ 21 odst. 3, § 23 odst. 2),
- kryptografické klíče mimo TLS certifikáty (§ 25),
- vzdálené přístupy a servisní zásahy, zejména dodavatelů do OT / ICS (§ 27, § 18).

Každá je jednoduchý seznam záznamů s datem, termínem, stavem a odpovědností. Vlastní tabulka, API a obrazovka
pro každou by znamenaly čtyřikrát téměř stejný kód.

## Rozhodnutí

1. Jedna tabulka `register_entries` (`company_id`, `kind`, `code`, `title`, `event_date`, `due_date`, `status`,
   `owner_position_id`, `asset_id`, `data` jsonb). Druhy a jejich pole jsou data `REGISTER_SPEC`
   (`shared/registers.ts`): modul, oprávnění, stavy, uzavřené stavy, popisky a pole údajů. Údaje druhu se
   ukládají jen po kontrole `registerDataSchema` (neznámé pole = 400).
2. API `/api/registers/<cesta>` (`committee`, `rules`, `keys`, `remote`) – pro každý druh vlastní router
   s `requireModule` a oprávněním druhu (isms, soc, assets, identity); funkční místo i aktivum musí patřit do
   společnosti záznamu. Každá změna jde do auditního logu.
3. Termíny jen `registerDue` / `committeeNextDue` / `openMeetingActions` (při čtení, nepersistovat):
   naplánované jednání, příští revize pravidla, výměna klíče (60 dní předem, kompromitovaný hned), žádost
   o vzdálený přístup a přístup po konci platnosti. Výbor: povinnost příštího jednání jen u společností, které
   evidenci Výboru vedou (Výbor je povinný jen v režimu vyšších povinností).
4. Povinnosti `committee_meeting`, `rule_review`, `key_rotation`, `remote_access` ve frontě práce; funkční místo
   vlastní záznamy (`register_*` v `USAGE`, s filtrem druhu).
5. Web: jedna komponenta `RegisterCard` (seznam + formulář podle `REGISTER_SPEC`) – Řízení ISMS (Výbor),
   SOC → Pravidla (revize), Certifikáty a TLS (klíče), Identity a přístupy → Vzdálené přístupy.

## Důsledky

- Nový druh evidence = položka `REGISTER_KINDS` + `REGISTER_SPEC` + větev v `registerDue` + odkaz
  `REGISTER_LINKS` + povinnost + test; bez migrace.
- Údaje druhu v jsonb nejsou samostatné sloupce – řazení a filtrování podle nich je jen v aplikaci.
- Vazba záznamu na aktivum se zatím ukazuje jen v evidenci (`RELATION_COVERAGE`: `elsewhere`).
