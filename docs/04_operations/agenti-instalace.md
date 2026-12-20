# Agenti, koncentrátory a sběrače ze serverů – instalace, aktualizace, úklid

Návod na instalaci, aktualizaci a odebrání agenta CONTIX a koncentrátoru (Linux, Windows) a jednoduchého
sběrače ze serverů (skript `contix-collect.py`) pro menší infrastrukturu.

---

## 1. Co zvolit

| | **Sběrač ze serverů** (skript) | **Agent + koncentrátor** |
|---|---|---|
| Vhodné pro | malá infrastruktura, jednotky serverů v jedné síti | více serverů, oddělené zóny (kancelář, DMZ, OT), Windows |
| Platformy | Linux (Python 3.6+) | Linux amd64/arm64, Windows Server 2016+, Windows 10/11 |
| Spojení | server → CONTIX přímo (HTTPS) | agent → koncentrátor (mTLS, 8443/tcp) → CONTIX |
| Běh | cron každých 6 hodin | služba (systemd / služba Windows), průběžně |
| Data | účty, SSH klíče, kontejnery, služby, porty, firewall, `sshd -T`, aktualizace, poslední přihlášení | vše jako sběrač + **fakta pro hardening** |
| **Hardening (ANSSI BP-028, DISA STIG)** | **ne** | **ano** (agent 0.3+) |
| Fronta při výpadku CONTIXu | ne (další běh za 6 h) | ano (koncentrátor, 2 GB / 7 dní) |
| Schválení v CONTIXu | ne (token připojení) | ano (nový agent je v karanténě) |

Obojí jen **čte** stav serveru a nic na něm nemění. Agent nepřijímá žádné příkazy a nemá naslouchající port.

**Přechod ze sběrače na agenta:** když server se stejným Machine ID začne hlásit agent (koncentrátor) **stejné
společnosti**, CONTIX k němu přesune záznam serveru i s nálezy, úkoly a historií. Aktivum zůstane jedno (viz kapitola 9).

---

## 2. Předpoklady

### Agent a koncentrátor
- Linux se systemd, `curl`, **OpenSSL 3** (ověření podpisu vydání; Ubuntu 22.04+, Debian 12+, RHEL 9+).
- `/etc/machine-id` (stálá identita serveru).
- Koncentrátor: odchozí HTTPS do CONTIXu; příchozí **8443/tcp** od agentů své zóny.
- Agent: odchozí spojení na koncentrátor, port 8443/tcp.
- Certifikát CONTIXu musí být pro koncentrátor důvěryhodný. U interní CA to od vydání agenta 0.10 zařídí
  instalační skript (`--ca-fingerprint`, kapitola 4.2); ručně: `/usr/local/share/ca-certificates/` a
  `sudo update-ca-certificates`.
- Windows: PowerShell spuštěný jako správce, amd64.

### Sběrač
- Linux, Python 3.6+ (jen standardní knihovna), spuštění jako root (cron).
- Odchozí HTTPS ze serveru do CONTIXu.

---

## 3. Stažení a ověření vydání agenta

Koncentrátor i agent jsou **jeden a tentýž program** (`contix-agent`). Liší se jen rolí, kterou nastaví instalační
skript. Stejné stažení tedy použijete pro koncentrátor i pro agenta.

### Linux

```sh
mkdir -p ~/contix-agent-0.6.0 && cd ~/contix-agent-0.6.0
B=https://github.com/dynamicdata-cz/contix-agent/releases/download/v0.6.0
for f in contix-agent-linux-amd64 SHA256SUMS SHA256SUMS.sig; do curl -fLO "$B/$f"; done
chmod +x contix-agent-linux-amd64
curl -fL https://github.com/dynamicdata-cz/contix-agent/archive/refs/tags/v0.6.0.tar.gz \
  | tar xz --strip-components=1 contix-agent-0.6.0/packaging
ls
# contix-agent-linux-amd64  packaging  SHA256SUMS  SHA256SUMS.sig
```

ARM server: místo `contix-agent-linux-amd64` stáhněte `contix-agent-linux-arm64` (a dál ho používejte v `--binary`).

Server bez přístupu na GitHub: stáhněte soubory na jiném počítači a přeneste je `scp`:

```sh
scp -r ~/contix-agent-0.6.0 server:
```

### Windows (PowerShell jako správce)

