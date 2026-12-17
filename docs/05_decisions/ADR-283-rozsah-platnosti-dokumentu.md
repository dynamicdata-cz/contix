# ADR-283: Rozsah platnosti dokumentů ve skupině společností

Stav: **přijato** – fáze 1 (v1.200.0), 2 (v1.201.0), 3 (v1.202.0), 4 (v1.203.0). Navazuje na [ADR-085](ADR-085-shared-assets-scenarios.md) (sdílená aktiva holdingu)
a [ADR-208](ADR-208-import-dokumentace-nova-verze.md) (import dokumentace).

## Kontext

Ve skupině společností vydává bezpečnostní dokumentaci typicky jedna společnost (holding provozující sdílenou ICT
infrastrukturu, vyhl. 409); dceřiné společnosti (často vyhl. 410) ji přijímají rozhodnutím statutárního orgánu. Dosud
byl dokument viditelný jen ve své společnosti (a pro uživatele s rolí v nadřazené společnosti). Kopie dokumentů do každé
společnosti by rozdělily verze, schvalování i přezkumy.

## Rozhodnutí

1. **Vlastník zůstává jeden**: `policies.company_id`. Vlastník, verze, schvalování, přezkum, připomínky, skartace a změna
   rozsahu jsou jen ve vlastní společnosti.
2. **Rozsah platnosti** (UI „Rozsah platnosti / Platí pro“):
   - *Jen vlastní společnost* – výchozí;
   - *Celá skupina* – `policies.share_with_subsidiaries`; platí ve všech aktivních dceřiných společnostech vlastní
     společnosti, **i později založených** (vyhodnocuje se dynamicky přes strom společností, nic se neukládá);
   - *Vybrané společnosti* – řádky `policy_companies (policy_id, company_id, audience, created_by_id, created_at)`.
   Kam lze zařadit (`policyShareTargets`): dceřiné společnosti vlastní společnosti a sesterské společnosti pod stejnou
   společností nejvyšší úrovně (přímý potomek kořene); ne nahoru a jen do společností, ke kterým má uživatel přístup.
   `policy_companies.audience` je připravený pro fázi 2 (okruh dotčených osob v cílové společnosti; null = všichni).
3. **Jeden helper pro čtení**: `policyInCompanies(db, ids)` = vlastní společnost v `ids` **nebo** řádek `policy_companies`
   **nebo** „celá skupina“ a vlastní společnost je předkem některé z `ids`. `policyReadAccess` vrací `owned` / `sharedIn`
   (společnost rozsahu, kde má uživatel `policies:read`).
4. **Oprávnění**: čtení sdíleného dokumentu = `policies:read` v cílové společnosti. Čtenář vidí jen platnou a nahrazené
   verze (ne rozpracované), soubory, PDF, text a porovnání těchto verzí; nevidí okruh a seznámení, připomínky, opatření
   ani požadavky vlastní společnosti a vazby vidí jen na záznamy a dokumenty platné ve svých společnostech. Všechny
   zápisy a workflow (úprava, verze, oběh, rezervace, Office pro úpravu, balíček k archivaci, skartace, rozsah) vrací
   pro sdílený dokument **403**; nesdílený cizí dokument dál **404**. Odkaz k úpravě v Office se tak pro sdílený
   dokument nevydá; odkaz jen pro čtení ano.
5. **Vazby po společnostech**: úprava dokumentu (`setLinks`, `setControls`) maže a nahrazuje jen vazby na záznamy linie
   vlastní společnosti; vazby, které založí cílové společnosti (fáze 3), zůstanou.
6. **Klasifikace „Přísně důvěrné“**: rozšíření rozsahu vyžaduje potvrzení (`confirmRestricted`, jinak 409). Každá změna
   rozsahu se zapíše do auditu (`policy.shared`: před/po, přidané a odebrané společnosti, klasifikace).
7. **Přesun dokumentu do jiné společnosti**: rozsah se zachová, nová vlastní společnost z výčtu vypadne.
8. **Okruh „Všichni“ a seznámení**: ve fázi 1 beze změny; fáze 2 viz níže.

### Místa, která čtou dokumenty podle společnosti (rozhodnutí fáze 1)

