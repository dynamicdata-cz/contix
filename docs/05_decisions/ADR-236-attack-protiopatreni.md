# ADR-236: Protiopatření MITRE ATT&CK a opatření organizace v matici pokrytí

Stav: **přijato** (v1.146.0) – doplňuje ADR-233 a ADR-235. **Mapování protiopatření na ISO je návrh CONTIX ke schválení.**

## Kontext

Matice pokrytí ukazuje slepá místa detekce. Pro rozhodnutí, co s nimi, chybělo propojení na prevenci: které opatření
organizace má danou techniku omezovat a zda je zavedené.

## Rozhodnutí

1. Data MITRE ATT&CK Enterprise v20.1 (`mitre/cti`, tag `ATT&CK-v20.1`): vztahy „mitigates“ protiopatření (M…) →
   techniky; dílčí techniky se počítají k nadřazené; jen techniky sledované v matici (58 ze 77 má protiopatření).
   Generuje `infra/scripts/attack-mitigations.py` do `shared/attackMitigations.ts` (ručně neupravovat).
2. Protiopatření → opatření ISO/IEC 27001:2022 příl. A podle tabulky níže (návrh CONTIX). M1055 „Do Not Mitigate“
   a M1056 „Pre-compromise“ se nezobrazují (nejde o zaveditelné opatření).
3. Opatření ISO → požadavky vyhlášek 409/410 přes existující mapování `CROSSWALK_409` (paragraf vyhlášky 409, jehož
   mapování obsahuje opatření ISO, a odpovídající paragraf vyhlášky 410).
4. Opatření organizace se hledají podle navázaných požadavků (`control_requirements`): shoda `iso` (navázáno přímo na
   opatření ISO) je přesná, shoda `decree` (jen paragraf vyhlášky) je tematická a v UI je tak označená.
5. API `GET /api/soc/coverage/:technique` (`soc:read`; opatření jen ze společností s `controls:read`). V detailu
   techniky v matici: protiopatření, opatření ISO a vaše opatření se stavem zavedení, nebo upozornění, že žádné není.

## Mapování protiopatření MITRE → ISO/IEC 27001:2022 příl. A (návrh CONTIX)

| MITRE | Protiopatření | ISO 27001:2022 příl. A |
|---|---|---|
| M1013 | Application Developer Guidance | A.8.25, A.8.28 |
| M1015 | Active Directory Configuration | A.5.15, A.8.9 |
| M1016 | Vulnerability Scanning | A.8.8 |
| M1017 | User Training | A.6.3 |
| M1018 | User Account Management | A.5.15, A.5.18, A.8.2 |
| M1019 | Threat Intelligence Program | A.5.7 |
| M1020 | SSL/TLS Inspection | A.8.16, A.8.20 |
| M1021 | Restrict Web-Based Content | A.8.23 |
| M1022 | Restrict File and Directory Permissions | A.8.3 |
| M1024 | Restrict Registry Permissions | A.8.3, A.8.9 |
| M1025 | Privileged Process Integrity | A.8.2, A.8.9 |
| M1026 | Privileged Account Management | A.8.2, A.8.18 |
| M1027 | Password Policies | A.5.17 |
| M1028 | Operating System Configuration | A.8.9 |
| M1029 | Remote Data Storage | A.8.13, A.8.15 |
| M1030 | Network Segmentation | A.8.22 |
| M1031 | Network Intrusion Prevention | A.8.16, A.8.20 |
| M1032 | Multi-factor Authentication | A.8.5 |
| M1033 | Limit Software Installation | A.8.19 |
| M1034 | Limit Hardware Installation | A.7.10, A.8.1 |
| M1035 | Limit Access to Resource Over Network | A.5.15, A.8.20, A.8.22 |
| M1036 | Account Use Policies | A.5.15, A.8.5 |
| M1037 | Filter Network Traffic | A.8.20, A.8.21 |
| M1038 | Execution Prevention | A.8.7, A.8.19 |
| M1039 | Environment Variable Permissions | A.8.9 |
| M1040 | Behavior Prevention on Endpoint | A.8.7 |
| M1041 | Encrypt Sensitive Information | A.8.24 |
| M1042 | Disable or Remove Feature or Program | A.8.9, A.8.19 |
| M1043 | Credential Access Protection | A.5.17, A.8.5 |
| M1044 | Restrict Library Loading | A.8.9 |
| M1045 | Code Signing | A.8.19, A.8.24 |
| M1046 | Boot Integrity | A.8.9 |
| M1047 | Audit | A.8.15, A.8.34 |
| M1048 | Application Isolation and Sandboxing | A.8.7, A.8.31 |
| M1049 | Antivirus/Antimalware | A.8.7 |
| M1050 | Exploit Protection | A.8.7, A.8.9 |
| M1051 | Update Software | A.8.8 |
| M1052 | User Account Control | A.8.2, A.8.9 |
| M1053 | Data Backup | A.8.13 |
| M1054 | Software Configuration | A.8.9 |
| M1055 | Do Not Mitigate | — (nelze zavést) |
| M1056 | Pre-compromise | — (nelze zavést) |
| M1057 | Data Loss Prevention | A.8.12 |
| M1060 | Out-of-Band Communications Channel | A.5.26, A.5.29 |

## Licence

ATT&CK® © The MITRE Corporation, použito podle podmínek užití ATT&CK (volné užití s uvedením zdroje); zdroj a verze
jsou v UI i v generovaném souboru.

## Důsledky

- Bez migrace. Nová verze ATT&CK = přegenerovat skriptem; mapování na ISO se udržuje ve skriptu.
- Kvalita výsledku závisí na tom, jak má organizace opatření navázaná na požadavky rámců.
