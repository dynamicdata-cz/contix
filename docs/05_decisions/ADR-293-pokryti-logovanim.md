# ADR-293: Pokrytí logováním u aktiv – souhrny z Wazuhu, žádné vlastní úložiště logů

Stav: **přijato** (v1.217.0, doplněno v1.218.0). Navazuje na [ADR-146](ADR-146-connections-multi-wazuh.md) (alerty z Wazuh Indexeru),
[ADR-282](ADR-282-podpora-vice-verzi-wazuhu.md) (Wazuh 5) a ADR-177 (agenti CONTIX).

## Kontext

Vyhlášky 409/2025 a 410/2025 i ISO/IEC 27001 (A.8.15) chtějí zaznamenávat bezpečnostní události. Auditor se ptá,
ze kterých systémů logy opravdu jsou. Zvažovali jsme konektor na datový pipeline Tenzir, nebo vlastní sběr
a úložiště logů. Obojí by z CONTIXu dělalo druhý SIEM. Zákazníci už Wazuh mají (sbírá, ukládá, koreluje)
a CONTIX potřebuje jen vědět, **jestli** logy přicházejí. Nemusí je mít sám.

## Rozhodnutí

1. **Žádné kopírování logů.** Při synchronizaci alertů se nejvýš jednou za hodinu (`maybeSyncLogSources`)
   pošle do Wazuh Indexeru **jeden agregační dotaz** za 7 dní: `terms` na `agent.id` a u agenta 000 na
   `location` (IP odesílatele syslogu). Pro každý zdroj se načte max(timestamp) a počet za 24 h. Výsledek je
   v tabulce `log_sources` (připojení, druh `agent`/`syslog`, klíč, aktivum, poslední událost, počty;
   migrace 0172). Zdroje, které 7 dní mlčí, zmizí. Agregace prochází adaptérem Wazuhu 5 (`alertsSearch`).
   Chyba se zapíše do stavu připojení (`logSourcesLastResult`) a alerty běží dál. Tlačítko Načíst
   souhrny z Wazuhu pustí to samé ručně.
2. **Očekávané logování** je čistá funkce v `shared/logCoverage.ts`:
   - servery, VM a databáze: centrální sběr a trvalý žurnál, u vysoké a kritické kritičnosti i auditd;
   - síťové a bezpečnostní prvky a úložiště: syslog;
   - stanice s vysokou a kritickou kritičností: agent Wazuhu (72 h);
   - ostatní typy se nehodnotí;
   - výchozí odstup je 24 h;
   - úprava u aktiva je v `attributes.logging` (`LoggingOverride`: `na`, `required`, `maxGapHours`).
3. **Skutečnost:**
   - Aktivní agent Wazuhu (stav z inventury) = centrální sběr, i když nemá alerty. Odpojený agent se hodnotí
     podle posledního spojení.
   - Syslog se hodnotí podle poslední uložené události z IP zařízení a k aktivu se přiřadí jen při jednoznačné
     IP (`assetForSyslogIp`).
   - Místní logování bere výsledky hardeningu agenta CONTIX: `log.journald`, `log.auditd`, u Windows `win.audit_*`.
     Bez agenta CONTIX je stav „neznámo“.
4. **Stavy:** pokryto / částečně / zastaralé / nepokryto / neznámo / nevztahuje se, každý s důvody. Zobrazení:
   Aktiva → Pokrytí logováním a dlaždice Logování v detailu aktiva. API: `GET /api/log-coverage`,
   `POST /api/log-coverage/refresh`, `PUT /api/log-coverage/assets/:id`.

## Důsledky

- Poslední událost je poslední **uložený alert**, ne každý řádek logu. Zařízení, jehož zprávy nevyvolají žádný
  alert, vypadá jako mlčící. Řešením je pravidlo ve Wazuhu nebo delší odstup u aktiva. CONTIX to v nápovědě
  i na stránce říká na rovinu.
- Bez Wazuh Indexeru a zapnutých alertů souhrny nejsou. Agent Wazuhu se pak hodnotí jen podle stavu z inventury.
- Ve v1.217 pokrytí nevstupovalo do semaforu ani do registru nálezů – doplněno ve v1.218 (níže), jen se souhrny.
- Tenzir případně jen jako konektor, když ho bude zákazník mít.

## Doplnění v1.218.0 – nálezy, semafor, důkaz

5. **Aktuálnost souhrnů:** společnost má aktuální souhrny, má-li aspoň jeden zdroj v `log_sources` načtený za
   posledních 48 h (`logFreshCompanies`). Jen u nich vznikají nálezy, mění se semafor a monitor vrací výsledek.
   Bez dat se nálezy neotevírají ani neuzavírají (rozsah `applyMonitoringFindings` = jen tyto společnosti),
   zákazník bez Wazuhu tedy nic nevidí.
6. **Nálezy monitoringu** (`syncLogFindings`, po načtení souhrnů a v pravidelném `syncMonitoringFindings`):
   - `log_not_covered`: centrální sběr se očekává, ale chybí;
   - `log_source_silent`: syslog mlčí déle než odstup;
   - závažnost je vysoká u vysoké a kritické kritičnosti, jinak střední;
   - klíč je `log:<aktivum>`;
   - odpojený agent Wazuhu se neduplikuje, řeší ho `wazuh_agent_stale`;
   - místní logování (žurnál, auditd) se neduplikuje, je v hardeningu.
7. **Semafor:** otevřený nález `log_*` = oranžový důvod v `computeHealth` (`logging`). Přijatý nález se
   nepočítá. Změna nálezů přepočítá semafor.
8. **Monitor `log_coverage`** (průběžný důkaz k opatření):
   - podíl hodnocených aktiv (bez „nevztahuje se“) ve stavu pokryto proti `minPct` (výchozí 100 %);
   - výjimky jsou aktiva s českým důvodem (`logReasonTextCs`);
   - bez aktuálních souhrnů skončí běh chybou.