```powershell
mkdir C:\Temp\contix-agent; cd C:\Temp\contix-agent
$B = "https://github.com/dynamicdata-cz/contix-agent/releases/download/v0.6.0"
foreach ($f in "contix-agent-windows-amd64.exe","SHA256SUMS","SHA256SUMS.sig") { Invoke-WebRequest "$B/$f" -OutFile $f }
Invoke-WebRequest "https://github.com/dynamicdata-cz/contix-agent/archive/refs/tags/v0.6.0.zip" -OutFile src.zip
Expand-Archive src.zip .
Move-Item .\contix-agent-0.6.0\packaging .\packaging
```

### Ověření

- **Linux:** instalační skripty ověří podpis `SHA256SUMS.sig` (Ed25519, klíč vydavatele `packaging/release.pub`)
  i SHA-256 programu **před prvním spuštěním**. Jinak instalaci odmítnou. Očekávaný výpis:
  `✔ podpis vydání ověřen (klíč vydavatele SHA256:5528f59994eb3aea1cbac40c8bb96d15b092f3443f4dd636dd9d35c460fe22cc)`
- **Windows:** skript ověří jen SHA-256 proti `SHA256SUMS`. Podpis ověřte na Linuxu nebo Macu (OpenSSL 3):

  ```sh
  openssl pkeyutl -verify -pubin -inkey packaging/release.pub -rawin -in SHA256SUMS -sigfile SHA256SUMS.sig
  # Signature Verified Successfully
  ```

- `--no-verify` (Linux) / `-NoVerify` (Windows) jen pro vlastní sestavení v laboratoři, nikdy pro produkci.

---

## 4. Koncentrátor – první instalace

Jeden koncentrátor na zónu sítě. Běží jen na Linuxu.

### 4.1 V CONTIXu

1. **Administrace → Konektory → Koncentrátory a agenti → Vytvořit koncentrátor** (název, zóna).
2. Volitelně **Nové agenty schvalovat automaticky** – jen v důvěryhodné zóně.
3. Zkopírujte **registrační kód** `ctxr_…`. Zobrazí se jen jednou a platí 24 hodin. Pokud vyprší, použijte
   **Nový registrační kód**.

### 4.2 Na serveru zóny

Přesný příkaz zobrazí CONTIX u registračního kódu (od v1.216 včetně otisku certifikátu CA):

```sh
cd ~/contix-agent-0.10.0
sudo sh packaging/install-concentrator.sh \
  --url https://contix.firma.cz \
  --ca-fingerprint <otisk SHA-256 z CONTIXu> \
  --binary ./contix-agent-linux-amd64
```

- Skript se **zeptá na registrační kód** – nezobrazí se a nezůstane v historii příkazů ani ve výpisech, které
  posíláte dál. Starší skripty (vydání do 0.9) potřebují `--code ctxr_…`.
- `--ca-fingerprint` jen u CONTIXu s **interní CA** (CONTIX otisk ukáže, jinak ho vynechejte): skript stáhne
  kořenový certifikát z `https://<contix>/.well-known/contix-ca.pem`, ověří otisk a nainstaluje ho do
  `/usr/local/share/ca-certificates/contix-ca.crt`. Když otisk nesouhlasí, skončí a nic neinstaluje.
- Na ARM (Raspberry Pi, CONTIX Box) `contix-agent-linux-arm64`.

Volitelně `--server-name konc.firma.cz` – jméno, pod kterým se agenti připojují (dostane se do certifikátu
koncentrátoru vedle jména serveru a jeho IP adres).

Skript:
- vytvoří systémového uživatele `contix-agent`;
- nainstaluje program do `/usr/local/bin/contix-agent` a službu `contix-concentrator` (bez práv roota, zápis jen
  do `/var/lib/contix-agent`);
- zaregistruje koncentrátor v CONTIXu a spustí ho.

### 4.3 Firewall

```sh
sudo ufw allow 8443/tcp          # ufw
# nebo: sudo firewall-cmd --permanent --add-port=8443/tcp && sudo firewall-cmd --reload
```

### 4.4 Kontrola

```sh
systemctl status contix-concentrator
sudo -u contix-agent contix-agent concentrator status --state-dir /var/lib/contix-agent/concentrator
journalctl -u contix-concentrator -f
```

