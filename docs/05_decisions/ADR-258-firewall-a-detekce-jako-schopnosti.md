# ADR-258: Firewall a detekce (SIEM) jako bezpečnostní schopnosti

Stav: **přijato** (v1.171.0). Navazuje na ADR-114 (scénáře z dat), ADR-119 (pokrytí detekcí) a ADR-195 (zóny).
První krok modelování prostředí: generátor stromu rizik (ADR-259) staví na profilu schopností.

## Kontext

Profil schopností měl osm položek; firewall a SIEM – nejčastější prvky obrany, které zákazníci uvádějí – chyběly.
CONTIX přitom má data, ze kterých se dají odvodit: bezpečnostní zóny s hodnocením vazeb přes hranice a řízenými
přechody (ADR-195), zdroje dat aktiv (agent, kolektor, Wazuh) a pokrytí technik ATT&CK detekcí (ADR-119).

## Rozhodnutí

1. **Firewall a filtrování provozu** (`network_filtering`): pokrytí = podíl vazeb úrovně „high“ přes hranici zón
   (`zoneFlowLevel`) s řízeným přechodem. Aktivum dostupné z internetu mimo DMZ stav sníží nejvýš na částečný.
   Bez zón, bez aktiv v zónách nebo bez rizikových vazeb a vystavení je stav neznámý – rozhodne deklarace.
2. **Detekce** (`detection`): pokrytí = podíl serverů, VM a síťových a bezpečnostních zařízení se zdrojem dat.
   Má-li polovina a více technik ze šablon scénářů stav „slepé místo“, stav klesne o stupeň (logy se sbírají, ale
   nic je nevyhodnocuje). Bez zdrojů dat a bez měření detekce je stav neznámý.
3. Nové signály na úrovni aktiva: `uncontrolled_flow` (cíl rizikové vazby), `exposed_outside_dmz`, `unmonitored`.
4. **Zpětná kompatibilita**: nové schopnosti a signály se do výpočtu úrovně zranitelnosti a jistoty započtou jen
   tam, kde je jejich stav známý; do otisku scénáře (podnět „změna dat scénáře“) jen při slabině (slabá schopnost,
   signál > 0). Aktualizace tak sama nezmění úrovně ani nevyvolá podněty u firem bez těchto dat.

## Důsledky

- Bez migrace (klíče schopností jsou text). Deklarace nových schopností funguje stávajícím rozhraním.
- Segmentace se dál měří ze síťových segmentů skenu; sjednocení s bezpečnostními zónami je možné později.
