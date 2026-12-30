# ADR-313: Povrch útoku z Certificate Transparency a předkontrola cílů TscopiX

Stav: **přijato** (v1.241.0). Navazuje na integraci TscopiX (ADR-243, ADR-246, ADR-247) a bezpečnostní testy s
rozsahem (ADR-153). Zapracovává požadavky TscopiX z podkladu „povrch útoku“ (docs/03_api v repozitáři TscopiX).

## Kontext

TscopiX přidal nástroje `dnscheck` (kontrola jména serveru: osiřelý CNAME, záznamy) a `adpaths` (cesty k převzetí
domény). Aby měl co testovat, potřebuje znát jména serverů – ta jsou ve veřejných záznamech Certificate
Transparency. Rozsah s `*.domena` ale pokryje i nově nalezená jména, včetně jmen, která vedou na cizí
infrastrukturu (cloud, CDN, SaaS), a výjimky rozsahu se dosud porovnávaly jen s textem cíle – jméno vedoucí na
vyloučenou IP prošlo. S TscopiX se nesdílí kód, jen API.

## Rozhodnutí

1. **CONTIX jména hledá, netestuje.** Domény společnosti (`company_domains`, migrace 0179) zadává jen člověk
   s potvrzením, že doména patří společnosti (`confirmed: true`, zapisuje se kdo a kdy). `processSurface`
   stáhne jména z crt.sh (každá doména nejvýš jednou za 20 h, ručně kdykoli), přeloží DNS (A/AAAA, CNAME;
   rozpočet 400 dotazů na běh) a spáruje s aktivy (`matchSurfaceName`: FQDN / hostname, jinak IP jen když ji má
   právě jedno aktivum). Jméno bez aktiva dostane úkol (`sourceKind: "surface_name"`) tomu, kdo doménu potvrdil;
   rozhodnutí: založit aktivum, spárovat, ignorovat s důvodem. Zástupná jména (`*.domena`) se jen evidují.
   Nic se nemaže; ignorované jméno zůstane ignorované.
2. **Cíle běhu vždy vybírá člověk.** Stránka povrchu útoku tlačítkem *Otestovat* jen předvyplní dialog běhu.
   CONTIX nikdy sám nezakládá běh z nalezených jmen.
3. **Výjimky i podle přeložené IP.** `preflightTargets` přeloží jména cílů a `excludedAddresses` porovná
   adresy s výjimkami rozsahu; zásah zablokuje běh (400). Nepřeložitelné jméno projde s upozorněním.
4. **Cizí infrastruktura s potvrzením.** CNAME mimo vlastní domény (`ownDomains`: domény společnosti + jména
   a `*.domena` ze schváleného rozsahu) → běh vrátí 409 `foreign-infrastructure`, dokud ten, kdo běh spouští
   (sectests:run), cíle nepotvrdí (`confirmForeign`) s poznámkou (≥ 5 znaků). Potvrzení je v auditu
   (`sectest.tscopix_foreign_confirmed`) i v detailu založení běhu.
5. **Nástroje.** `TSCOPIX_TOOLS` + `dnscheck` (jen jména – IP/CIDR cíl → 400, `TSCOPIX_HOST_ONLY_TOOLS`) a
   `adpaths`; vzorové vektory VEC-POVRCH a VEC-AD-CESTY. Osiřelý CNAME hlásí TscopiX jako nález, CONTIX ho
   neřeší. Evidence s ref `TSCOPIX-STEP-FAILED` / `TSCOPIX-STEP-REJECTED` se počítá do `stats.incomplete`, ne
   mezi nálezy; neúplný běh se v přehledech nepočítá jako dokončený test.

## Důsledky

- crt.sh a DNS jsou vnější závislosti; v testech jsou nahrazené (`deps.surface.fetch` / `resolve`). Výpadek
  crt.sh se zapíše k doméně (`lastError`), nic se nesmaže.
- Do crt.sh odchází jen doména, kterou člověk zadal; do DNS jen jména z certifikátů a cíle běhu.
- Podepisování úloh pro sondu (Ed25519) je samostatná verze 1.243.