V CONTIXu je koncentrátor online. Stav hlásí každých 15 minut (verze, fronta, poslední chyba).

---

## 5. Nový agent

### 5.1 Token na koncentrátoru

```sh
sudo -u contix-agent contix-agent concentrator token --state-dir /var/lib/contix-agent/concentrator --uses 5
```

- `--uses N` = kolik agentů se tokenem může přihlásit (výchozí 1), `--ttl` = platnost (výchozí 24h, např. `--ttl 2h`).
  Token slouží jen k prvnímu přihlášení; jeho vypršení přihlášené agenty neovlivní a při aktualizaci se nepoužívá.
- Výpis obsahuje token `ctxe_…`, **otisk CA zóny** a hotový instalační příkaz.
- Adresu koncentrátoru zadávejte jménem nebo IP, které jsou v jeho certifikátu (jméno serveru, jeho IP adresy,
  případně `--server-name` z registrace).

### 5.2 Linux

1. Stáhněte vydání (kapitola 3).
2. Nainstalujte:

   ```sh
   cd ~/contix-agent-0.6.0
   sudo sh packaging/install-agent.sh \
     --concentrator https://<koncentrátor>:8443 \
     --token ctxe_… \
     --ca-fingerprint <otisk-CA> \
     --binary ./contix-agent-linux-amd64
   ```

   Parametr `--binary` je vždy potřeba: bez něj skript hledá program ve složce `packaging/`. Program se jmenuje
   podle vydání (`contix-agent-linux-amd64`); přejmenovat ho můžete, ověření podpisu kontroluje obsah, ne název.

   Skript nainstaluje program do `/usr/local/bin/contix-agent`, službu `contix-agent` a stav do
   `/var/lib/contix-agent-host` (jen root). Pak přihlásí agenta u koncentrátoru a službu spustí.

3. Kontrola:

   ```sh
   systemctl status contix-agent
   sudo contix-agent agent status --state-dir /var/lib/contix-agent-host
   journalctl -u contix-agent -n 30
   sudo contix-agent agent collect | less     # přesně to, co agent odesílá
   ```

### 5.3 Windows

PowerShell jako správce, ve složce se staženým vydáním (kapitola 3):

```powershell
cd C:\Temp\contix-agent
powershell -ExecutionPolicy Bypass -File packaging\install-agent.ps1 `
  -Concentrator https://<koncentrátor>:8443 `
  -Token ctxe_… `
  -CaFingerprint <otisk-CA> `
  -Binary .\contix-agent-windows-amd64.exe
