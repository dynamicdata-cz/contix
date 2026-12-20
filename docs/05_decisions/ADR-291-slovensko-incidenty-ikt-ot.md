# ADR-291: Slovensko – závažný incident, lhůty hlášení a kategorie IKT / OT

Stav: **přijato** (v1.215.0). Fáze 2 podle [ADR-290](ADR-290-slovensko-vyhlaska-227.md); navazuje na [ADR-080](ADR-080-regulatory-profile.md), [ADR-082](ADR-082-country-packs.md) a [ADR-231](ADR-231-dora-klasifikace-incidentu.md).

## Kontext

Balíček `sk` hlásil incidenty obecně podle čl. 23 NIS2 (režim `nis2`) s kritériem „významný dopad“ z českého zákona (únosná míra újmy + oblasti). Slovenský zákon č. 69/2018 Z. z. má vlastní pravidla:

- **§ 24 ods. 1–2:** hlásí se každý **závažný** kybernetický bezpečnostní incident – rozsáhlý incident, incident se závažným narušením fungování nebo škodou ve velkém rozsahu, nebo zasažením jiných osob ve značném rozsahu. Nezáleží na stanoveném rozsahu ani na vyloučení úmyslu (pojmy českého zákona).
- **Příloha č. 1 vyhlášky NBÚ č. 226/2025 Z. z.:** identifikační kritéria závažného narušení fungování; prahy výpadku a omezení činnosti se liší pro PKZS (30 / 60 min) a PZS (60 / 180 min).
- **§ 24 ods. 3:** včasné varovanie 24 h, oznámenie 72 h (poskytovatel důvěryhodných služeb 24 h), záverečná správa 1 měsíc po oznámení; při trvajícím incidentu aktualizované informace a aktualizovaná záverečná správa do 30 dnů od vyřešení (u přeshraničního incidentu od obnovy řádného provozu).
- **§ 4 ods. 1 písm. d) vyhlášky 227/2025:** bezpečnostní dokumentace obsahuje určení sítí a IS do kategorie IKT nebo OT; několik položek přílohy 1 platí jen pro OT, některé jen pro vrstvy OT ≥ 3.

## Rozhodnutí

1. **Režimy hlášení `sk` a `sk_critical`** (`IncidentRegime`, `isSkRegime`). `profileOf`: balíček `sk`, úroveň `higher` → `sk_critical` (PKZS), `lower` → `sk` (PZS), `none` → `none`; finanční subjekt podle DORA má přednost (`dora`).
2. **Klasifikace `skClassify`** (`shared/skIncident.ts`) z kritérií `incidents.sk_criteria` (jsonb, `SkCriteria`) – počítá se při čtení, nepersistuje se. Kódy splněných kritérií: body přílohy 1 (`1`–`7`, `8.1`–`8.3`) a § 24 ods. 2 (`large_scale`, `large_damage`, `others_damage`). Závažný = alespoň jedno kritérium. Výpadek bez vyplněných minut = `downtimeHours × 60`, počet osob bez vyplnění = `affectedUsers`. Kritéria ZKB (`toleranceExceeded`, `significanceAreas`, `inScope`, `intentExcluded`) se v režimu SK nepoužívají.
3. **Lhůty** – větev SK v `incidentDeadlines` (typy hlášení `initial` / `notification` / `interim` / `final`, popisky a odkazy slovensky, texty předpisu se nepřekládají).
4. **Podklad pro hlášení** (`buildIncidentReport`): slovenské názvy druhů hlášení (`SK_REPORT_TITLES`), adresát „NBÚ – jednotný informačný systém kybernetickej bezpečnosti“, právní základ § 24 zákona a vyhl. 226/2025. Povinná pole včasného varování odpovídají příloze 2 bodu 1 (detekce, popis, protiprávní jednání, přeshraniční dopad). Výčet `REPORT_RECIPIENTS` se nemění (adresát `other`).
5. **Aktiva:** `assets.tech_category` (`ict` / `ot`, `TECH_CATEGORIES`) a `assets.ot_layer` (0–5, `OT_LAYER_LABELS` podle vysvětlivek přílohy 1 vyhl. 227/2025). Vrstvu API vymaže, není-li kategorie OT. Pole je obecné (použitelné i mimo SK), v nápovědě s odkazem na slovenskou vyhlášku.
6. Migrace 0171 (sloupce `sk_criteria`, `tech_category`, `ot_layer`).

## Důsledky a další krok

- Existující incidenty slovenských společností se po aktualizaci posuzují podle kritérií SK – dokud kritéria nevyplníte, rozhoduje jen výpadek a počet zasažených uživatelů z části Dopad.
- Fáze 3: filtrování prohlášení o aplikovatelnosti `x-sk227` podle úrovně (PZS / PKZS) a kategorií IKT / OT zastoupených v aktivech, plán auditů a samohodnocení podle vyhl. 493/2022 ve znění 212/2026, lhůta uchování záznamů „do ukončení následujícího auditu“, hlášení hrozeb, odvrácených událostí a zranitelností podle § 24 ods. 5 (příloha 3 vyhl. 226/2025).
