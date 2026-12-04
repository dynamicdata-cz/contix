# ADR-245: Konektor Action1 (zařízení a zranitelnosti)

Stav: **přijato** (v1.155.0). Navazuje na ADR-146 (připojení), ADR-150 (NetBox) a synchronizaci zranitelností z Wazuhu.

## Kontext

Action1 je cloudová správa záplat s agentem na Windows a macOS. Zákazníci DynamicData ji používají vedle Wazuhu
nebo místo něj. REST API je v ceně (OAuth 2.0 client credentials). CONTIX potřebuje z Action1 inventář zařízení
a zranitelnosti (CVE), aby šly do registru aktiv, semaforu a přehledu zranitelností stejně jako z Wazuhu.

## Rozhodnutí

1. **Připojení** `connections.kind = 'action1'`: adresa API podle regionu (`ACTION1_REGIONS`, případně jiná adresa),
   Client ID v konfiguraci, Client Secret šifrovaně (nikdy se nevrací). Rozsah: společnost, nebo mapování
   **organizace Action1** (název nebo ID) → společnost přes `groupMap` (stejně jako skupiny Wazuhu a tenanti NetBoxu).
2. **Jen čtení.** Doporučená role Viewer; CONTIX volá jen `GET` a `POST /oauth2/token`. Action1 zapisuje každé volání
   do svého audit logu – uvedeno ve formuláři a v nápovědě.
3. **Zdroj pravdy o API** je oficiální modul **PSAction1** (github.com/Action1Corp/PSAction1): adresy regionů, cesty
   (`/organizations`, `/endpoints/managed/{org}`, `/vulnerabilities/{org}`, `/vulnerabilities/{org}/{cve}/endpoints`),
   pole (`id`, `name`, `OS`, `MAC`, `status`, `last_seen` ve tvaru `yyyy-MM-dd_HH-mm-ss` UTC, `reboot_required`;
   `cve_id`, `cvss_score`, `base_severity`; `endpoint_id`, `software[].product_name`, `versions[].version`) a
   stránkování (`items` + `next_page`, jinak `from`/`limit` s `total_items`). Veřejná OpenAPI dokumentace
   (app.action1.com/apidocs) nebyla z prostředí vývoje dostupná.
4. **Zařízení → aktiva** přes běžný běh Discovery (`discovery_connector = 'action1'`, `source_type = 'action1'`,
   `sourceRef = <orgId>:<endpointId>`); typ aktiva podle OS. IP adresu ani počty chybějících záplat nenačítáme – jejich
   pole v odpovědi jsme neověřili.
5. **Zranitelnosti** jdou stejnou cestou jako z Wazuhu (`syncVulnerabilities` s parametrem zdroje): párování přes
   `asset_sources` připojení, upsert podle aktiva + CVE + balíčku + verze, CVE, které se na aktivech připojení už
   neobjevilo, se uzavře (ochrana: když nepřijde žádné CVE, nic se neuzavírá). Strop 5 000 CVE na organizaci
   (každé CVE = jedno volání pro dotčená zařízení). Semafor bere aktiva z Action1 jako aktiva s daty o zranitelnostech.
6. Plánovač spouští synchronizaci podle `autoSyncHours` (0 = jen ručně), ručně tlačítkem v Discovery & import.

## Mimo rozsah

- Chybějící aktualizace (`/updates/{org}`, `missing-updates` u zařízení) a automatizace (`automations/*`) – doplnit,
  až bude ověřený tvar odpovědí (např. z reálného účtu).
- Audit log Action1 (`audit/events`) do SOC.
- Zápisové akce (nasazení záplat, nápravy) – CONTIX zůstává u čtení.

## Ověření

API test proti simulovanému Action1 (Bun.serve): test připojení (2 organizace přes `next_page`, 3 zařízení,
stránkování `from`/`limit`), odmítnuté credentials, secret se nevrací, synchronizace (3 aktiva, organizace →
společnost, typ podle OS, MAC), CVE na správných aktivech se závažností a softwarem, druhá synchronizace uzavře
opravené CVE a aktiva nezdvojí, smazání připojení aktiva ponechá. Unit test data `last_seen` a typu podle OS.
E2E: uložení připojení ve formuláři, karta v Discovery.
