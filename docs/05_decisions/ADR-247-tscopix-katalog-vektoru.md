# ADR-247: Katalog vektorů TscopiX v CONTIXu

Stav: **přijato** (v1.157.0). Navazuje na ADR-243 (integrace TscopiX) a ADR-246 (pull protokol sondy).
Podklad: handoff „Katalog vektorů (TscopiX)“ z repozitáře TscopiX.

## Kontext

TscopiX načítal definice vektorů z lokálních `configs/vektor-*.json`; CONTIX měl jen seznam ID u připojení (ručně
nebo z heartbeatu). CONTIX je ale management plane: má určovat, které vektory smí sonda spouštět, v jaké verzi a které
kroky jsou invazivní – na tom stojí guardrail TscopiX (invazivní krok jen po schválení v CONTIXu).

## Rozhodnutí

1. **Katalog patří společnosti** (`tscopix_vektors`, unikátní `company_id + vektor_id`). Připojení (sonda) smí spouštět
   všechny zapnuté vektory katalogu, nebo jen vybrané (`config.vektorIds`). Rozsah cílů dál určuje schválený rozsah
   testů (engagement) u úlohy, katalog určuje *co* a *jak*.
2. **Schéma** přesně podle TscopiX: `id` `^[A-Za-z0-9._-]{1,100}$`, `name`, `version`, `description?`, `steps[]`
   (`tool`, `params` string→string, `invasive`). Podporované nástroje a parametry: `nmap` (`ports`), `nuclei`
   (`tags`, `severity` ⊂ info/low/medium/high/critical), `adcheck` (bez parametrů). Neznámý nástroj, cizí parametr
   nebo neplatná hodnota (např. `ports` jen čísla, rozsahy a čárky) → `400`. Seznam je v `TSCOPIX_TOOLS`
   (shared) a rozšiřuje se spolu s TscopiX.
3. **`invasive` je autoritativní** z CONTIXu. Úpravy katalogu smí `admin:settings` společnosti; každá změna jde do auditu
   (u změny invazivnosti zvlášť označená). ID po založení nejde změnit (odkazují se na něj běhy a sondy).
4. **Verze vektoru**: změna kroků bez ruční změny verze verzi zvýší (`x.y` → `x.(y+1)`), přejmenování ji nemění.
5. **`catalogVersion`** = otisk obsahu katalogu sondy (`c-` + 16 hex SHA-256) – deterministický, mění se jen se změnou
   obsahu (i výběru u připojení a nástrojů sondy); vrací se i v `ETag`, `If-None-Match` → `304`.
6. **Filtrování na straně CONTIXu**: sonda dostane jen zapnuté vektory z výběru připojení, a když v heartbeatu hlásí
   `tools`, jen vektory, jejichž všechny kroky ty nástroje používají. Vektory, které sonda neumí, se neposílají.
7. **Heartbeat**: volitelně `catalogVersion` → odpověď `catalogStale`; `tools`. Seznam `vektory` od sondy se jen
   eviduje (co má sonda lokálně) a katalog už nepřepisuje.
8. **Úlohy**: spustit jde jen vektor z katalogu připojení; při vyzvednutí se ověří znovu (vypnutý/smazaný/nepovolený →
   úloha `failed`, sondě se nepředá). Úloha nese `vektorVersion` a `catalogVersion`, aby sonda poznala zastaralý katalog.
9. **Výchozí katalog** nové společnosti = vzorové `configs` TscopiX (VEC-PERIMETR-EXT, VEC-AD-HYGIENA), založí se
   při prvním použití (audit `sectest.tscopix_catalog_seeded`).

## Důsledky

- TscopiX doplní klienta katalogu (stažení s ETag, validace, fallback na lokální `configs`, hlášení `tools` a
  `catalogVersion` v heartbeatu).
- Nový nástroj v TscopiX = rozšíření `TSCOPIX_TOOLS` v CONTIXu (jinak ho katalog neumí uložit).

## Ověření

API test: výchozí katalog, validace (nástroj, parametr, hodnota, ID, prázdné kroky, duplicita), invazivní krok,
`401`/`200`/`304` s ETag, heartbeat `catalogStale`, zvýšení verze, neměnné ID, výběr u připojení (i neplatné ID),
filtrování podle nástrojů sondy, spuštění jen z katalogu, vypnutý vektor před vyzvednutím, smazání a audit.
E2E: založení vektoru s invazivním krokem v UI a jeho stažení sondou.

## Doplnění

- v1.158.0: nástroje `httpcheck`, `hostaudit`, `mailcheck` (bez parametrů) a vzorové vektory VEC-WEB-ZAKLAD, VEC-WEB-APP,
  VEC-LINUX-HARDENING, VEC-MAIL-DNS; existující katalog lze doplnit o chybějící vzorové vektory (upravené se nemění).
