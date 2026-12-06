# ADR-250: OWASP ASVS 5.0 jako rámec

Stav: **přijato** (v1.161.0). Navazuje na ADR-249 (veřejné zdroje) a ADR-077 (CIS – implementační skupiny).

## Kontext

DynamicData používá metodiku bezpečného vývoje podle OWASP SAMM. ASVS je praktický katalog ověřitelných požadavků na
aplikaci – vhodný pro posouzení konkrétní aplikace nebo dodavatele softwaru a jako doplněk SAMM.

## Rozhodnutí

1. Vestavěný volitelný rámec `asvs5`: ASVS 5.0.0 z oficiálního JSON exportu OWASP, původní anglické znění beze změn
   (oficiální český překlad 5.0 není). Požadavek = požadavek ASVS (345), oddíl = kapitola (17), kontext = oddíl kapitoly,
   úroveň L1–L3 (`level`, `ref` „V1.1.1 · L2“).
2. **Cílová úroveň** (`asvsLevel`, 1–3, výchozí 1) v nastavení a v přepisech společnosti – stejný mechanismus jako
   implementační skupina CIS: požadavky nad úrovní jsou bez výslovného posouzení neaplikovatelné s odůvodněním.
3. **Licence CC BY-SA 4.0**: uvedení autora a licence v datovém souboru, popisu rámce (zdroj) a v přehledu zdrojů dat;
   převzatá data zůstávají pod CC BY-SA 4.0 (jednosměrná kompatibilita s GPLv3; CONTIX je AGPL-3.0).
4. Bez automatického mapování na ostatní rámce (OWASP mapování na CWE existuje – lze využít později).