```

- Program: `C:\Program Files\CONTIX Agent`
- Stav: `C:\ProgramData\contix-agent` (práva jen SYSTEM a Administrators)
- Služba `contix-agent` (LocalSystem, automatický start, restart po pádu)
- Log: `C:\ProgramData\contix-agent\agent.log`

Kontrola: `Get-Service contix-agent` a `Get-Content C:\ProgramData\contix-agent\agent.log -Tail 30`.

### 5.4 Schválení v CONTIXu

**Administrace → Konektory → Koncentrátory a agenti → Agenti** → nový agent → **Schválit**.

Do schválení jsou zprávy agenta v **karanténě**: ukládají se, ale nezpracovávají. Po schválení CONTIX:
- spáruje server s aktivem podle Machine ID (Linux) nebo MachineGuid (Windows), případně založí nové aktivum;
- převezme server ze sběrače stejné společnosti (kapitola 9);
- ukáže hardening (kapitola 10).

---

## 6. Aktualizace (upgrade) agenta a koncentrátoru

Opakované spuštění instalačního skriptu = **aktualizace programu a služby**. Registrace koncentrátoru
ani přihlášení agenta se nemění. Token ani registrační kód **nejsou potřeba** a agent se znovu neschvaluje.

**Pořadí:** nejdřív koncentrátor, pak agenti.

### 6.1 Koncentrátor

```sh
cd ~/contix-agent-0.6.0
sudo sh packaging/install-concentrator.sh --binary ./contix-agent-linux-amd64
```

Očekávaný výpis:

```
✔ podpis vydání ověřen (…)
✔ program 0.6.0 a služba nainstalovány
✔ koncentrátor už je zaregistrovaný (/var/lib/contix-agent/concentrator)
```

### 6.2 Agent – Linux

```sh
cd ~/contix-agent-0.6.0
sudo sh packaging/install-agent.sh --binary ./contix-agent-linux-amd64
```

Očekávaný výpis:

```
✔ podpis vydání ověřen (…)
✔ program 0.6.0 a služba nainstalovány
✔ agent už je přihlášený (/var/lib/contix-agent-host)
```

Běží-li na stejném serveru koncentrátor i agent, spusťte nejdřív 6.1 a pak 6.2. Program je
v `/usr/local/bin/contix-agent` jen jednou a skript agenta restartuje i běžící koncentrátor.

### 6.3 Agent – Windows

```powershell
cd C:\Temp\contix-agent
powershell -ExecutionPolicy Bypass -File packaging\install-agent.ps1 -Binary .\contix-agent-windows-amd64.exe
```

### 6.4 Kontrola v CONTIXu

**Administrace → Konektory → Koncentrátory a agenti**: do 15 minut verze 0.6.0. Agenti se starší verzí jsou
v mapě propojení označeni jako zastaralí.

> **Pozor:** na serveru, kde běží **jen agent**, nespouštějte `install-concentrator.sh`. Úklid po omylu
> je v kapitole 8.1.

---

## 7. Sběrač ze serverů pro menší infrastrukturu (`contix-collect.py`)

Pro pár linuxových serverů bez koncentrátoru. Server posílá inventář přímo do CONTIXu každých 6 hodin.
**Hardening neposílá.** Pro hodnocení podle ANSSI / STIG je potřeba agent.

### 7.1 Připojení v CONTIXu

1. **Administrace → Konektory → Sběrač ze serverů → Vytvořit připojení**. Rozsah = společnost, do které servery patří.
2. U připojení **Instalátor**:
   - zkontrolujte adresu CONTIXu;
   - u serverů bez DNS záznamu vyplňte IP adresu CONTIXu (instalátor doplní `/etc/hosts`);
   - certifikát CA (u interní CA Caddy se načte sám).
3. **Stáhnout install-contix-collect.sh**. Soubor obsahuje token připojení – zacházejte s ním jako s heslem.

### 7.2 Instalace na server

Jeden server:

```sh
scp install-contix-collect.sh server:
ssh -t server sudo sh install-contix-collect.sh
```

Více serverů najednou:

```sh
for h in server1 server2 server3; do
  scp install-contix-collect.sh "$h": && ssh -t "$h" sudo sh install-contix-collect.sh
done
```

Instalátor:
- ověří root a `python3`;
- nainstaluje `/usr/local/sbin/contix-collect.py`, `/etc/contix-ca.pem`, `/etc/contix-collect.env` (0600)
  a `/etc/cron.d/contix-collect`;
- hned pošle první inventář;
- **smaže sám sebe** (obsahuje token). Smažte i svou staženou kopii: `rm install-contix-collect.sh`.

Parametr `--keep` soubor po instalaci ponechá (nedoporučeno).

### 7.3 Ruční instalace (bez instalátoru)

```sh
sudo install -m 0755 contix-collect.py /usr/local/sbin/contix-collect.py
sudo sh -c 'umask 077; printf "CONTIX_URL=https://contix.firma.cz\nCONTIX_TOKEN=ctxh_...\n" > /etc/contix-collect.env'
sudo /usr/local/sbin/contix-collect.py --dry-run | less    # co by se poslalo
sudo /usr/local/sbin/contix-collect.py                     # první odeslání
echo '17 */6 * * * root /usr/local/sbin/contix-collect.py >/dev/null' | sudo tee /etc/cron.d/contix-collect
```

Interní CA: do `/etc/contix-collect.env` přidejte `CONTIX_CA=/cesta/k/ca.pem`. Kořenový certifikát je na
`https://<contix>/.well-known/contix-ca.pem`. Token patří k připojení, ne k serveru.

### 7.4 Aktualizace sběrače

Stáhněte instalátor znovu (Administrace → Konektory → Sběrač ze serverů → Instalátor) a spusťte stejně jako v 7.2.
Totéž po vydání **Nového tokenu**. Připojení vytvořená před CONTIX 1.54 mají token uložený jen jako otisk,
proto instalátor vyžaduje Nový token.

### 7.5 Kontrola

```sh
sudo /usr/local/sbin/contix-collect.py --dry-run | head
cat /etc/cron.d/contix-collect
```

