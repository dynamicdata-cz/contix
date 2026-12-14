# ADR-278: Útoky a kontext u hardeningu serveru

Stav: **přijato** (v1.191.0; „skóre podle CIS“ se od v1.192.0 jmenuje základní skóre – [ADR-279](ADR-279-vlastni-katalog-hardeningu.md)). Navazuje na [ADR-180](ADR-180-hardening-a-kontejnery-z-agenta.md),
[ADR-277](ADR-277-agent-pro-windows.md), [ADR-236](ADR-236-attack-protiopatreni.md) a katalog CISA KEV ([ADR-049](ADR-049-vuln-prioritization.md)).

## Kontext

Skóre hardeningu podle CIS je stejné pro server v DMZ i pro testovací server ve vnitřní síti a neříká, jakým
útokům nesplnění otevírá cestu. Správce potřebuje vědět, co opravit první a proč.

## Rozhodnutí

1. **Útok u kontroly** (`hardeningAttack.ts`): ke kontrole techniky MITRE ATT&CK, krátký popis zneužití a případně
   CVE, proti kterým kontrola chrání (EternalBlue, BlueKeep, PrintNightmare). Mapování je návrh CONTIXu; názvy
   technik podle ATT&CK Enterprise. Stav CVE (zneužíváno ve světě, ransomware) bere CONTIX z katalogu KEV v databázi
   (detail serveru `attackIntel`) – žádné statické tvrzení o zneužívání.
2. **Skóre podle CIS se nemění** – slouží k porovnání serverů a v monitorech (ADR-182).
3. **Skóre v kontextu a pořadí oprav** (`hardeningInContext`): váha nesplněné kontroly = závažnost × kontextový
   faktor (nejvýš 4): ×2 kontroly vzdáleného přístupu a expozice v zóně DMZ / internet nebo u aktiva dostupného
   z internetu; ×2 kontroly krádeže a zneužití přihlašovacích údajů na řadiči domény (×1,5 v zóně správy); ×1,5 síť,
   služby a aktualizace v zóně OT; ×1,25 / ×1,5 vysoká / kritická kritičnost aktiva; ×1,5 / ×2 CVE v KEV / použité
   ransomwarem. U kontroly se ukazují důvody. Zóna a kritičnost jsou z aktiva, role z faktu agenta `os.role`.
4. Výpočet je čistá funkce ve sdíleném balíčku (stejná v API, webu i testech); faktory se mění vydáním CONTIXu.

## Důsledky

- Kontextové skóre je nižší než CIS u exponovaných a kritických serverů – záměrně; porovnávat servery dál podle CIS.
- AI komentář k pořadí oprav (role serveru, dopady oprav) navazuje ve verzi 1.192.0.
