# ADR-223: AI posouzení významnosti a návrh textů hlášení incidentu

Stav: **přijato** (v1.134.0) – navazuje na ADR-067 (předvyplněné hlášení) a ADR-094 (triáž incidentu AI).

## Kontext

Rozhodnutí o významnosti incidentu (§ 15 zákona č. 264/2025 Sb., čl. 23 NIS2) a vyplnění hlášení NÚKIB
jsou nejpomalejší kroky ve lhůtě 24 h. Podklady (popis, doba výpadku, dotčená aktiva, časová osa) už
v CONTIXu jsou, ale manažer je musí sám přečíst a přepsat do formuláře.

## Rozhodnutí

1. Dvě nové úlohy AI asistenta u incidentu (oprávnění `incidents:read` k vyžádání, `incidents:write` k přijetí):
   - `incident_significance` – navrhne `inScope`, `cyberOrigin`, `intentExcluded`, `toleranceExceeded`
     a oblasti významnosti (`SIGNIFICANCE_AREAS`) s odůvodněním; vstupem je i únosná míra újmy z nastavení
     a režim hlášení. Výstup se validuje proti výčtu oblastí a navrhují se jen změny oproti současnosti.
   - `incident_report_draft` – navrhne texty jen pro **prázdná** pole hlášení (popis, dopad, přijatá opatření,
     IoC, příčina, poučení). Ostatní pole se zahodí; přijatý text se nikdy nepřepíše přes ruční.
2. Kontext je bez jmen osob (žadatel, řešitelé); podklady SOC se do AI neposílají (vyžadují `soc:read`).
3. Nic se neaplikuje bez rozhodnutí člověka; summary připomíná, že rozhodnutí o významnosti je na manažerovi KB.
4. **Bez AI** funguje vše jako dosud: kontrolní seznam významnosti ve formuláři a šablona hlášení
   (`buildIncidentReport`) se seznamem chybějících povinných údajů. Panely AI se bez zapnutého AI nezobrazí.

## Důsledky

- Rozhodnutí AI i člověka jsou v auditním přehledu AI jako u ostatních úloh.
- Oblasti významnosti se v anglickém rozhraní nově překládají.
