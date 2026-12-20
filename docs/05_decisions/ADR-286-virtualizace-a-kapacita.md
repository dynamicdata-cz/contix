# ADR-286: Virtualizace a kapacita (KVM/libvirt z agenta)

Stav: **přijato** (v1.210.0, agent 0.7.0). Navazuje na [ADR-177](ADR-177-agenti-a-koncentratory.md) (agenti
a koncentrátory), [ADR-063](ADR-063-asset-graph.md) (graf aktiv) a [ADR-285](ADR-285-zarizeni-bez-agenta.md).

## Kontext

Na KVM hostitelích (libvirt na Ubuntu, později i Proxmox) běží většina serverů zákazníků i naší infrastruktury.
CONTIX o nich věděl jen to, co hlásil agent uvnitř hostitele jako o běžném serveru: nevěděl, kolik paměti a disku
mají VM přidělené, kolik ho skutečně používají, kdy dojde místo, které VM na hostiteli běží a co zasáhne jeho výpadek.

## Rozhodnutí

1. **Samostatný modul `virtualization`** („Virtualizace a kapacita“, závisí na `assets`, u stávajících instalací
   se jednorázově zapne ve verzi 1.210). API `/api/virtualization/*` za `requireModule`, záložka Aktiva → Virtualizace.
   Hranice modulu: kapacita, přehled hostitelů a kapacitní nálezy. Sběr je v agentovi, vazba VM → hostitel v grafu
   aktiv (modul `assets`), alerty v SOC – modul je jen propojuje.
2. **Sběr v agentovi 0.7** jen pro čtení: `virsh -r` (spojení s libvirtem jen pro čtení, socket `libvirt-sock-ro`
   bez práv roota) a `/proc`. Konfigurace (hostitel, VM, pooly) je modul `kvm` stavu agenta – porovnává se jako
   změny. Kapacitní **vzorek** (paměť a swap hostitele, zátěž, KSM; stav, čas CPU, paměť a disky VM; obsazení poolů)
   jde ve zprávě **hello**, která chodí každých 5 minut (dřív 15).
3. **Žádný nový druh zprávy.** Neznámý druh by starší CONTIX odmítl, potvrzování zpráv agenta (souvislá řada `seq`)
   by se zastavilo a fronta agenta by rostla. Pole `kvm` v hello starší CONTIX ignoruje – agenty a CONTIX lze
   aktualizovat v libovolném pořadí.
4. **Ukládání:** tabulka `virt_samples` (agent, aktivum hostitele, čas, vzorek jsonb, unikátní agent + čas), retence
   30 dní (mazání při dohánění zpracování agentů). Graf a trend z hodinových bodů (`distinct on` hodina).
5. **Výpočet** (`shared/virtualization.ts`, čisté funkce): poměr vCPU běžících VM k CPU, paměť přidělená běžícím VM
   vůči RAM, dostupná paměť, swap, úložiště po **místech** (pooly se stejnou cílovou cestou jednou – `boot` a `default`
   bývají tentýž adresář), trend obsazení nejmenšími čtverci (aspoň 6 h dat) a odhad dnů do zaplnění, využití CPU VM
   z rozdílu dvou vzorků.
6. **Nálezy** (`virtFindings`) se při každém vzorku uloží do atributu `virt` aktiva hostitele a jdou do semaforu
   (jen při zapnutém modulu): přidělená paměť > 100 % RAM, volná paměť < 20 % (< 10 % červeně), swap > 25 %, úložiště
   ≥ 80 % (≥ 90 %), zaplnění < 30 dní (< 7), vCPU : CPU > 4 : 1, VM havarovaný (červeně) / pozastavený, běžící VM bez
   autostartu, konzole VNC/SPICE mimo localhost, nedostatek místa pro obnovu největšího VM.
7. **VM → aktivum podle MAC** (MAC z libvirtu vs. `macAddresses` aktiva ve stejné společnosti; dvě aktiva se stejnou
   MAC = nespárováno). Spárovaný VM dostane závislost `runs_on` na hostitele s poznámkou `KVM: automaticky z agenta
   CONTIX`; při přesunu VM se automatická vazba přepíše, ruční vazby se nemění.

## Důsledky

- Kapacita a dopady výpadku hostitele jsou vidět bez dalšího monitoringu; data jsou jen tak čerstvá jako hello (5 min).
- Prahy jsou zatím pevné (`VIRT_THRESHOLDS`); nastavení po společnostech přijde, až bude potřeba.
- Další fáze (1.211+): přehled přes všechny hostitele, umístění nového VM, test výpadku hostitele (N+1), plýtvání
  místem a snapshoty, pokrytí zálohami, hardening hypervizoru jako sada kontrol; konektor Proxmox se stejným datovým modelem.
