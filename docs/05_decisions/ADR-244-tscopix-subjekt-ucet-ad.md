# ADR-244: Subjekt nálezu TscopiX – účet Active Directory

Stav: **přijato** (v1.154.0). Navazuje na ADR-243 (integrace TscopiX) a ADR-184/185 (modul Identity).

## Kontext

Vektor `VEC-AD-HYGIENA` (nástroj `adcheck` v TscopiX) hlásí nálezy na účtech AD: `target` = `sAMAccountName`.
CONTIX ale páruje evidenci na **aktiva** a cíl kontroluje proti **schválenému rozsahu testů**. Jméno účtu v rozsahu
není (rozsah povoluje testovat systémy – doménu, řadič domény), takže celá dávka skončila `422 unmapped-findings`.

Zvažované možnosti:

1. **Nový typ aktiva „účet AD“** – stovky až tisíce položek v registru aktiv, který podle ZKB eviduje systémy,
   služby, informace, lidi a dodavatele; účty by se navíc rozcházely s adresářem. Zamítnuto.
2. **Automatické založení neznámého aktiva z evidence** – externí nástroj by zapisoval do registru a obcházel kontrolu
   rozsahu (ADR-243 bod 3). Zamítnuto.
3. **Subjekt nálezu** – cíl zůstává testovaný systém, účet je subjekt v něm. Účty AD už CONTIX má v modulu Identity
   (`identity_accounts`, zdroj Active Directory, `login` = `sAMAccountName`). **Přijato.**

## Rozhodnutí

1. Kontrakt evidence **1.1**: nález má volitelné `subject: { kind: "ad-account", id }` (striktně; jiný druh = `400`).
   `schemaVersion` smí být `1.0` i `1.1`; verze 1.0 bez subjektu se zpracuje jako dřív.
2. `target` musí být testovaný systém v rozsahu (doména, řadič domény). Kontrola rozsahu a párování na aktivum se
   nemění – nález se uloží k aktivu řadiče domény a dál jde do zranitelností, semaforu, úkolů a rizik přes aktivum.
3. Subjekt se uloží k nálezu (`sec_test_findings.subject_kind`, `subject_id`) a spáruje s účtem v modulu Identity
   téže společnosti: zdroj druhu `ad`, účet neodstraněný, `login` bez ohledu na velikost písmen; tvar `DOMÉNA\účet`
   se porovná podle části za lomítkem. Stejný login ve více zdrojích AD = nejednoznačné, bez vazby.
4. Účet, který v Identity není, **neblokuje** příjem: problém `unknown-account` v odpovědi `202` a ve varování běhu,
   nález se uloží bez vazby. Vazbu doplní další dávka po synchronizaci zdroje AD.
5. Klíč nálezu obsahuje subjekt (`kód \0 druh:id`), takže stejné pravidlo na různých účtech jsou různé nálezy.
   Nálezy bez subjektu mají klíč jako ve v1.153.
6. Detail účtu v Identity ukazuje nálezy bezpečnostních testů (jen s oprávněním `sectests:read` ve společnosti účtu);
   nález v Bezpečnostních testech ukazuje účet a odkaz `/identity/accounts?account=<id>`.

## Důsledky

- TscopiX musí v `adcheck` posílat `target` = testovaná doména / řadič domény (parametr kroku) a účet v `subject`;
  kód pravidla do `ref` (např. `AD-PASSWD_NOTREQD`). Zadání pro TscopiX je mimo repozitář CONTIXu.
- V rozsahu musí být cíl domény a v aktivech řadič domény (hostname / FQDN).
- Další druhy subjektu (účet Entra ID, skupina, počítač AD) lze doplnit stejně; zatím jen `ad-account`.

## Ověření

API test: neznámý druh subjektu `400`; dávka 1.1 se třemi nálezy – vazba na účet (i velkými písmeny a `DOMÉNA\účet`),
neznámý účet `unknown-account`, tři různé nálezy na řadiči domény, opakovaná dávka bez zdvojení, detail účtu v Identity
s nálezy testů, dávka 1.0 bez subjektu dál `202`.
