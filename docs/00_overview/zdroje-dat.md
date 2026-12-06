# Zdroje dat třetích stran

Data převzatá do CONTIXu z veřejných katalogů a rámců: odkud jsou, v jaké verzi a za jakých podmínek. Při aktualizaci
dat aktualizujte i tento přehled.

## NIST Cybersecurity Framework (CSF) 2.0 – od v1.160

- **Co:** jádro CSF 2.0 – 6 funkcí, 22 kategorií, 106 subkategorií a příklady implementace (původní anglické znění),
  rámec `csf2` (`packages/shared/src/frameworks/data/csf.ts`).
- **Zdroj:** oficiální OSCAL katalog NIST, `github.com/usnistgov/oscal-content`,
  `nist.gov/CSF/v2.0/json/NIST_CSF_v2.0_catalog.json` (verze obsahu 1.2.1, 2026-10-22). Prvky CSF 1.1 stažené ve 2.0
  (`withdrawn`) jsou vynechány.
- **Podmínky:** dílo vlády USA (NIST CSWP 29); v USA není předmětem autorského práva (17 U.S.C. § 105). Zdroj uveden.
- **Mapování** na jiné rámce (např. ISO/IEC 27001:2022) zatím není – oficiální informativní reference NIST (OLIR) nejsou
  v repozitáři OSCAL; doplnit lze z exportu NIST CSF 2.0 Informative References.

## OWASP ASVS 5.0 – od v1.161

- **Co:** OWASP Application Security Verification Standard 5.0.0 – 17 kapitol, 80 oddílů, 345 požadavků s úrovní
  L1–L3, původní anglické znění beze změn; rámec `asvs5` (`packages/shared/src/frameworks/data/asvs.ts`).
- **Zdroj:** `github.com/OWASP/ASVS`, `5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json`.
- **Podmínky:** © OWASP Foundation, **Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)**,
  https://creativecommons.org/licenses/by-sa/4.0/. Uvedení autora a licence je v datovém souboru, v popisu rámce
  a zde; převzatá data podléhají téže licenci (CC BY-SA 4.0 je jednosměrně kompatibilní s GPLv3, CONTIX je AGPL-3.0).

## OWASP Top 10 pro aplikace s LLM 2026 – od v1.163

- **Co:** 10 rizik aplikací s LLM – název, první odstavec popisu, opatření (názvy / první věty bodů) a taktiky MITRE ATLAS,
  které k rizikům přiřadil OWASP (příloha A, primární / podpůrné) – `packages/shared/src/aiThreats.ts`, generuje
  `infra/scripts/ai-threats.py`. Do katalogu hrozeb se doplňují na pokyn (Rizika → Katalog → Hrozby AI).
- **Zdroj:** OWASP GenAI Security Project, repozitář `GenAI-Security-Project/GenAI-LLM-Top10` (commit `9253e38`),
  `2026/final/LLM*.md` a `Appendix_A_Related_Framework_Mappings.md` (ATLAS content v2026.06). Vydání 2026 (4. 8. 2026)
  nahradilo verzi 2025.
- **Podmínky:** © OWASP Foundation, licence Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0),
  https://creativecommons.org/licenses/by-sa/4.0/. Text je převzatý zkráceně (první odstavec, názvy opatření) – to je
  úprava díla; uvedení autora, licence a odkazu je u každé položky katalogu (popis) a zde. Ohrožené složky C/I/A jsou
  návrh CONTIX, ne OWASP.

## MITRE ATLAS – od v1.163

- **Co:** taktiky (16) a techniky bez subtechnik (137) – název, taktiky, zralost a první odstavec popisu
  (`packages/shared/src/aiThreats.ts`). Do katalogu hrozeb se doplňují na pokyn jako hrozby s kódem `AML.T…`.
- **Zdroj:** MITRE ATLAS 2026.11 (27. 11. 2026), repozitář `mitre-atlas/atlas-data` (commit `1d789c0`),
  `dist/ATLAS-latest.yaml` (formát 6.2.0); pořadí taktik podle vztahu `sequences` matice, taktiky technik podle vztahu
  `achieves`.
- **Podmínky:** Apache License 2.0 (níže, plné znění https://www.apache.org/licenses/LICENSE-2.0); převzaté popisy jsou
  zkrácené (první odstavec). ATLAS™ je ochranná známka The MITRE Corporation.

```
Copyright 2021-2026 MITRE

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
```

## MITRE D3FEND – od v1.162

- **Co:** obranné techniky D3FEND (ID, název, taktika, identifikátor stránky) a vztah protiopatření ATT&CK (M…) →
  technika D3FEND (`packages/shared/src/d3fend.ts`, generuje `infra/scripts/d3fend.py`).
- **Zdroj:** ontologie MITRE D3FEND 1.6.0 (release 2026-08-31), repozitář `d3fend/d3fend-ontology`, soubor
  `src/ontology/d3fend-protege.ttl` (commit `d8fefc4`). Použit jen výslovně uvedený vztah `d3f:related` u protiopatření
  ATT&CK; ověřeno proti tabulce https://d3fend.mitre.org/mappings/attack-mitigations. Odvozené vztahy přes digitální
  artefakty nejsou převzaté.
- **Podmínky:** licence MIT (níže). D3FEND™ a ATT&CK® jsou ochranné známky The MITRE Corporation.

```
MIT License

Copyright (c) 2022 The MITRE Corporation

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## MITRE CWE – od v1.160

- **Co:** čísla a názvy slabin a kategorií CWE (bez zastaralých) pro zobrazení u zranitelností
  (`apps/api/src/modules/vulnerabilities/cweNames.ts`).
- **Zdroj:** MITRE CWE List 4.14 (2024-02-29), oficiální XML `cwec_v4.14.xml`, převzaté z balíčku `cwe2` 3.0.0 (nexB,
  PyPI). Novější CWE než verze katalogu se zobrazí jen číslem; odkaz vede na `cwe.mitre.org`.
- **Podmínky:** CWE Terms of Use (níže). Copyright © 2006–2024, The MITRE Corporation. CWE, CWSS, CWRAF, and the CWE
  logo are trademarks of The MITRE Corporation.

```
CWE Usage: MITRE hereby grants you a non-exclusive, royalty-free license to use
CWE for research, development, and commercial purposes. Any copy you make for
such purposes is authorized on the condition that you reproduce MITRE’s
copyright designation and this license in any such copy.

DISCLAIMERS

ALL DOCUMENTS AND THE INFORMATION CONTAINED IN THE CWE ARE PROVIDED ON AN
"AS IS" BASIS AND THE CONTRIBUTOR, THE ORGANIZATION HE/SHE REPRESENTS OR IS
SPONSORED BY (IF ANY), THE MITRE CORPORATION, ITS BOARD OF TRUSTEES, OFFICERS,
AGENTS, AND EMPLOYEES, DISCLAIM ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING
BUT NOT LIMITED TO ANY WARRANTY THAT THE USE OF THE INFORMATION THEREIN WILL NOT
INFRINGE ANY RIGHTS OR ANY IMPLIED WARRANTIES OF MERCHANTABILITY OR FITNESS FOR
A PARTICULAR PURPOSE AND NONINFRINGEMENT.

IN NO EVENT SHALL THE CONTRIBUTOR, THE ORGANIZATION HE/SHE REPRESENTS OR IS
SPONSORED BY (IF ANY), THE MITRE CORPORATION, ITS BOARD OF TRUSTEES, OFFICERS,
AGENTS, AND EMPLOYEES BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE INFORMATION OR THE USE OR OTHER DEALINGS IN THE CWE.
```
