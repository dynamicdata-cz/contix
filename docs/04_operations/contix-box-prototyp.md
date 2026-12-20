# CONTIX Box – prototyp P0 na Raspberry Pi 3 Model B+

Postup pro fázi P0 z [ADR-287](../05_decisions/ADR-287-contix-box.md): Ubuntu Server 24.04 LTS arm64,
koncentrátor `contix-agent` 0.7.0, agent na samotném Boxu, základní hardening a měření. Instalace koncentrátoru
a agentů jinak odpovídá [agenti-instalace.md](agenti-instalace.md), tady jsou jen rozdíly a kroky navíc.

Příklady používají `contix-box-01`, `contix.example.cz` a adresy z 192.0.2.0/24 – nahraďte je skutečnými.

---

## 1. Co je potřeba

- Raspberry Pi 3 Model B+, zdroj 5 V / 2,5 A (slabý zdroj = podpětí a náhodné chyby), Ethernet.
- microSD 128 GB, nejlépe třídy A1/A2 (lepší náhodný zápis).
- Mac nebo PC se čtečkou karet; veřejný SSH klíč (`~/.ssh/id_ed25519.pub`).
- Pevná IP Boxu (nebo rezervace v DHCP) – certifikát koncentrátoru obsahuje IP z doby registrace.
- V CONTIXu založený koncentrátor a registrační kód `ctxr_…` (agenti-instalace.md, kapitola 4.1). Kód platí 24 h,
  takže ho vygenerujte až před krokem 6.

---

## 2. Obraz Ubuntu a ověření

Obraz: `ubuntu-24.04.x-preinstalled-server-arm64+raspi.img.xz` (Pi 3, 4, 5, Zero 2 W) z
`https://cdimage.ubuntu.com/releases/24.04/release/`.

```sh
mkdir -p ~/contix-box && cd ~/contix-box
R=https://cdimage.ubuntu.com/releases/24.04/release
IMG=ubuntu-24.04.4-preinstalled-server-arm64+raspi.img.xz      # aktuální bod vydání podle výpisu
curl -fLO "$R/$IMG" && curl -fLO "$R/SHA256SUMS"
shasum -a 256 -c SHA256SUMS --ignore-missing                   # musí vypsat: … OK
```

Zápis na kartu – buď **Raspberry Pi Imager** (Other general-purpose OS → Ubuntu → Ubuntu Server 24.04 LTS 64-bit,
vlastní nastavení vynechat, uděláme ho v kroku 3), nebo ručně na macOS:

```sh
diskutil list                                   # najděte kartu, např. /dev/disk4 – POZOR na správný disk
diskutil unmountDisk /dev/disk4
xzcat "$IMG" | sudo dd of=/dev/rdisk4 bs=4m status=progress
sync
```

Po zápisu se připojí oddíl **system-boot** (FAT). Pokud ne: vytáhnout a znovu zasunout kartu.

---

## 3. Nastavení prvního spuštění (oddíl system-boot)

### 3.1 `user-data` (cloud-init) – přepište celý soubor

```yaml
#cloud-config
hostname: contix-box-01
timezone: Europe/Prague
locale: C.UTF-8
ssh_pwauth: false
disable_root: true
users:                                  # bez "- default" → výchozí uživatel ubuntu nevznikne
  - name: spravce
    gecos: Spravce CONTIX Boxu
    groups: [adm, sudo]
    shell: /bin/bash
    lock_passwd: true
    sudo: "ALL=(ALL) NOPASSWD:ALL"      # jen do kroku 5.6, pak se nahradí heslem
    ssh_authorized_keys:
      - ssh-ed25519 AAAA… vas-klic
package_update: true
package_upgrade: true
packages: [chrony, ufw, curl]
```

### 3.2 `network-config` – pevná IP (s rezervací v DHCP nechte výchozí soubor)

```yaml
network:
  version: 2
  ethernets:
    eth0:
      dhcp4: false
      addresses: [192.0.2.10/24]
      routes:
        - to: default
          via: 192.0.2.1
      nameservers:
        addresses: [192.0.2.1]
```

### 3.3 `config.txt` – vypnout rádio

Na konec souboru:

```ini
# CONTIX Box: bez Wi-Fi a Bluetooth (ADR-287 bod 5)
dtoverlay=disable-wifi
dtoverlay=disable-bt
```

Kartu bezpečně odpojte (`diskutil eject /dev/disk4`), vložte do Pi, připojte Ethernet a pak napájení.

---

## 4. První přihlášení

Pi 3B+ potřebuje na první start s aktualizací balíčků **10–20 minut**.

```sh
ssh spravce@192.0.2.10
cloud-init status --wait              # status: done
uname -m                              # aarch64
free -h; df -h /; swapon --show       # swap má být prázdný
id ubuntu                             # uživatel neexistuje
```