| Místo | Rozhodnutí |
|---|---|
| `policies/routes.ts` – seznam, vyhledávání, detail, soubory, PDF, text verze, porovnání | čtení přes `policyInCompanies` / `policyReadAccess` |
| `policies/routes.ts` – úprava, verze, oběh, rezervace, Office (úprava), balíček, skartace, mazání, rozsah | jen vlastní společnost (403 pro sdílený) |
| `assets/status.ts` – dokumenty navázané na aktivum | `policyInCompanies` |
| `setup/routes.ts` – kontrolní seznam (bezpečnostní politika, schválené dokumenty) | `policyInCompanies` |
| `guides/routes.ts:596` – výchozí politika průvodce (existuje-li, nezakládá se) | `policyInCompanies` |
| `policies/dms.ts` – složky | vlastní; sdílené dokumenty ve virtuální složce v UI (bez kopie `policy_folders`) |
| `policies/dms.ts` – skartační lhůty | vlastní (workflow vlastníka) |
| `notifications/obligations.ts` – přezkum, oběh, skartace | vlastní (workflow vlastníka) |
| `coverage/routes.ts`, `policies/routes.ts /coverage` – pokrytí požadavků | od fáze 3 `policyInCompanies` s převodem § 409 → § 410 a požadavky cílové společnosti |
| `legislation/service.ts` – dopady změn předpisů | zatím vlastní; fáze 4 |
| `controls/monitors.ts` – seznámení | od fáze 2 `policyInCompanies` + seznámení osob dané společnosti |
| `guides/routes.ts:201, 380` – podklady průvodců | zatím vlastní; fáze 4 |
| `ai/usecases.ts`, `policies/qa.ts` (index „Zeptej se dokumentace“), MCP | zatím vlastní; fáze 4 |
| `aiact/routes.ts` – generování dokumentů | vlastní (zápis) |
| `trust/center.ts` – trust center | vlastní; sdílené dokumenty se nenabízejí |
| `ai/routes.ts:212`, `legislation/routes.ts:193`, `actions/service.ts` – zjištění společnosti záznamu | beze změny |

## Fáze 2 – seznámení po společnostech (v1.201.0)

1. **Sjednocení okruhu „Všichni“** (dokumenty): „Všichni“ ve vlastní společnosti = jen její uživatelé. Okruh vlastní
   společnosti se vyhodnocuje jen z jejích uživatelů a funkčních míst (`audienceResolver(..., { companyOnly: true })`;
   dříve bezpečnostní role a vedení nebyly omezené na společnost). Školení (`awareness`) se nemění.
2. **Okruh dokumentu** = okruh vlastní společnosti + v každé společnosti rozsahu platnosti `policy_companies.audience`
   (null = všichni zaměstnanci té společnosti). Každá osoba jednou, se společností, za kterou je v okruhu
   (`policyAudienceMembers`). Platí pro seznam, detail, Moje povinnosti, souhrn povinností, portál, potvrzení seznámení
   i monitor opatření (seznámení jen osob dané společnosti).
3. **Okruh cílové společnosti** nastavuje sama cílová společnost: `PUT /policies/:id/companies/:companyId/audience`
   (`policies:write` v cílové společnosti; útvary a funkční místa jen této společnosti; audit `policy.scope_audience`).
   Při „celé skupině“ se pro okruh založí řádek `policy_companies`; opětovné uložení „celé skupiny“ ho zachová.
   Zrušení zařazení společnosti její okruh smaže (odchylka od zadání – řádek nese i samotné zařazení).
4. **Přehled plnění po společnostech**: osoby v detailu nesou `companyId` (filtr v UI); čtenář sdíleného dokumentu
   vidí okruh a seznámení jen za své společnosti, seznam mu počítá seznámení také jen za ně.
5. **Portál**: dokument je vidět, platí-li v některé ze společností uživatele (vlastní nebo rozsah).
6. **Přechod**: migrace nic nesdílí. Kvalita dat – kontrola `policies_all_subsidiaries` (platné dokumenty s okruhem
   „Všichni“ a povinným seznámením, vlastní společnost má aktivní dceřiné společnosti, bez rozsahu) s hromadnou opravou
   „Celá skupina“ (audit `quality.bulk_fix`).
7. **Import dokumentace**: sloupec **Platí pro** (`skupina` / `celá skupina` / `dceřiné` → celá skupina; prázdné /
   `jen vlastník` → vlastní; výčet IČO nebo názvů oddělených `;` → vybrané) a **Okruh dotčených osob** (`Všichni`
   nebo útvary / funkční místa vlastní společnosti oddělené `;`). Neznámé společnosti a útvary = varování v náhledu.
   Chybějící sloupec = beze změny (i u aktualizace existujících dokumentů).

## Fáze 3 – vazby, nadřazené dokumenty a pokrytí (v1.202.0)

1. **Vazby z karty záznamu**: `POST /policies/:id/links {kind, targetId}` a `DELETE /policies/:id/links/:kind/:targetId`
   (proces, aktivum, riziko, dodavatel, opatření). Jen dokument jiné společnosti, který ve společnosti záznamu platí;
   oprávnění k zápisu do záznamu (`processes:write` …) ve společnosti záznamu. Vlastní dokumenty se dál navazují na kartě
   dokumentu. Audit `policy.target_linked` / `policy.target_unlinked`. Karta Dokumentace na záznamu ukazuje i sdílené
   dokumenty (štítek vlastníka, jen platné) a nabídne jejich navázání. Úprava dokumentu ve vlastní společnosti tyto vazby
   nemaže (fáze 1).
