# ADR-221: Alert z kontroly SBOM

Stav: **přijato** (v1.132.0) – navazuje na ADR-093 (OSV, VEX), ADR-201 (Harbor) a ADR-220 (SBOM z adresy).

## Kontext

Kontrola SBOM (párování komponent se zranitelnostmi) běží automaticky – po nahrání či stažení SBOM, po skenu
v Harboru a po aktualizaci databáze OSV. Nový nález se ale objevil jen v seznamu zranitelností produktu; nikdo
na něj neupozornil a aktivně zneužívaná zranitelnost (CRA čl. 14: včasné varování do 24 h) mohla zapadnout.

## Rozhodnutí

1. `syncSbomAlerts` běží na konci každého párování (`matchProducts`) a po změně stavu VEX.
2. Nový nález (zdroj jiný než ruční, stav „šetří se“ / „zasaženo“) → alert SOC `source = "sbom"`, skupina
   `sbom:<id nálezu>` – jeden alert na nález, nikdy znovu (ani po zavření). Úroveň: KEV = kritická, jinak podle
   závažnosti OSV (slovní stupeň nebo CVSS vektor). Upozornění řeší stávající `notifyNewAlerts`.
3. KEV u produktu s rolí výrobce → hlášení CRA druhu `vulnerability` s CVE a okamžikem zjištění = teď (pokud
   pro stejné CVE neexistuje otevřené hlášení). Dovozce / distributor hlášení nezakládá (jen alert).
4. Otevřený alert nálezu, který zmizel ze SBOM nebo má VEX „nezasaženo“ / „opraveno“, se zavře (zamítnuto,
   verdikt „neškodná aktivita“, důvod).
5. Výchozí okamžik `cra.sbomAlerts.since` se uloží při prvním běhu – starší nálezy alerty nevytvoří.
