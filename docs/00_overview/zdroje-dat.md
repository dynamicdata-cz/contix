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
