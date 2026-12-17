# Návrhy událostí z Wazuh alertů (§ 14 odst. 1 – detekce událostí)

- Zdroj: Wazuh Indexer (stejné připojení jako zranitelnosti), index `wazuh-alerts-*`, alerty s úrovní pravidla ≥ prahu
  (výchozí 10). Načítání každých 15 minut (plánovač API) nebo tlačítkem „Načíst“.
- Wazuh 5.x (v1.199.0): index `wazuh-findings-v5-*` (findings ve schématu WCS, včetně převedených alertů ze 4.x); závažnost
  pravidla je slovo a převádí se na úroveň (informační 3, nízká 5, střední 8, vysoká 11, kritická 14) – [ADR-282](../../05_decisions/ADR-282-podpora-vice-verzi-wazuhu.md).
- Alerty se seskupí podle pravidla a agenta → **návrh**; přiřadí se k aktivu podle agenta Wazuh (discovery) a k jeho společnosti.
- Opakované alerty navyšují počet u otevřeného návrhu. Po přijetí nebo zamítnutí se stejné pravidlo na stejném agentovi
  7 dní nenavrhuje znovu (jen se navýší počet).
- **Přijetí** založí bezpečnostní událost (k posouzení) s kategorií podle skupin pravidla, časem zjištění = první alert,
  vazbou na aktivum a záznamem v časové ose. **Zamítnutí** vyžaduje zdůvodnění. Obojí je v auditním logu.
- Nastavení: Incidenty → Návrhy z Wazuh → Nastavení (`admin:settings`).
