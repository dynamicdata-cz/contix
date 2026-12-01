# ADR-213: Klíče a vzdálené přístupy v detailu aktiva; CI bez opakovaných testů u tagů

Stav: **přijato** (v1.122.0) – navazuje na ADR-207 (evidence bez vlastního modulu) a ADR-101 (zpětné vazby).

## Kontext

1. Kryptografické klíče a vzdálené přístupy mají vazbu na aktivum, ale v detailu aktiva nebyly vidět
   (`RELATION_COVERAGE`: `elsewhere`).
2. Push vydání do GitLabu (commit + tag) spouštěl dvě úplné pipeline se stejným obsahem; u více tagů najednou
   GitLab část pipeline nevytvořil a v přehledu vypadaly verze zdvojeně. Na GitHubu totéž (main + tag).

## Rozhodnutí

1. Nové druhy zpětných vazeb `crypto_key` (assets:read) a `remote_access` (identity:read) – karta „Kde je
   záznam použit“ u aktiva ukazuje klíče (termín výměny / stav) a vzdálené přístupy (od – do) s odkazem do evidence.
2. GitLab: `workflow:rules` – pipeline pro větve a merge requesty (bez duplicity větev + MR), u tagu jen `build`
   (SBOM) a ruční `publish`; `typecheck`, `audit`, `test` a `e2e` mají `.not_on_tag`.
   GitHub Actions: jen `main` a pull requesty (tag ukazuje na stejný commit jako main).

## Důsledky

- Tag, který by ukazoval na commit mimo main, by se neotestoval – vydání proto vždy z main (`vydani.sh`).
