# ADR-287: CONTIX Box – zařízení do sítě zákazníka

Stav: **navrženo** – prototyp fáze P0 (Raspberry Pi 3 Model B+, Ubuntu Server 24.04 arm64, koncentrátor 0.7.0).
Navazuje na [ADR-177](ADR-177-agenti-a-koncentratory.md) (agenti a koncentrátory), [ADR-182](ADR-182-smer-agentu-a-sond.md)
(směr agentů a sond, povinnosti výrobce), [ADR-284](ADR-284-koncentrator-v-bezpecnostni-zone.md) (koncentrátor v zóně),
[ADR-285](ADR-285-zarizeni-bez-agenta.md) (zařízení bez agenta, syslog) a [ADR-246](ADR-246-tscopix-pull-sonda.md)
(pull sonda TscopiX).

## Kontext

Koncentrátor dnes potřebuje u zákazníka server nebo VM (Ubuntu/Debian se systemd). Malé a střední organizace
ho často nemají kde provozovat, nebo ho nechtějí spravovat. Do jejich sítě se navíc hodí i další věci, které
musí běžet **uvnitř zóny**: bezagentní sondy (ADR-182 fáze C), příjem syslogu ze zařízení bez agenta (ADR-285)
a pro autorizované testy sonda TscopiX (ADR-246). Každá z nich je dnes samostatná instalace.

Zároveň platí zásady z ADR-182:

- koncentrátor je **jen přenos a zóna** (fáze D) – každá funkce navíc zvětšuje plochu útoku na hranici sítí;
- CONTIX **nesbírá logy** a nekonkuruje SIEM („Co dělat nebudeme“);
- nová platforma = povinnosti výrobce (CRA) dřív než rozšiřování.

Box proto nesmí z koncentrátoru udělat „všechno v jednom programu“.

## Rozhodnutí

### 1. Box je zařízení se složenými rolemi, ne nový program

CONTIX Box = obraz OS + stávající programy + postup prvního spuštění. Každá role je **samostatný proces
pod vlastním systémovým uživatelem** s vlastní jednotkou systemd a omezeními (jako `contix-concentrator.service`).
Role spolu nesdílejí klíče ani adresáře stavu. Koncentrátor zůstává beze změny – program `contix-agent` v roli
`concentrator`.

| Role | Program | Výchozí stav | Porty | Fáze |
|---|---|---|---|---|
| Koncentrátor zóny | `contix-agent concentrator` (0.7+) | zapnuto | 8443/tcp do zóny, odchozí HTTPS do CONTIXu | P0 |
| Agent na Boxu | `contix-agent agent` | zapnuto | žádný (hlásí vlastnímu koncentrátoru přes jméno Boxu) | P0 |
| Relé syslogu | rsyslog | vypnuto | 514/udp+tcp, 6514/tcp (TLS) do zóny | P1 |
| Bezagentní sondy, discovery | role sondy v `contix-agent` (ADR-182 C) | vypnuto | žádný naslouchající | P2 |
| Sonda TscopiX | TscopiX (samostatný produkt) | **nenainstalováno** | žádný naslouchající (pull) | P3 |

Box sám je aktivum: jeho agent hlásí inventář a fakta pro hardening jako u každého serveru, takže se hardening
Boxu vyhodnocuje stejným katalogem (ADR-279, ADR-280).

### 2. Syslog jen jako relé do SIEM zákazníka

Box syslog **nepředává do CONTIXu**. Přijímá ho od zařízení v zóně (routery, AP, NAS) a přeposílá ho šifrovaně
do Wazuhu / SIEM zákazníka, s omezenou diskovou frontou pro výpadek spojení. CONTIX dál čte alerty z Wazuhu (ADR-285).

Relé ale rozbije přiřazení alertu k zařízení podle IP odesílatele (ADR-285 bod 4): Wazuh by jako `location` viděl
IP Boxu. Navržené řešení pro P1 (ověří se v prototypu):

- rsyslog na Boxu zapisuje každý zdroj do vlastního souboru `/var/log/contix-box/syslog/<IPv4>.log` (rotace, limit);
- **agent Wazuhu na Boxu** soubory čte (`localfile`), `location` alertu = cesta s IP zdroje;
- CONTIX rozšíří pravidlo z ADR-285: u `location` tvaru `…/syslog/<IPv4>.log` vezme IP z cesty.

Alternativa bez agenta Wazuhu (rsyslog → syslog Wazuhu s IP v hlavičce) se nepoužije: hlavičky zařízení jsou
nespolehlivé a dekodéry Wazuhu by se musely měnit.

### 3. Sondy a discovery jen ze seznamu povolených cílů

Bezagentní sondy (fáze C ADR-182) a discovery v Boxu čtou jen adresy a rozsahy z **podepsané konfigurace** z CONTIXu,
nikdy nic mimo ně. Přihlašovací údaje sond zůstávají v Boxu (šifrované klíčem role), do CONTIXu jdou jen otisky
a vybrané hodnoty. Discovery je jen inventář (kdo v zóně je, otevřené služby), ne skenování zranitelností.

### 4. TscopiX v Boxu jen s oprávněním k testu

- TscopiX je samostatný produkt s vlastní licencí a omezenou distribucí (ADR-243). V obrazu Boxu **není**; technik ho
  doinstaluje jen u zákazníka, který má smlouvu na testy.
- Sonda běží v režimu pull (ADR-246): úlohu dostane jen se schváleným a platným rozsahem, ID engagementu a LOA;
  invazivní krok jen se schválením v CONTIXu. Box k tomu přidává: vlastní uživatel a token sondy, jednotka systemd
  po instalaci **vypnutá**, zapíná ji technik až pro konkrétní engagement, a po skončení ji vypne.
