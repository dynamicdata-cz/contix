# ADR-277: Agent pro Windows a kontroly hardeningu Windows

Stav: **přijato** (CONTIX 1.190.0; odkazy u kontrol upravuje [ADR-279](ADR-279-vlastni-katalog-hardeningu.md), agent 0.5.0 – zatím v ověření v laboratoři). Navazuje na [ADR-182](ADR-182-smer-agentu-a-sond.md)
fáze B, [ADR-180](ADR-180-hardening-a-kontejnery-z-agenta.md) a [ADR-177](ADR-177-agenti-a-koncentratory.md).

## Kontext

Servery a stanice s Windows dosud pokrýval jen Wazuh (SCA) a konektory. ADR-182 podmínil agenta pro Windows splněním
povinností výrobce podle CRA – ty splnil agent 0.4.0 (podepsaná vydání, SBOM, SECURITY.md s dobou podpory 5 let
od vydání verze, ověření podpisu v instalačních skriptech).

## Rozhodnutí

1. **Stejný program a protokol.** Agent na Windows posílá stejné moduly jako na Linuxu (účty, služby, porty,
   software jako balíčky, firewall, plánované úlohy, klíče OpenSSH, stav aktualizací, fakta pro hardening). Moduly
   kontejnerů a `sshd -T` jsou na Windows prázdné (ne chyba).
2. **Jen API systému a registr.** Žádný PowerShell ani jiné programy (`Exec` sběru je na Windows prázdný); jen
   standardní knihovna Go (`syscall`), žádná nová závislost (SBOM, CRA). Mapování dat je oddělené od volání API
   (`win.go` vs. `win_windows.go`), takže se testuje na libovolném systému.
3. **Fakta, ne verdikty** (ADR-180): agent posílá hodnoty registru, politiky hesel (NetUserModalsGet) a auditní
   politiky (AuditQuerySystemPolicy). Chybějící hodnota registru = `-` a CONTIX použije výchozí hodnotu Windows;
   nepřečtený údaj (např. bez oprávnění) agent nepošle a kontrola je „nelze ověřit“. Fakt `os.family = windows`
   vybírá kontroly pro Windows.
4. **Kontroly v CONTIXu** (`hardening.ts`, `os: "windows"`): 39 kontrol podle CIS Microsoft Windows Server Benchmark
   L1 a bezpečnostních doporučení Microsoftu v kategoriích účty, síť, služby, záznamy, aktualizace a zavaděč,
   s vazbou na požadavky 409/410, ISO 27001 a CIS Controls (stejné jako odpovídající linuxové kontroly). Linuxové
   kontroly se na Windows nevyhodnocují a naopak. Firewall `windows` je v inventáři serveru plnohodnotný nástroj.
5. **Služba Windows pod LocalSystem** (`contix-agent.exe agent service`), stav v `C:\ProgramData\contix-agent`
   s právy jen pro SYSTEM a Administrators (nastaví `install-agent.ps1`), log `agent.log` (rotace po 5 MB).
   Virtuální účet s menšími právy auditní politiku ani politiku hesel nepřečte; že agent jen čte, zajišťuje kód.
6. **Ověření instalace na Windows**: `install-agent.ps1` ověří SHA-256 programu proti `SHA256SUMS`. Podpis Ed25519
   Windows bez doplňků neověří – ověřuje se na jiném počítači (OpenSSL 3). Úplné řešení je podepsaný MSI
   (Authenticode) – vyžaduje certifikát pro podpis kódu (otevřená otázka z ADR-182).
7. Verze agenta a koncentrátoru se v CONTIXu ukládá bez „v“ (sestavení z tagu hlásí `v0.4.0`).

## Důsledky

- Stav BitLockeru a čekající aktualizace z Windows Update vyžadují WMI / COM – další verze agenta; do té doby
  „nelze ověřit“ (ne nula).
- Pokyny k opravě nálezů serveru (`fw_none`, `fw_default_accept`) jsou psané pro Linux; u Windows platí kontroly
  hardeningu s vlastními pokyny.
- Koncentrátor zůstává jen pro Linux.
- Řadič domény (ověřeno v laboratoři, CONTIX 1.190.1): politika hesel a uzamčení je politika domény; agent posílá
  `os.role = domain_controller` a z účtů jen vestavěné a správcovské (doménové účty patří konektoru AD); sokety UDP
  v dynamickém rozsahu (soketový fond serveru DNS) agent neposílá a CONTIX příliš dlouhé seznamy zkracuje.