2. **Nadřazený dokument** smí být i dokument s rozsahem platnosti zahrnujícím společnost (vedle vlastní a nadřazené
   společnosti); kontrola cyklu nad dokumenty viditelnými ve společnosti. Přesun dokumentu `parent_id` nenuluje, pokud
   nadřazený v nové společnosti platí. Nadřazený ze sesterské společnosti, kterému byl zrušen rozsah, zůstane a detail
   upozorní.
3. **Pokrytí požadavků** (`computeCoverage`, záložka Pokrytí oddílů): zahrnuje platné dokumenty s rozsahem platnosti.
   Oddíly sdíleného dokumentu se párují, má-li vlastní společnost stejnou vyhlášku; 409 → 410 přes `CROSSWALK_409`
   (`sections409to410`, vazba `crosswalk`, v UI „odvozeno z vyhl. 409 (orientačně)“); 410 → 409 se nepřevádí.
4. **Požadavky cílové společnosti**: tabulka `policy_company_requirements (policy_id, company_id, requirement_id)`,
   `PUT /policies/:id/companies/:companyId/requirements` (`policies:write` v cílové společnosti). Mají přednost před
   převodem (vazba `link`); zobrazují se i v prohlášení o aplikovatelnosti (navázaná dokumentace u požadavku).
5. **AI hodnocení**: pokrytí bere hodnocení `policy_review` jen za danou společnost – u sdíleného dokumentu „neposouzeno“;
   hromadné hodnocení sdílené dokumenty zatím vynechává (hodnocení proti požadavkům cílové společnosti je fáze 4).
6. Mimo rozsah fáze 3: dopady změn legislativy (`legislation/service.ts`) a výstupy AI dál pracují s vlastními dokumenty.

## Fáze 4 – přijetí, upozornění, AI a výchozí rozsah složky (v1.203.0)

1. **Evidence přijetí**: `policy_company_adoptions (policy_id, company_id, adopted_by_policy_id, adopted_at,
   adopted_version_id, note)`; `PUT/DELETE /policies/:id/companies/:companyId/adoption` (`policies:write` v cílové
   společnosti). Rozhodnutí o přijetí musí být dokument cílové společnosti (např. 00.14). `adopted_version_id = null`
   = „v platném znění“ (nová verze se znovu nepřijímá); jinak konkrétní platná / nahrazená verze a detail ukáže
   „přijato ve verzi X, platná Y“. Audit `policy.adopted` / `policy.adoption_removed`.
2. **Upozornění** přes souhrn povinností (žádný nový kanál): druh `policy_adoption` – jedna položka za společnost
   („N dokumentů skupiny čeká na přijetí“) pro funkční místo s rolí *Manažer kybernetické bezpečnosti* té společnosti.
   Vzniká při zařazení do rozsahu i po nové platné verzi dokumentu přijatého v konkrétní verzi. Seznámení zaměstnanců
   s novou verzí řeší fáze 2 (úkoly k seznámení). Garant dokumentu ve vlastní společnosti zvláštní upozornění nedostává –
   rozsah vidí v kartě dokumentu a v auditu.
3. **AI / „Zeptej se dokumentace“**: vyhledávání v indexu dokumentů zahrnuje dokumenty skupiny s rozsahem platnosti
   zahrnujícím společnosti uživatele; přístup ke zdroji ověřuje i čtení sdíleného dokumentu (`policyReadAccess`). Index
   zůstává u vlastní společnosti dokumentu (žádná kopie).
4. **Výchozí rozsah složky**: `policy_folders.share_with_subsidiaries` – nový dokument ve složce (ručně i importem bez
   sloupce „Platí pro“) dostane rozsah „Celá skupina“. Použije se při založení, ne dynamicky; existující dokumenty se
   nemění.
5. Zbývá mimo rozsah ADR: hodnocení AI sdíleného dokumentu proti požadavkům cílové společnosti a dopady změn legislativy
   na sdílené dokumenty.

## Fáze

| Fáze | Verze | Obsah |
|---|---|---|
| 1 | 1.200.0 | datový model, `policyInCompanies`, `PUT /policies/:id/companies`, karta Rozsah platnosti, virtuální složka, 403, oprava vazeb |
| 2 | 1.201.0 | seznámení po společnostech, sjednocení „Všichni“, portál, Kvalita dat, import sloupců „Platí pro“ a „Okruh dotčených osob“ – **hotovo** |
| 3 | 1.202.0 | vazby z cílových záznamů, `parent_id` přes sdílení, pokrytí s převodem § 409 → § 410, požadavky cílové společnosti, SoA – **hotovo** |
| 4 | 1.203.0 | notifikace (souhrn povinností), AI „Zeptej se dokumentace“, evidence přijetí, výchozí rozsah složky – **hotovo** |

## Důsledky

- Souhrnný pohled skupiny ukazuje dokument jednou (dotaz nad `policies` s podmínkou, ne spojení).
- Zrušení rozsahu nic nemaže: dokument v cílové společnosti přestane být vidět, data cílové společnosti zůstanou.
- Do pokrytí požadavků dceřiné společnosti se sdílený dokument zatím nezapočítá (fáze 3).
