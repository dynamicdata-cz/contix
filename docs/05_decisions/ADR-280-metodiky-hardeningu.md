# ADR-280: Metodiky ANSSI BP-028 a DISA STIG u kontrol hardeningu

Stav: **přijato** (v1.193.0). Navazuje na [ADR-279](ADR-279-vlastni-katalog-hardeningu.md) a [ADR-180](ADR-180-hardening-a-kontejnery-z-agenta.md).

## Kontext

Po odstranění odkazů na CIS Benchmark (ADR-279) chtějí správci a auditoři vidět, ke kterému požadavku uznávané
metodiky kontrola patří, a hodnotit server podle jedné metodiky. Volit je třeba metodiky, které lze použít
v komerčním produktu pod AGPL-3.0.

## Rozhodnutí

1. **Metodiky**:
   - ANSSI-BP-028 v2.0 (ANSSI, Licence Ouverte v2.0 – volné použití s uvedením zdroje): R-číslo a úroveň.
   - DISA STIG (dílo vlády USA, volné dílo): Canonical Ubuntu 22.04 LTS V2R8, RHEL 9 V2R10, Windows Server 2022 V2R11.
   - Microsoft Security Baseline zatím ne – soubory baseline nebyly k dispozici k ověření.
2. **Zdroj vazeb** (`shared/hardeningSources.ts`, `HARDENING_SOURCES`):
   - Linux: kontrola CONTIX → pravidla ComplianceAsCode (BSD-3-Clause) → ID z jejich control souborů
     `controls/anssi.yml`, `controls/stig_ubuntu2204.yml`, `products/rhel9/controls/stig_rhel9.yml` (stav 2026-12-14).
     Přiřazení kontroly k pravidlům je ruční (stejné nastavení), ID metodik se generují z dat, ne ručně.
   - Windows: ID `WN22-…` ze SCAP benchmarku DISA (NIWC Atlantic, U_MS_Windows_Server_2022_V2R11, 2026-11-17).
   - Vazba = související požadavek; prahové hodnoty CONTIX se mohou lišit. Kontejnery zatím bez vazby.
3. **Zobrazení**: u kontroly řádek „Metodiky“ (ANSSI s úrovní a názvem doporučení v nápovědě myši, STIG pro verzi OS
   podle `host.os`: Ubuntu/Debian → Ubuntu 22.04, RHEL a odvozené → RHEL 9, jinak obě; Windows → Windows Server 2022).
4. **Profil metodiky** (`HARDENING_PROFILES`, parametr `profile` v adrese): all, ANSSI minimal / intermediary /
   enhanced (kumulativně), STIG. Výsledky, skóre (`summarizeHardening`) i kontextové skóre a pořadí oprav jen
   z kontrol profilu (`hardeningForProfile`). U Windows jen „všechny“ a STIG. Monitory a nálezy dál počítají se všemi
   kontrolami.

## Důsledky

- Nová kontrola: doplnit vazbu jen z originálních dat (ComplianceAsCode, SCAP DISA); bez vazby je v pořádku.
- Při nové verzi STIG / ANSSI obnovit vazby a verze v `HARDENING_SOURCE_INFO`.
- Uvedení zdroje ANSSI je v nápovědě (název dokumentu, verze, licence).

## Doplnění v1.208: Ubuntu 24.04

- Vazby na **Canonical Ubuntu 24.04 LTS STIG V1R6** (`ubuntu2404`) jsou odvozené bez ručního přiřazování: ID UBTU-22 kontroly
  → pravidla ComplianceAsCode v `controls/stig_ubuntu2204.yml` → ID UBTU-24, jejichž pravidla se s nimi překrývají
  v `controls/stig_ubuntu2404.yml` (stav 2026-12-18). Kontrola bez vazby na 22.04 nemá ani vazbu na 24.04.
- Výběr verze: Ubuntu 24 a novější → 24.04; ostatní Ubuntu a Debian → 22.04.
- RHEL 8/10 a Windows Server 2019/2025 zatím nejsou: pro RHEL je potřeba vazba z pravidel produktů ComplianceAsCode,
  pro Windows benchmark SCAP od DISA dané verze.