- Koncentrátor a TscopiX nesdílejí nic kromě hardwaru. Na Pi 3B+ (1 GB RAM) se TscopiX spouští nativně, bez Dockeru;
  souběh testu a koncentrátoru se změří v P3, a produkční HW se podle toho dimenzuje.

### 5. Síť a čas

- Prototyp má jedno rozhraní. Naslouchá jen 8443 (agenti), případně 514/6514 (relé), SSH jen z adres správy, klíčem.
  Výchozí politika firewallu: příchozí zakázáno, odchozí jen CONTIX (HTTPS), SIEM, NTP, zrcadlo balíčků.
- Certifikát koncentrátoru obsahuje jméno hostitele a IP adresy rozhraní z doby vytvoření (bez loopbacku). Box
  proto potřebuje **pevnou IP nebo rezervaci v DHCP**, případně jméno v DNS zákazníka předané v `--server-name`.
  Agent na samotném Boxu se připojuje přes jméno Boxu (v `/etc/hosts` míří na 127.0.1.1).
- Wi-Fi a Bluetooth Raspberry Pi se vypnou (`dtoverlay=disable-wifi`, `disable-bt`) – plocha útoku i rádiové povinnosti.
- **Pi nemá RTC.** TLS 1.3, mTLS a podpisy závisí na čase, proto koncentrátor startuje až po synchronizaci (chrony
  + `systemd-time-wait-sync`, `After=time-sync.target`). NTP zákazníka má přednost.

### 6. Úložiště

microSD se zápisem opotřebovává. V prototypu: journald do RAM s limitem, `noatime`, žádný swap na SD. Fronta
koncentrátoru (max. 2 GB / 7 dní) zůstává na SD a změří se zápis za den. Produkční HW má eMMC nebo NVMe.

### 7. Klíče a fyzická bezpečnost

Pi 3B+ nemá TPM ani secure boot – klíče koncentrátoru leží na kartě nešifrované a krádež Boxu = krádež klíčů.
V prototypu je to přijaté riziko se zmírněním: odvolání koncentrátoru v CONTIXu (agenti se přeregistrují),
fyzické umístění v racku nebo zamčené skříni. Produkční varianta: šifrování disku vázané na TPM 2.0, nebo síťově
vázané (Clevis + Tang v síti zákazníka) tam, kde TPM není.

### 8. Aktualizace

- OS: `unattended-upgrades` jen bezpečnostní repozitáře, restart v servisním okně.
- `contix-agent`: jako dosud **bez samoaktualizace** (CHANGELOG 0.4.0) – nové vydání instaluje technik instalačním
  skriptem, ten ověří podpis vydavatele. Vzdálená aktualizace Boxu (podepsaná, jen novější verze) je samostatné
  rozhodnutí před produkcí.

### 9. Hardware

- **Prototyp:** Raspberry Pi 3 Model B+ (Cortex-A53 64bit, 1 GB RAM, Ethernet přes USB 2.0, microSD 128 GB).
  Cílem je změřit nároky, ne vyrábět.
- **Produkce (rozhodne se po P1–P2):** kandidáti Raspberry Pi 5 / CM5 s NVMe (4–8 GB RAM), nebo bezventilátorový
  x86 mini PC s TPM 2.0. Přednost má varianta s TPM a RTC.

### 10. CRA a obchodní podoba

Prodej Boxu jako hotového zařízení dělá z DynamicData **výrobce hardwarového produktu s digitálními prvky**: CE
(včetně RED, pokud zůstane rádio), SBOM celého obrazu (balíčky OS, ne jen `contix-agent`), doba podpory zařízení
a zvládání zranitelností OS. Druhá možnost je dodávat Box jako **podepsaný obraz** na referenční HW / VM, kde
DynamicData vyrábí jen software. Volba patří do obchodního modelu (spuštění po Novém roce 2027) – do té doby
Box nevzniká jako prodávaný produkt.

## Fáze

| Fáze | Obsah | Výsledek |
|---|---|---|
| **P0** | Ubuntu 24.04 arm64 na Pi 3B+, koncentrátor 0.7.0, agent na Boxu, základní hardening | koncentrátor v labu přijímá agenty; změřená RAM, CPU, zápis na SD, start po vypnutí proudu |
| P1 | relé syslogu, agent Wazuhu, IP z `location` v CONTIXu | alerty z routeru přiřazené ke správnému aktivu přes Box |
| P2 | bezagentní sondy a discovery (ADR-182 C) | inventář zóny bez agentů |
| P3 | TscopiX volitelně | test s engagementem z Boxu, souběh s koncentrátorem změřen |
| P4 | produkční HW, reprodukovatelný obraz, šifrování disku, CRA | rozhodnutí o prodeji |

## Důsledky

- Koncentrátor ani protokol se kvůli Boxu nemění; Box je otázka provozu a obrazu OS.
- V CONTIXu přibude jen rozšíření přiřazení syslogu (P1) a později zobrazení Boxu jako zařízení s rolemi.
- Měření z P0 rozhodne, zda Pi 3B+ unese koncentrátor + relé, nebo jestli je minimum Pi 5.

## Otevřené otázky

- Vázat Box na jednu společnost / zónu, nebo umožnit Box sdílený pro holding (ADR-284, přechody zón)?
- První spuštění bez techniky na místě (zero-touch registrace kódem z CONTIXu) – bezpečné doručení kódu.
- Licence agenta Wazuhu na Boxu a jeho verze (4.14 vs. 5.0, ADR-282).
- Hardwarová varianta a forma prodeje (bod 10).
