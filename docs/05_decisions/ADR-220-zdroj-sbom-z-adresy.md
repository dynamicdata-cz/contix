# ADR-220: Zdroj SBOM z adresy

Stav: **přijato** (v1.130.0)

## Kontext

SBOM produktu CRA šlo dosud do CONTIXu dostat ručním nahráním souboru nebo ze SBOM obrazu v Harboru (ADR-201).
Výrobce, který SBOM vydává ze svého systému (build, portál produktu – např. Wombat na `/api/system/sbom`), ho musel
po každé verzi stáhnout a nahrát ručně; komponenty v CONTIXu pak zastarávaly a párování zranitelností (ADR-093)
pracovalo se starým seznamem.

## Rozhodnutí

1. U produktu CRA lze nastavit **zdroj SBOM**: adresa (http/https), volitelný token, ověřování TLS nebo vlastní
   certifikační autorita (PEM), automatické stahování. Uloženo v `cra_products.sbom_source` (token jen šifrovaně
   `tokenEnc`, do odpovědí API ani auditu se nevrací), stav v `sbom_source_state`.
2. CONTIX jen **čte**: `GET` s `Authorization: Bearer <token>`. Přesměrování se nesleduje (token nesmí odejít na
   jinou adresu), limit 10 MB a 30 s. Odpověď musí být CycloneDX nebo SPDX JSON (`parseSbom`).
3. Komponenty se nahradí jen při změně: otisk seznamu komponent (`componentsDigest`, purl / název / verze,
   nezávisle na pořadí a čase SBOM). Beze změny = stav `unchanged`, nic se nepřepisuje.
4. Ručně nahraný SBOM má přednost (stejně jako u Harboru): zdroj ho bez výslovného „Nahradit staženým SBOM“
   nepřepíše (stav `manual`). Ruční nahrání i SBOM z Harboru zruší příznak `fromSource`.
5. Plánovač stahuje jednou za 24 h (`autoSbomSourceSync`), jen produkty se zapnutým automatickým stahováním.
   Ručně: tlačítko „Stáhnout teď“ (`POST /cra/:id/sbom-source/sync`, audit `cra.sbom_source_synced`).
6. Po načtení nových komponent se přepočítá párování zranitelností (`matchProducts`).

## Důsledky

- Výrobce s vlastním SBOM endpointem (Wombat, jiné produkty) má komponenty v CONTIXu aktuální bez ruční práce.
- Adresu zadává uživatel s právem upravovat produkt; CONTIX na ni přistupuje ze serveru (i do vnitřní sítě) –
  stejně jako u Harboru, Wazuhu nebo DefectDojo.
- Balíčky operačního systému v obrazech kontejnerů dál pokrývá Harbor (ADR-201), ne zdroj SBOM.