V CONTIXu: **Aktiva → Hardening** → server → poslední hlášení. Detail ukazuje nálezy, účty a klíče, kontejnery,
porty, služby a historii změn.

---

## 8. Úklid a odinstalace

### 8.1 Omylem spuštěný `install-concentrator.sh` na serveru s agentem

Pokud skript skončil chybou `✖ první instalace potřebuje --url a --code`, koncentrátor se nezaregistroval ani
nespustil. Skript ale stihl tři věci:

- vytvořit uživatele `contix-agent`;
- vytvořit prázdnou složku `/var/lib/contix-agent`;
- nainstalovat program a soubor služby `contix-concentrator.service`.

Program `/usr/local/bin/contix-agent` je stejný jako pro agenta. **Nechte ho.** Agent má stav v jiné složce
(`/var/lib/contix-agent-host`) a ničeho z toho se to netýká.

1. Kontrola – nic nemažte, pokud výsledek neodpovídá komentáři:

   ```sh
   systemctl is-enabled contix-concentrator   # disabled
   systemctl is-active contix-concentrator    # inactive
   sudo ls -la /var/lib/contix-agent          # prázdná složka
   ```

2. Úklid:

   ```sh
   sudo rm /etc/systemd/system/contix-concentrator.service
   sudo systemctl daemon-reload
   sudo rmdir /var/lib/contix-agent
   sudo userdel contix-agent
   ```

3. Správná aktualizace agenta (6.2):

   ```sh
   cd ~/contix-agent-0.6.0
   sudo sh packaging/install-agent.sh --binary ./contix-agent-linux-amd64
   ```

### 8.2 Odinstalace agenta – Linux

```sh
sudo systemctl disable --now contix-agent
sudo rm /etc/systemd/system/contix-agent.service
sudo systemctl daemon-reload
sudo rm -r /var/lib/contix-agent-host
# program smazat jen tehdy, když na serveru neběží koncentrátor:
systemctl is-active contix-concentrator || sudo rm /usr/local/bin/contix-agent
```

Pak v CONTIXu agenta **zablokujte nebo smažte** (Administrace → Konektory → Koncentrátory a agenti → Agenti).

### 8.3 Odinstalace agenta – Windows

```powershell
Stop-Service contix-agent
sc.exe delete contix-agent
Remove-Item -Recurse -Force "C:\Program Files\CONTIX Agent", "C:\ProgramData\contix-agent"
```

### 8.4 Odinstalace koncentrátoru

Nejdřív přesuňte nebo odinstalujte jeho agenty. Smazáním koncentrátoru v CONTIXu se smažou i jeho agenti
a jejich přijaté zprávy.

```sh
sudo systemctl disable --now contix-concentrator
sudo rm /etc/systemd/system/contix-concentrator.service
sudo systemctl daemon-reload
sudo rm -r /var/lib/contix-agent
sudo userdel contix-agent
# program smazat jen tehdy, když na serveru neběží agent:
systemctl is-active contix-agent || sudo rm /usr/local/bin/contix-agent
```

V CONTIXu: **Koncentrátory a agenti** → koncentrátor → **Smazat**.

### 8.5 Odinstalace sběrače

S instalátorem:

```sh
sudo sh install-contix-collect.sh --uninstall
```

Ručně:

```sh
sudo rm -f /etc/cron.d/contix-collect /usr/local/sbin/contix-collect.py /etc/contix-collect.env /etc/contix-ca.pem
```

Při vyřazení **všech** serverů připojení: v CONTIXu vydejte **Nový token** nebo připojení smažte, aby starý
token přestal platit.

---

## 9. Přechod ze sběrače na agenta

1. Server už hlásí přes sběrač (kapitola 7).
2. Nainstalujte agenta (kapitola 5) u koncentrátoru **stejné společnosti** jako připojení sběrače.
3. Schvalte agenta. CONTIX pozná stejné Machine ID a převede záznam serveru i s nálezy, úkoly a historií na agenta.
   Aktivum zůstane jedno.
4. Ověřte v detailu aktiva: dlaždice **Agent a data** ukazuje agenta a **Hardening** má data.
5. Odinstalujte sběrač (8.5), aby server nehlásil dvakrát.