---

## 5. Základní nastavení a hardening

### 5.1 Čas (Pi nemá RTC)

Balík `chrony` z kroku 3 nahradil `systemd-timesyncd`. NTP zákazníka (pokud ho má) dejte na první místo:

```sh
echo 'server 192.0.2.1 iburst prefer' | sudo tee /etc/chrony/sources.d/zakaznik.sources
sudo chronyc reload sources
chronyc tracking                      # Leap status: Normal
sudo systemctl enable systemd-time-wait-sync.service
```

### 5.2 Šetrnost k microSD

```sh
sudo mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nStorage=volatile\nRuntimeMaxUse=48M\n' | sudo tee /etc/systemd/journald.conf.d/contix-box.conf
sudo systemctl restart systemd-journald
```

V `/etc/fstab` doplňte u kořenového oddílu `noatime` (řádek s `LABEL=writable`):

```
LABEL=writable  /  ext4  noatime,discard,errors=remount-ro  0 1
```

Pozor: s `Storage=volatile` se log po restartu ztratí. Pro test výpadku napájení (kapitola 9) dočasně
nastavte `Storage=persistent`.

### 5.3 SSH

```sh
sudo tee /etc/ssh/sshd_config.d/10-contix-box.conf >/dev/null <<'CONF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
AllowUsers spravce
X11Forwarding no
CONF
sudo sshd -t && sudo systemctl restart ssh
```

Soubor `10-…` se načte dřív než `50-cloud-init.conf` a platí první hodnota.

### 5.4 Firewall

```sh
sudo ufw default deny incoming
sudo ufw default allow outgoing                  # P0; zúžení odchozích pravidel v P4
sudo ufw allow from 192.0.2.0/24 to any port 22 proto tcp     # jen síť správy
sudo ufw allow from 192.0.2.0/24 to any port 8443 proto tcp   # agenti zóny
sudo ufw enable
sudo ufw status verbose
```

### 5.5 Automatické bezpečnostní aktualizace

```sh
sudo tee /etc/apt/apt.conf.d/52contix-box >/dev/null <<'CONF'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "03:30";
CONF
sudo unattended-upgrade --dry-run --debug 2>&1 | tail -5
```

### 5.6 Heslo pro sudo místo NOPASSWD

```sh
sudo passwd spravce                              # heslo jen pro sudo, SSH dál jen klíčem
sudo rm /etc/sudoers.d/90-cloud-init-users
sudo -k && sudo true                             # zeptá se na heslo
```

### 5.7 Nepotřebné služby (volitelně, změřte RAM před a po)

```sh
free -m
systemctl list-units --type=service --state=running --no-pager
sudo apt purge -y snapd && sudo apt autoremove -y   # snap Box nepotřebuje
free -m
```

### 5.8 CONTIX jménem a interní CA

Pokud CONTIX nemá záznam v DNS, doplňte `/etc/hosts` (`192.0.2.20 contix.example.cz`). Interní CA:

```sh
sudo cp ca-zakaznika.crt /usr/local/share/ca-certificates/ && sudo update-ca-certificates
curl -fsS https://contix.example.cz/ -o /dev/null && echo "TLS do CONTIXu OK"
```

---

## 6. Koncentrátor 0.7.0

### 6.1 Stažení a ověření vydání (arm64)

```sh
mkdir -p ~/contix-agent-0.7.0 && cd ~/contix-agent-0.7.0
B=https://github.com/dynamicdata-cz/contix-agent/releases/download/v0.7.0
for f in contix-agent-linux-arm64 SHA256SUMS SHA256SUMS.sig; do curl -fLO "$B/$f"; done
chmod +x contix-agent-linux-arm64
curl -fL https://github.com/dynamicdata-cz/contix-agent/archive/refs/tags/v0.7.0.tar.gz \
  | tar xz --strip-components=1 contix-agent-0.7.0/packaging
./contix-agent-linux-arm64 version              # 0.7.0
```

Podpis a SHA-256 ověří instalační skript; ruční ověření je v agenti-instalace.md, kapitola 3 (Ověření).

### 6.2 Instalace a registrace

```sh
sudo sh packaging/install-concentrator.sh \
  --url https://contix.example.cz \
  --ca-fingerprint <otisk SHA-256 z CONTIXu> \
  --server-name contix-box-01.example.cz \
  --binary ./contix-agent-linux-arm64
```

`--server-name` jen pokud má Box jméno v DNS zákazníka; jméno hostitele a IP rozhraní jsou v certifikátu vždy.
Skript (vydání 0.10+) se zeptá na registrační kód – do příkazu ani do zpráv ho nepište. `--ca-fingerprint` u CONTIXu
s interní CA: certifikát si skript stáhne, ověří a nainstaluje sám (krok 5.8 pak odpadá). Jméno CONTIXu musí být
přeložitelné (DNS, jinak `/etc/hosts`).

