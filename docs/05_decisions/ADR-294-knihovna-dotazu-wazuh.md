# ADR-294: Knihovna pevných dotazů do Wazuhu jen pro čtení

Stav: **přijato** (v1.219.0). Navazuje na [ADR-293](ADR-293-pokryti-logovanim.md) (pokrytí logováním)
a [ADR-059](ADR-059-threat-hunting.md) (plánované hledání v SOC).

## Kontext

Pokrytí logováním ukazuje, **že** se logy sbírají. Auditor ale chce vidět i **co** se zaznamenává podle § 22 odst. 3
vyhlášky 409/2025: přihlášení, privilegované činnosti, změny účtů, odepřený přístup, spuštění a ukončení,
kritická hlášení. Plánované hledání v SOC (ADR-059) přijímá libovolný dotaz Lucene a vytváří alerty. Pro audit
je to zbytečně silné a vyžaduje modul SOC. Vlastní dotazy uživatelů by navíc otevřely cestu k datům jiných
společností ve společném Wazuhu.

## Rozhodnutí

1. **Katalog `LOG_QUERIES`** (`shared/logQueries.ts`): pevné dotazy (skupiny pravidel `rule.groups`, případně ID
   pravidel a minimální úroveň), každý s účelem a požadavky katalogu rámců:
   - § 22/3 písm. a)–f);
   - § 22/5 písm. a);
   - 410 § 9;
   - ISO 27001 A.8.2, A.8.15, A.8.16, A.8.32, A.5.15, A.5.18.

   Skupiny jsou ověřené proti výchozím pravidlům Wazuhu 4.14.1 (`ruleset/rules`).
   Uživatel volí jen dotaz, období (1–90 dní) a případně aktivum. Žádný vlastní Lucene ani DSL.
2. **Tělo dotazu** staví jen čistá funkce `logQueryBody`:
   - `size` 20 posledních záznamů;
   - `_source` jen pevná pole (čas, agent, pravidlo, úroveň, popis, zdrojová IP, uživatel, location);
   - agregace podle agenta, pravidla a dne.

   Dotaz jde přes `alertsSearch`, takže ho adaptér převede pro Wazuh 5.
3. **Rozsah společnosti** (`runLogQuery`):
   - připojení jiné společnosti se nedotazuje;
   - připojení celé skupiny jen s výčtem agentů aktiv aktivní společnosti a u agenta 000 (syslog) jen s IP
     odesílatelů jejích aktiv;
   - jen připojení přiřazené této společnosti a dotaz bez aktiva se neomezuje.
4. **API:** `GET /api/log-coverage/queries`, `POST /api/log-coverage/queries/:id/run` (oprávnění `assets:read`).
   Každý běh se zapíše do auditního logu (dotaz, období, aktivum, počet). Výsledky se neukládají.
5. **UI:** karta „Dotazy do Wazuhu (jen čtení)“ na stránce Aktiva → Pokrytí logováním. Ukazuje souhrny podle
   zdroje, pravidla a dne, ukázku 20 záznamů a požadavky, které dotaz dokládá.

## Důsledky

- Počítají se alerty uložené ve Wazuhu podle jeho pravidel, ne každý řádek logu. Bez zapnutého auditu (auditd,
  zásady auditu Windows) nebo s pravidly pod úrovní ukládání budou výsledky prázdné. To je samo o sobě zjištění.
- Ve Wazuhu 5 se skupiny pravidel převádějí na `wazuh.rule.tags`. Proti skutečnému Wazuhu 5 to zatím ověřené
  není. Pole agregací (`agent.name`, `rule.description`, `location`) musí být v indexu typu keyword, což výchozí
  šablona Wazuhu 4.x splňuje.
- Ukázkové záznamy obsahují uživatelská jména a IP adresy (osobní údaje). Proto jen 20 záznamů, žádné ukládání
  a záznam v auditním logu.
- Uložení výsledku jako důkazu k opatření a export zatím nejsou. Případně jako další krok.
