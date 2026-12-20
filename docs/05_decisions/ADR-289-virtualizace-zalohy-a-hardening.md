# ADR-289: Virtualizace – pokrytí VM zálohami a hardening KVM

Stav: **přijato** (v1.213.0, agent 0.9.0). Navazuje na [ADR-286](ADR-286-virtualizace-a-kapacita.md),
[ADR-288](ADR-288-virtualizace-faze-2.md) a katalog hardeningu [ADR-279](ADR-279-vlastni-katalog-hardeningu.md).

## Kontext

Kapacita a plýtvání místem (1.210–1.211) neodpovídají na dvě otázky, které u KVM hostitelů řeší audit i provoz:
jsou VM zálohované, a je hypervizor sám nastavený bezpečně? Zálohy VM u nás i u zákazníků dělá nejčastěji
virtnbdbackup (přírůstkové zálohy přes checkpointy libvirtu), ale část VM se zálohuje jinak (uvnitř VM, Synology,
Veeam). Nastavení libvirtu (sVirt, uživatel QEMU, konzole, vzdálený přístup, sokety, práva obrazů) CONTIX neznal.

## Rozhodnutí

1. **Agent 0.9** (jen čtení):
   - u každého VM `virsh -r checkpoint-list` – název a čas vytvoření, nejvýš 30 nejnovějších, v modulu `kvm`
     (mění se jednou za zálohu, do inventury to nevadí),
   - u obrazů disků v poolech práva souboru (`mode`),
   - na hostiteli s `/etc/libvirt` fakta do modulu `hardening`: vybrané hodnoty z `qemu.conf` (security_driver, user,
     group, vnc_listen, spice_listen, vnc_tls, dynamic_ownership) a z `libvirtd.conf` / `virtproxyd.conf` (listen_tcp,
     listen_tls, auth_tcp, auth_tls, unix_sock_group, unix_sock_ro_perms, unix_sock_rw_perms, auth_unix_rw; `-` = nenastaveno,
     platí výchozí hodnota libvirtu), zapnutá aktivace soketů TCP/TLS v systemd, práva `/var/lib/libvirt/images`,
     počet obrazů čitelných pro všechny (bez ISO) a členové skupiny `libvirt`. Žádná hesla ani klíče.
2. **Pokrytí zálohami:** VM je zálohovaný, když jeho nejnovější checkpoint není starší než 2 dny, **nebo** když jeho
   spárované aktivum má vazbu `backup` („zálohováno na“) – tím se zapíše záloha jiným nástrojem bez nové evidence.
   Starší checkpoint = zastaralá záloha, žádný checkpoint ani vazba = bez zálohy. Nálezy jen u běžících VM.
   Checkpoint je stopa virtnbdbackup; režim kopie (`-l copy`) checkpoint nevytváří a musí se zapsat vazbou.
3. **Zálohy se hodnotí jen u agenta ≥ 0.9** (verze agenta v CONTIXu). Starší agent checkpointy neposílá a prázdný
   seznam by znamenal falešné „bez zálohy“ u všech VM; `backup` u VM je pak `null`.
4. **Hardening KVM v katalogu hardeningu** (nová kategorie `virtualization`, kontroly `kvm.*`), ne v nálezech
   virtualizace: nastavení hypervizoru je vlastnost serveru jako SSH nebo Docker, má mít stejné zobrazení, skóre,
   profily a důkazy k požadavkům. Kontroly: `kvm.security_driver`, `kvm.qemu_user`, `kvm.console_listen`,
   `kvm.remote_access`, `kvm.socket_rw`, `kvm.images_perm`, `kvm.group`. Bez libvirtu nelze ověřit (na).
   Vazba na ANSSI/STIG zatím není (metodiky KVM neřeší; stejně jako u kontejnerů).
5. **Nálezy virtualizace** (semafor hostitele) navíc: obrazy disků čitelné pro všechny (podle práv z agenta, bez ISO)
   a VM s `seclabel type='none'`. Konzole VM na síti hlásí nález `kvm_console_exposed` už od 1.210 (podle XML VM);
   kontrola `kvm.console_listen` hodnotí výchozí nastavení v `qemu.conf`.

## Důsledky

- Bez agenta 0.9 se ve sloupci Záloha ukazuje „–“ a kontroly KVM jsou „nelze ověřit“.
- Vazba „zálohováno na“ je prohlášení správce – CONTIX neověřuje, že záloha opravdu proběhla. Ověřování záloh
  mimo virtnbdbackup (Synology, Veeam) je možné rozšíření přes jejich API.
- Skupina `libvirt` s jakýmkoli členem je nesplněná kontrola (stejně jako skupina `docker`); správce má členy
  evidovat jako privilegované účty.
- Další kroky: konektor Proxmox, nastavitelné prahy virtualizace.