### 6.3 Start až po synchronizaci času

```sh
sudo mkdir -p /etc/systemd/system/contix-concentrator.service.d
sudo tee /etc/systemd/system/contix-concentrator.service.d/10-time-sync.conf >/dev/null <<'CONF'
# CONTIX Box (ADR-287 bod 5): bez RTC – TLS a podpisy až se správným časem
[Unit]
Wants=time-sync.target
After=time-sync.target
CONF
sudo systemctl daemon-reload && sudo systemctl restart contix-concentrator
```

Doplněk přežije aktualizaci (instalační skript přepisuje jen hlavní jednotku).

### 6.4 Kontrola

```sh
systemctl status contix-concentrator
sudo -u contix-agent contix-agent concentrator status --state-dir /var/lib/contix-agent/concentrator
```

V CONTIXu: koncentrátor online; v jeho nastavení zvolte **bezpečnostní zónu** (ADR-284).

---

## 7. Agent na samotném Boxu

```sh
sudo -u contix-agent contix-agent concentrator token --state-dir /var/lib/contix-agent/concentrator --uses 1
cd ~/contix-agent-0.7.0
sudo sh packaging/install-agent.sh \
  --concentrator https://contix-box-01:8443 \
  --token ctxe_… \
  --ca-fingerprint <otisk-CA> \
  --binary ./contix-agent-linux-arm64
```

Adresa je **jméno hostitele** (v certifikátu je, loopback ne; `/etc/hosts` ho směruje na 127.0.1.1).
Agenta schvalte v CONTIXu (karanténa, agenti-instalace.md 5.4). Box se pak objeví jako aktivum s hardeningem.

---

## 8. Agenti z laboratoře

Token s více použitími (`--uses 5`) a instalace podle agenti-instalace.md 5.2 s adresou
`https://192.0.2.10:8443` (nebo jménem Boxu). Pro měření zátěže připojte co nejvíc agentů z labu.

---

## 9. Měření P0

Zapisujte do tabulky na konci. Spouštět v klidu i se všemi agenty.

```sh
# paměť a CPU procesů (cgroup paměti nemusí být na Pi zapnutá – proto ps)
ps -C contix-agent -o pid,rss,pcpu,etime,args
free -m; uptime
cat /sys/class/thermal/thermal_zone0/temp           # m°C

# zápis na microSD – stav teď a za 24 h, rozdíl = zápis za den
awk '{printf "%.1f MiB zapsáno od startu\n", $7*512/1048576}' /sys/block/mmcblk0/stat
du -sh /var/lib/contix-agent/concentrator           # fronta

# start po zapnutí
systemd-analyze
systemd-analyze critical-chain contix-concentrator.service
```

**Test výpadku napájení** (s `Storage=persistent`, kapitola 5.2): za běhu se agenty vytáhnout napájení, zapnout, pak

```sh
journalctl -b -u chrony -u systemd-time-wait-sync -u contix-concentrator --no-pager | head -40
sudo -u contix-agent contix-agent concentrator status --state-dir /var/lib/contix-agent/concentrator
```

Ověřte, že koncentrátor startoval až po synchronizaci času, fronta je čitelná a agenti se znovu připojili.

| Měření | Hodnota | Poznámka |
|---|---|---|
| RAM volná po startu (bez agentů) | | |
| RSS koncentrátoru / agenta | | |
| RSS koncentrátoru s N agenty | | N = |
| CPU v průměru / při hello | | |
| Zápis na SD za 24 h | | |
| Start od zapnutí po online | | |
| Teplota v klidu / při zátěži | | |
| Výpadek napájení | | |

---

## 10. Řešení potíží

| Příznak | Příčina / řešení |
|---|---|
| Na síti se Pi neobjeví | `network-config` se špatným odsazením (YAML), nebo chybí brána; připojit monitor a zkontrolovat `ip a` |
| SSH odmítá klíč | klíč v `user-data` na jednom řádku, celý; cloud-init se spouští jen při prvním startu – opravit = znovu zapsat kartu |
| `certificate has expired / not yet valid` | čas není synchronizovaný: `chronyc tracking`, `chronyc sources` |
| Agent: `certificate is valid for …, not …` | adresa koncentrátoru není v certifikátu – použijte jméno Boxu nebo IP z doby registrace |
| Náhodné pády, `Undervoltage` v `dmesg` | slabý zdroj nebo kabel |
| `… nejde spustit (jiná architektura?)` | použita sestava amd64 – patří `contix-agent-linux-arm64` |
