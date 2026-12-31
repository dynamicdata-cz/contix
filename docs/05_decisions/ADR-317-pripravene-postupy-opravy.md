# ADR-317: Připravené postupy opravy hardeningu

Stav: **přijato** (v1.245.0). Bod H2 návrhu „AI v hardeningu“; navazuje na balíčky oprav (ADR-310) a změnu
v ISMS z balíčku (ADR-312).

## Kontext

Balíček oprav říká, co opravit a na kterých serverech, ale správce si postup skládá sám. Návrh H2: ke kontrolám
katalogu pevná šablona opravy (Linux: konfigurace a úloha Ansible; Windows: registr, GPO a skript PowerShell).
Šablony nemají být generované AI.

## Rozhodnutí

1. **Pevné šablony v kódu** (`packages/shared/src/hardeningFixes.ts`), první sada 20 častých kontrol:
   Linux 12 (SSH: přihlášení roota, heslem, MaxAuthTries, nečinnost, přesměrování; sysctl: redirects, source
   route, syncookies, rp_filter, ptrace; auditd; automatické aktualizace), Windows 8 (SMBv1, podepisování SMB,
   LLMNR, WDigest, LM hash, NLA pro RDP, protokolování bloků PowerShellu, uzamčení účtů). Hodnoty odpovídají tomu,
   co ověřuje kontrola katalogu. Unit test hlídá, že šablona patří ke kontrole a správné rodině OS.
2. **Linux**: sshd přes drop-in `/etc/ssh/sshd_config.d/00-contix-hardening.conf` (sshd bere první výskyt volby;
   postup i úloha Ansible ověří, že `sshd_config` drop-in načítá, a před reloadem `sshd -t`), sysctl přes
   `/etc/sysctl.d/60-contix-hardening.conf` a `sysctl --system`. Úloha Ansible jen s `ansible.builtin` moduly,
   s inventářem serverů balíčku v komentáři a doporučením `--check --diff` a `--limit`.
3. **Windows**: skript PowerShell nejdřív uloží původní hodnoty do `%TEMP%`, nastaví DWORD v registru (klíč
   ovladače `mrxsmb10` jen pokud existuje, aby nevznikl prázdný klíč služby) a vypíše ověření; u kontrol se zásadou
   je v postupu i cesta v GPO. Uzamčení účtů přes `net accounts` s upozorněním na doménovou zásadu.
4. **Jen příprava**: CONTIX postup zobrazí a nabídne ke stažení (.md, .yml, .ps1) v prohlížeči; nic se na
   serverech nespouští a agent zůstává jen pro čtení. Každá šablona má „na co dát pozor“, ověření a návrat.
5. Změna v ISMS založená z balíčku převezme z šablony riziko změny a postup návratu.
6. Ve stávajících textech nápravy se soubory jmenují `60-contix-hardening.conf` / `contix-hardening.conf`.

## Důsledky

- Další kontroly se přidávají do `HARDENING_FIXES`; kontrola bez šablony tlačítko nemá.
- Šablony jsou obecné – konkrétní prostředí (jump server, starý NAS, aplikace s SMB1) řeší výjimka z balíčku.
