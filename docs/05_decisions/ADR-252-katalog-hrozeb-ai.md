# ADR-252: Katalog hrozeb AI – OWASP Top 10 pro LLM a MITRE ATLAS

Stav: **přijato** (v1.163.0). Navazuje na ADR-249 (veřejné zdroje) a katalog hrozeb dle přílohy č. 3 vyhl. 409/2025 Sb.

## Kontext

Organizace nasazují aplikace s LLM a agenty (a evidují je v modulu AI Act). Katalog hrozeb dle vyhlášky je obecný;
pro analýzu rizik systémů AI chybí konkrétní hrozby. Veřejně dostupné a udržované zdroje: OWASP Top 10 for LLM
Applications (od srpna 2026 vydání 2026) a MITRE ATLAS (taktiky a techniky útoků na AI, měsíční vydání).

## Rozhodnutí

1. Data generuje `infra/scripts/ai-threats.py` z oficiálních repozitářů (OWASP `GenAI-Security-Project/GenAI-LLM-Top10`,
   MITRE `mitre-atlas/atlas-data`, formát 6) do `packages/shared/src/aiThreats.ts`. Původní anglické znění, zkrácené
   (první odstavec popisu, názvy opatření).
2. Vazba riziko OWASP → taktiky ATLAS se přebírá **jen z přílohy A publikace OWASP** (primární / podpůrné), CONTIX
   vlastní mapování nepřidává. Starší vazby na techniky ATLAS z vydání 2025 se nepoužijí – vydání 2026 je nahradilo.
3. Položky se do katalogu **nedoplňují automaticky**, ale na pokyn (sady `llm`, `atlas`) jako běžné, nevýchozí položky
   (`isBuiltin = false`, `source` = zdroj a verze) – katalog organizace bez AI zůstane beze změny a nepotřebné položky
   jde deaktivovat nebo smazat. Doplnění je idempotentní podle kódu (`LLM01:2026`, `AML.T0051`); aktualizace dat
   existující položky nepřepíše (mohou být upravené a navázané na rizika). Rizika OWASP (10) se doplní aktivní,
   techniky ATLAS (137) **neaktivní** – aktivní hrozby se v pokrytí katalogu posuzují u každého primárního aktiva,
   137 nových položek by zahltilo pokrytí i trend „neposouzené hrozby“; ATLAS slouží jako knihovna k výběru.
4. C/I/A: u rizik OWASP návrh CONTIX (uvedený v generátoru), u technik ATLAS všechny tři složky.
5. Licence: OWASP CC BY-SA 4.0 – uvedení autora, licence a odkazu v popisu každé položky a v přehledu zdrojů dat;
   ATLAS Apache 2.0 – licenční hlavička v přehledu zdrojů dat a v datovém souboru. Obě jsou slučitelné s AGPL-3.0.

## Důsledky

- Nové vydání ATLAS / OWASP: spustit generátor; už doplněné položky se nemění (nové kódy se doplní dalším pokynem).
- Možné rozšíření: subtechniky a protiopatření ATLAS (AML.M…), vazba na evidenci systémů AI (AI Act), mapování OWASP
  na CWE / NIST z téže přílohy A.
