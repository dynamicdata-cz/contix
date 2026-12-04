# ADR-238: Skupiny záložek SOC a rychlé vazby z detailu

Stav: **přijato** (v1.148.0) – vychází z UX procházky (dokument „UX procházka CONTIX“, úpravy 4–5), navazuje na ADR-237.

## Kontext

SOC měl dvanáct záložek v jedné řadě bez členění a pás taktik ATT&CK nad frontou alertů odsouval frontu níž, přestože
patří k vyhodnocení pokrytí. Vazby mezi opatřeními, riziky, požadavky a dodavateli šly měnit jen v režimu úprav celého
záznamu – kvůli jedné vazbě bylo nutné otevřít formulář, najít výběr a uložit všechno.

## Rozhodnutí

1. **Skupiny záložek** – `TabItem` má volitelnou `group`; `Tabs` před první záložkou skupiny vykreslí její název
   (s oddělovačem, `role="presentation"`, mimo navigaci šipkami). SOC: Provoz (queue, cases, hosts, response, playbooks),
   Detekce (coverage, rules, suppressions, hunts, iocs, sources), Výkonnost (performance). Adresy záložek se nemění.
2. **Taktiky ATT&CK** – pás je na záložce Pokrytí ATT&CK; kliknutí nastaví filtr taktiky a přepne na frontu. Nad frontou
   je při filtru štítek taktiky a „Zrušit filtr“.
3. **Rychlé vazby** – komponenta `QuickAdd` („+ Přidat“ → okno s hledáním → kliknutí uloží). Opatření → požadavky
   (`PATCH /controls/:id` s celým seznamem, jen správce opatření), dodavatel → aktiva, procesy, rizika
   (`PATCH /suppliers/:id`, částečná úprava jen seznamu vazeb; aktiva se hledají na serveru). Seznamy se skládají
   z aktuálního detailu; formulář úprav se po přidání srovná s novým detailem, aby pozdější uložení vazbu nesmazalo.
4. **Riziko ↔ opatření** – vazba je uložená u rizika (`risk_controls`). Nové `POST/DELETE /risks/:id/controls/:controlId`
   mění jednu vazbu (bez přepisu seznamu, `ON CONFLICT DO NOTHING`), oprávnění jako úprava rizika (vlastník nebo správce
   rizik), opatření musí patřit stejné společnosti, auditní záznam `risk.updated` s `addControlId`/`removeControlId`.
   Volá se z detailu rizika i opatření, takže vazbu lze přidat i odebrat z obou stran.

## Důsledky

- Současná úprava stejného seznamu dvěma uživateli u PATCH se seznamem (požadavky, vazby dodavatele) může přepsat
  změnu druhého – stejně jako dosud ve formuláři. U vazby riziko–opatření toto riziko odpadá.
- E2E: test rychlých vazeb (opatření → požadavek a riziko, odebrání z rizika, aktivum dodavatele); SOC test ověřuje
  skupiny a přechod z taktiky do fronty. API test pro nový endpoint.