Bez Machine ID (jen podle názvu) se servery nespojují. Pokud po přechodu vzniknou dvě aktiva, slučte je
v **Aktiva → Duplicity** (ponechte aktivum s vlastníkem a vazbami).

---

## 10. Hardening podle ANSSI a DISA STIG

**Aktiva → Hardening** → server → záložka **Hardening** → přepínač **Profil metodiky**:

| Profil | Obsah |
|---|---|
| Vše | všechny kontroly katalogu CONTIX |
| ANSSI minimal / intermediary / enhanced | ANSSI-BP-028 v2.0, úrovně se sčítají |
| STIG | DISA STIG podle OS serveru |

Skóre, výsledky i pořadí oprav se počítají jen z kontrol zvoleného profilu. U každé kontroly je řádek
**Metodiky** s R-číslem ANSSI (s úrovní) a ID pravidla STIG.

Čísla STIG podle OS:

| Server | Dokument STIG |
|---|---|
| Ubuntu (všechny verze), Debian | Canonical Ubuntu 22.04 LTS STIG V2R8 (`UBTU-22-…`) |
| RHEL a odvozené (Alma, Rocky, Oracle) | RHEL 9 STIG V2R10 |
| ostatní Linux | obě sady |
| Windows Server, Windows 10/11 | Windows Server 2022 STIG V2R11 (`WN22-…`), u Windows jen profily Vše a STIG |

Hardening vyžaduje **agenta CONTIX 0.3+**. U serverů jen se sběračem je dlaždice Hardening „Bez dat“.

---

## 11. Řešení problémů

| Příznak | Příčina a řešení |
|---|---|
| `✖ neplatný podpis SHA256SUMS` | soubory nejsou ze stejného vydání nebo jsou poškozené → stáhnout znovu (kapitola 3) |
| `✖ program … neodpovídá žádnému programu v podepsaném SHA256SUMS` | jiná verze nebo architektura programu než v `SHA256SUMS` |
| `✖ podpis Ed25519 ověří až OpenSSL 3` | starší systém → ověřit podpis na jiném počítači a instalovat s `--no-verify` |
| `✖ … nejde spustit (jiná architektura?)` | na ARM použijte `contix-agent-linux-arm64` |
| `✖ první instalace potřebuje --concentrator, --token a --ca-fingerprint` | agent ještě není přihlášený → token z 5.1 |
| `✖ první instalace potřebuje --url a --code` | koncentrátor ještě není registrovaný; na serveru s agentem jste spustili špatný skript → 8.1 |
| agent se nepřipojí ke koncentrátoru | port 8443/tcp, adresa musí být v certifikátu koncentrátoru (jméno, IP, `--server-name`) |
| koncentrátor nepředává do CONTIXu | důvěra v certifikát CONTIXu (interní CA), `journalctl -u contix-concentrator` |
| agent je v CONTIXu, ale data chybí | agent čeká na schválení (karanténa) |
| server je v Aktivech dvakrát | **Aktiva → Duplicity** → sloučit |
| sběrač: `/etc/hosts`, certifikát | IP adresu a CA vyplnit u Instalátoru a stáhnout instalátor znovu |

---

## 12. Kontrolní seznam

**Nový agent**
- [ ] vydání staženo, podpis ověřen
- [ ] token z koncentrátoru (5.1)
- [ ] `install-agent.sh` / `install-agent.ps1`
- [ ] agent schválen v CONTIXu
- [ ] aktivum spárováno, hardening má data
- [ ] případný sběrač na serveru odinstalován

**Upgrade**
- [ ] koncentrátor: `install-concentrator.sh --binary …`
- [ ] agenti: `install-agent.sh --binary …` / `install-agent.ps1 -Binary …`
- [ ] v CONTIXu verze 0.6.0 u koncentrátoru i agentů

**Sběrač (malá infrastruktura)**
- [ ] připojení Sběrač ze serverů, instalátor stažen
- [ ] `sudo sh install-contix-collect.sh` na každém serveru
- [ ] stažená kopie instalátoru smazána
- [ ] server viditelný v Aktiva → Hardening

---

Související: [Sběrač ze serverů](collector.md), architektura [agentů a koncentrátorů](../01_architecture/agenti-koncentratory.md),
bezpečnostní zóna koncentrátoru [ADR-284](../05_decisions/ADR-284-koncentrator-v-bezpecnostni-zone.md).
