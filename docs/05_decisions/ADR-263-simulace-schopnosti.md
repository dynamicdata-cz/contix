# ADR-263: Simulace „co kdyby“ nad schopnostmi

Stav: **přijato** (v1.176.0). Navazuje na ADR-114 (scénáře z dat), ADR-258 a ADR-259 (model prostředí).

## Kontext

Model prostředí ukazuje strom rizik podle současného stavu schopností. Vedení a bezpečnostní manažer se ale ptají
dopředu: co přinese nasazení MFA, EDR nebo SIEM, a které riziko se tím sníží. Odpověď dosud vyžadovala změnit
deklaraci schopnosti, přepočítat scénáře a pak vše vrátit – to mění data a zakládá podněty k přehodnocení.

## Rozhodnutí

1. Vyhodnocení scénářů je vyčleněné do `evaluateCompany(db, companyId, now, overrides)`; přepočet návrhů
   (`generateProposals`) ho používá beze změny chování.
2. `POST /api/risks/scenarios/model/simulate` s `overrides` (alespoň jedna schopnost → silná / částečná / slabá)
   vyhodnotí scénáře dvakrát – se současným profilem a s přepsanými schopnostmi – a nic neukládá.
   Silná schopnost v simulaci potlačí i signály, které k ní patří (`SIGNAL_META[...].capability`), protože
   jinak by změřené nálezy (např. zařízení bez EDR) zlepšení přebily.
3. Porovnává se úroveň i skóre podle metodiky politiky: zlepšení se počítá i v rámci stejné úrovně. Scénář, který
   po změně nevzniká, je „odpadne“. Zamítnuté scénáře se nepočítají.
4. Oblasti a strategické riziko dostanou nejhorší úroveň svých scénářů (stejně jako návrh stromu).
5. ALE: u přijatých scénářů s kvantifikovaným rizikem se střední ALE škáluje poměrem úrovně zranitelnosti
   (tříčlenná metodika) nebo pravděpodobnosti (dvoučlenná); u odpadlého scénáře se ALE nemění. Údaj je výslovně
   orientační – kvantifikace rizika zůstává na vlastníkovi.

## Důsledky

- Bez migrace a bez auditního záznamu (jen čtení, oprávnění `risks:read`).
- UI: karta *Co kdyby – simulace schopností* v Modelu prostředí.
- Simulace ověřuje jen dopad na scénáře z dat; ručně založená rizika mimo scénáře se nemění.
