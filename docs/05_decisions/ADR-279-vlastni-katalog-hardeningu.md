# ADR-279: Vlastní katalog kontrol hardeningu bez odkazů na CIS Benchmark

Stav: **přijato** (v1.192.0). Mění odkazy u kontrol z [ADR-180](ADR-180-hardening-a-kontejnery-z-agenta.md)
a [ADR-277](ADR-277-agent-pro-windows.md); rámec CIS Controls v8.1 ([ADR-077](ADR-077-cis-controls.md)) beze změny.

## Kontext

Kontroly hardeningu uváděly čísla kapitol CIS Benchmark (např. „CIS 5.2.7“, „CIS Docker 5.32“) a nápověda je popisovala
jako „podle CIS Benchmark“. CIS Benchmarks jsou licencované CC BY-NC-SA 4.0 a začlenění do komerčního produktu podmiňuje
CIS členstvím pro výrobce produktů a certifikací. CONTIX je pod AGPL-3.0, která komerční použití dovoluje, a DynamicData
ho nasazuje zákazníkům – nekomerční licence se s tím nesnese. Texty kontrol byly už dřív vlastní (krátké popisky CONTIX),
problémem byla tvrzení o shodě a čísla kapitol.

## Rozhodnutí

1. Katalog `HARDENING_CHECKS` je **vlastní katalog CONTIX**. Pole `ref` obsahuje **oblast nastavení** (OpenSSH – sshd_config,
   Linux – sysctl, PAM, Docker, Windows – zásady účtů, rozšířené zásady auditu…) a případně vazbu na vyhlášku 409 nebo
   doporučení NÚKIB. Čísla kapitol cizích benchmarků se neuvádějí. V UI je popisek „Oblast a předpis“.
2. Texty v UI, nápovědě a novinkách netvrdí shodu s CIS Benchmark. Historické záznamy v CHANGELOGu se nemění.
3. Beze změny zůstává: ID kontrol, výpočet skóre, vazby `HARDENING_REQS` (včetně `cis8:*` – jen čísla a vlastní popisky,
   ADR-077) a výsledky Wazuh SCA (politiky dodává Wazuh, CONTIX je jen zobrazuje).
4. Další krok (v1.193.0, [ADR-280](ADR-280-metodiky-hardeningu.md)): ke kontrolám doplnit ID z volně použitelných metodik – DISA STIG (dílo vlády USA,
   public domain), ANSSI BP-028 (Licence Ouverte, s uvedením zdroje) a Microsoft Security Baseline – podle originálních
   dokumentů, ne odhadem.

## Důsledky

- Nová kontrola: `ref` = oblast nastavení (+ předpis), nikdy „CIS x.y“.
- Právní posouzení licencí CIS není součástí rozhodnutí; před širším komerčním nasazením ho ověřit (advokát nebo CIS).
