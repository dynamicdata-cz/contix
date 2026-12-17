# ADR-282: Podpora více verzí Wazuhu (4.x a 5.x)

Stav: **přijato** (v1.199.0). Navazuje na [ADR-187](ADR-187-wazuh-agenti-v-mape.md) (agenti Wazuhu) a vícenásobná připojení Wazuhu.

## Kontext

Wazuh 5.0 mění rozhraní, na kterých CONTIX stojí (ověřeno na instalaci 5.0.0 rc3 s OpenSearch 3.6):

- Wazuh API už nemá `/syscollector`, `/sca`, `/rules`, `/active-response` ani `/manager/info` (404). Zůstává `GET /`
  (verze API), autentizace a `GET /agents` (nová pole `registerIP`, `status_code`, `dateAdd`). Agent 000 neexistuje.
- Inventář agentů je v indexeru: `wazuh-states-inventory-system|hardware|interfaces|networks|packages-*`, SCA ve
  `wazuh-states-sca-*` (výsledek „Passed / Failed / Not applicable“), zranitelnosti ve `wazuh-states-vulnerabilities*`
  s polem `wazuh.agent.id`, katalog pravidel ve `wazuh-threatintel-rules*`.
- Alerty jsou *findings* ve schématu WCS (`wazuh-findings-v5-*`): `@timestamp`, `wazuh.rule.id|title|tags|level`,
  `wazuh.agent.*`, `source.ip`. Úroveň pravidla je slovo (informational … critical). Převedené alerty ze 4.x leží v
  indexu `wazuh-legacy-4x-alerts-*`, který vzor `wazuh-findings-v5-*` zahrnuje; dokument má původní alert v `legacy.alert`.
- Pravidla jsou detektory Sigma s identifikátorem UUID, ne XML s číselným ID.

Zákazníci budou přecházet postupně, takže CONTIX musí obsluhovat obě verze současně (i u jednoho zákazníka).

## Rozhodnutí

1. **Verze u připojení**: `version` = `auto | 4 | 5` (výchozí `auto`). Zjištěná verze z `GET /` se ukládá do
   `connections.state.apiVersion` (TTL 6 h; při synchronizaci Discovery vždy znovu). Bez zjištění platí 4 (dosavadní
   chování). Žádná migrace – konfigurace i stav jsou JSON.
2. **Adaptační vrstva** (`connections/wazuhAdapter.ts`), žádné větvení `if (v5)` po modulech. Vnitřní model zůstává tvar
   alertu Wazuhu 4. Pro 5.x adaptér:
   - převádí dotaz nad alerty: pole 4.x → WCS, neznámé pole → `legacy.alert.<pole>`, `range rule.level ≥ N` → `terms`
     nad slovy, `timestamp` → `@timestamp`; ve výběru polí (`_source`, `fields`) požádá o obě varianty;
   - výsledky převádí zpět (`wazuh5ToAlert`); dokument z legacy indexu vrací `legacy.alert` beze změny;
   - inventář, SCA a katalog pravidel čte z indexeru (scroll, `ignore_unavailable`).
   Moduly volají `alertsSearch`, `wazuh5Inventory`, `wazuh5Sca`, `wazuh5Rules`; SCA má zdroj `ScaSource` (API / indexer).
3. **Výchozí vzory indexů podle verze** (`WAZUH_INDEX_DEFAULTS`): 4.x `wazuh-alerts-*` a `wazuh-states-vulnerabilities-*`,
   5.x `wazuh-findings-v5-*` a `wazuh-states-vulnerabilities*`. Uložený vzor, který se nezměnil od výchozího pro 4.x, se
   u 5.x nahradí výchozím pro 5.x; vlastní vzor zůstává.
4. **Závažnost 5.x → úroveň**: informational 3, low 5, medium 8, high 11, critical 14 (`WAZUH5_LEVELS`). Minimální úroveň
   alertů se u 5.x nastavuje slovem.
5. **Schopnosti** (`wazuhCapabilities`): u 5.x `activeResponse = false`, `tuningXml = false`, `needsIndexer = true`.
   - Blokace IP pro alert z Wazuhu 5 skončí srozumitelnou chybou; formulář zásahu na omezení upozorní.
   - Ladění pravidel: návrhy a simulace fungují (čtou findings), export `local_rules.xml` platí jen pro 4.x – u 5.x
     je návrh doporučení k ruční úpravě ve Wazuh Dashboardu. `GET /soc/tuning/wazuh` (`soc:read`) vrací verze a schopnosti
     připojení v dosahu uživatele.
   - Synchronizace Discovery u 5.x bez indexeru skončí chybou s vysvětlením (ruční běh HTTP 400, plánovač pokračuje
     dalším připojením).
6. **Bez závislosti na agentovi 000 a `node_name`**: verze manageru pro porovnání agentů = verze API. Agent starší hlavní
   verze než manager se označí „čeká na upgrade“ (`awaitingUpgrade`).
7. Test připojení uloží zjištěnou verzi a u 5.x připomene nutnost indexeru; test indexeru u 5.x spočítá i inventář a findings.

## Důsledky

- Stávající chování pro 4.x se nemění (stejné dotazy, stejné testy).
- Schéma 5.x je ověřené na rc3; změny polí ve finálním vydání se řeší jen v adaptéru (mapa `WAZUH5_ALERT_FIELDS`, čtení inventáře).
- Předpoklad k ověření: velikost RAM v `wazuh-states-inventory-hardware` je v bajtech (převádí se na kB jako u 4.x).
- Ladění pravidel s číselným ID nejde použít na pravidla Sigma (UUID); přímé zapisování do Wazuhu 5 zůstává mimo rozsah.
- Active response u 5.x (monitory a data stream `wazuh-active-responses`) zatím CONTIX nepodporuje.
