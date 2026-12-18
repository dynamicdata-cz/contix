# Discovery – Wazuh a síťový sken

## Architektura konektorů

Každý konektor implementuje rozhraní `Connector` (`apps/api/src/modules/discovery/types.ts`) – async generátor,
který vrací normalizované položky `DiscoveredAsset`. Zbytek (párování, zápis, statistiky, log) je společný:

```
konektor.collect()  ──▶  DiscoveredAsset  ──▶  ingestDiscovered()  ──▶  assets + asset_sources + asset_software
                                               (reconcile.ts)            discovery_runs (stav, statistiky, log)
```

Přidání nového zdroje = nový soubor v `connectors/` + route. Párování a UI se nemění.

## Wazuh

**Zdroj:** Wazuh Server API (manager, výchozí port 55000).

| Endpoint | Data |
|---|---|
| `POST /security/user/authenticate` | JWT token |
| `GET /agents` (stránkováno) | ID, jméno, IP, stav, verze agenta, skupiny, OS |
| `GET /syscollector/{id}/os` | OS, verze, architektura (hostname z inventáře jen pro informaci) |
| `GET /syscollector/{id}/hardware` | sériové číslo desky, CPU, RAM |
| `GET /syscollector/{id}/netiface`, `/netaddr` | MAC a IP adresy |
| `GET /syscollector/{id}/packages` | instalovaný software |

**Identita zařízení:** název a hostname aktiva = registrované jméno agenta (Wazuh ho drží unikátní). Hostname z inventáře OS se
nepoužívá – u starého nebo klonovaného agenta bývá zastaralý a spojoval různé servery do jednoho aktiva. Liší-li se od jména agenta,
uloží se do atributu `wazuh.osHostname` (v1.187.2).

**Nastavení:** Administrace → **Konektory** → Wazuh (URL, uživatel, heslo, TLS) → *Otestovat připojení* → *Uložit*.
Heslo se ukládá šifrovaně (AES-256-GCM, klíč z `APP_SECRET`) a do prohlížeče se nevrací.
Alternativně `.env`: `WAZUH_API_URL`, `WAZUH_API_USER`, `WAZUH_API_PASSWORD`, `WAZUH_VERIFY_TLS` (použije se, dokud se nastavení neuloží v administraci).

**Doporučení:**

- V Wazuhu vytvořit **dedikovaného read-only uživatele** (RBAC politika jen `agent:read` a `syscollector:read`).
- `WAZUH_VERIFY_TLS=false` jen pro test s self-signed certifikátem; v provozu přidat CA Wazuhu.
- `source_ref` = ID agenta → opakovaná synchronizace je idempotentní.
- Agenti ve stavu `never_connected` se přeskakují.
- **Jméno agenta vs. hostname OS** (v1.203.2): identita aktiva z Wazuhu je jméno agenta; hostname z inventáře OS se
  předává jako `altHostnames` a dovolí shodu s aktivem jiného zdroje (agent CONTIX) jen při shodě fyzické MAC nebo
  sériového čísla, nebo – když druhý zdroj MAC nehlásí (sběrač CONTIX) – IP agentu (v1.203.3). Takto spárované aktivum
  si ponechá svůj hostname; Duplicity aktiv berou hostname OS v úvahu. MAC adresy QEMU/KVM (`52:54:00:…`) jsou identitou, i když mají příznak lokálně spravované adresy.
- **Wazuh 5.x** (v1.199.0, [ADR-282](../../05_decisions/ADR-282-podpora-vice-verzi-wazuhu.md)): API už nemá `/syscollector`;
  agenti se čtou z `GET /agents`, inventář hromadně z indexeru (`wazuh-states-inventory-system|hardware|interfaces|networks|packages-*`,
  vazba přes `wazuh.agent.id`). Indexer je proto u 5.x povinný. Agent, pro kterého inventář ještě není, se založí jen s údaji
  z `/agents` a v logu běhu se uvede.
- Budoucí rozšíření: zranitelnosti agentů (vulnerability detector) → vazba na rizika.

## Síťový sken (nmap)

**Výchozí stav: vypnuto.** Aktivní skenování sítě může narušit provoz (OT/ICS zařízení!) a v cizí síti je nelegální –
proto platí:

1. Sken musí zapnout správce v Administraci → **Konektory** (nebo `SCAN_ENABLED=true` v `.env`).
2. Allow-list povolených rozsahů (max /16 na rozsah); každý cíl musí ležet uvnitř.
3. nmap musí být nainstalovaný tam, kde běží API (`brew install nmap` / `apt install nmap`); administrace to ověří.
4. Cíle se validují: pouze IPv4 adresa nebo CIDR (žádné hostname ani přepínače nmapu → ochrana proti injection).
5. Limit velikosti jednoho skenu (4096 adres).
6. Každý běh se zapisuje do `discovery_runs` (kdo/kdy/co) – auditní stopa.

**Profily:**

| Profil | nmap | Poznámka |
|---|---|---|
| `ping` | `-sn -T4` | jen živé hosty (+ MAC v lokálním segmentu) |
| `standard` | `-T4 -F -sV --version-light` | top 100 portů + služby |
| `os_detect` | `-T4 -F -O --osscan-limit` | detekce OS, vyžaduje root / CAP_NET_RAW |

**Typ aktiva** se odhaduje z OS, výrobce MAC a portů (např. port 9100 → tiskárna, Fortinet → bezpečnostní zařízení).
`source_ref` = MAC (pokud je vidět), jinak IP.

**Cílová architektura – collector:** v produkci nespouštět sken z API serveru, ale z malého **collectoru**
(`apps/collector`, Bun binárka / kontejner) umístěného v daném síťovém segmentu. Collector si stáhne úlohu,
provede sken a výsledky (`DiscoveredAsset[]`) pošle na API s tokenem `discovery:write`. Kód parseru je sdílený.

**Alternativy / doplňky ke zvážení:** pasivní discovery (ARP/DHCP logy, NetFlow), SNMP dotazy na switche (ARP/MAC tabulky, LLDP),
Active Directory (počítačové účty), cloud API (AWS/Azure/GCP inventory), Microsoft Intune / Entra ID zařízení.

## Fronta úloh

Skeleton pouští běh na pozadí v procesu API. Pro produkci: **pg-boss** (fronta nad PostgreSQL – žádná další infrastruktura),
plánované synchronizace (např. Wazuh každou hodinu), retry a zámky proti souběhu.
