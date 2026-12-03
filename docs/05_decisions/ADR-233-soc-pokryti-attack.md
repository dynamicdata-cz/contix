# ADR-233: Pokrytí MITRE ATT&CK v SOC a doba do zjištění incidentů

Stav: **přijato** (v1.143.0)

## Kontext

SOC mapuje alerty na techniky ATT&CK (ADR-046), hunty a playbooky mají své techniky, ve zprávě pro vedení jsou nejčastější
taktiky. Chyběl ale pohled „které techniky útoků vůbec vidíme a kde jsme slepí“ – podklad pro plán detekce, hunting
i hodnocení rizik. U incidentů se měřila jen doba SOC do rozhodnutí o alertu, ne doba od vzniku incidentu do jeho zjištění.

## Rozhodnutí

1. `attackCoverage` (`shared/socCoverage.ts`) se počítá při čtení, nic se neukládá. Vstup: alerty s `last_seen` v období
   (společnosti v rozsahu s `soc:read`), hunty a vlastní playbooky v rozsahu, vestavěné playbooky.
2. Dílčí technika se počítá k nadřazené (T1059.001 → T1059). Matice = `ATTACK_TACTICS` × `ATTACK_TECHNIQUES` (běžné
   techniky Enterprise); techniky z alertů mimo seznam se vypíšou zvlášť, alerty bez ATT&CK se jen sečtou.
3. Stav techniky v pořadí: `detected` (alespoň jeden alert v období), `hunted` (zapnutý hunt), `response` (jen playbook),
   `gap`. „Pokryto“ u taktiky = detected + hunted; slepá místa v souhrnu = response + gap (playbook neznamená detekci).
4. „Zachyceno“ znamená, že pravidlo vystřelilo, ne že existuje. Seznam pravidel z Wazuhu ani jiného nástroje se
   nenačítá – technika bez alertu může být pokrytá pravidlem, které nevystřelilo. Uživatel to vidí v nápovědě.
5. API `GET /api/soc/coverage?days=7–365` (`soc:read`), záložka `/soc/coverage`.
6. `incidentTimes` (`shared/incidents.ts`): medián vznik → zjištění (jen incidenty s `occurred_at`, záporné rozdíly
   se vynechají) a zjištění → vyřešení; součást `incidentSummary`, zprávy pro vedení (obrazovka i tisk).

## Důsledky

- Bez migrace; výpočet nad existujícími sloupci `mitre_ids`, `soc_hunts.mitre_ids`, `soc_playbooks.techniques`.
- Pokrytí z existujících pravidel (Wazuh `rules` API, Sigma) by šlo doplnit později jako čtvrtý zdroj.
