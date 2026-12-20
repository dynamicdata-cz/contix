# ADR-288: Virtualizace – přehled hostitelů, umístění VM, test výpadku, snapshoty a obrazy disků

Stav: **přijato** (v1.211.0, agent 0.8.0). Navazuje na [ADR-286](ADR-286-virtualizace-a-kapacita.md).

## Kontext

Verze 1.210 ukázala kapacitu jednotlivých KVM hostitelů. Správce ale potřebuje odpovědět i na otázky přes víc
hostitelů: kam dát nový VM, co se stane při výpadku hostitele a kde zbytečně leží místo (zapomenuté disky,
staré snapshoty, tenké disky, které mohou přerůst úložiště). Agent 0.7 navíc četl obsazení poolů z `pool-info`,
které libvirt obnoví až při `pool-refresh` – ten spojení jen pro čtení nesmí, takže obsazení i trend mohly být zastaralé.

## Rozhodnutí

1. **Agent 0.8** (stále jen čtení):
   - u každého VM `virsh -r snapshot-list` – název, čas vytvoření, stav; v modulu `kvm` (inventura, porovnává se),
   - u poolů typu adresář (`dir`, `fs`, `netfs`) soubory v cílovém adresáři bez podadresářů – cesta, formát (qcow2 podle
     hlavičky, ISO podle přípony, jinak raw), virtuální velikost (u qcow2 z hlavičky), skutečně obsazené místo
     (`st_blocks`), čas změny a u qcow2 základní obraz (backing file). Z obrazu se čte jen hlavička, nikdy data hosta.
     Jde ve vzorku hello (pole `volumes`, nejvýš 1000) – obsazení disků se mění a do inventury by plodilo změny,
   - obsazení poolů typu adresář přes `statfs` cílového adresáře místo hodnot z `pool-info`.
2. **Obrazy jen u nejnovějšího vzorku.** Při uložení vzorků z hello se pole `volumes` ponechá jen u nejnovějšího
   řádku agenta a u starších se odstraní (až 1000 položek × 288 vzorků denně × 30 dní by zbytečně plnilo databázi;
   historie obrazů se nepoužívá).
3. **Používaný obraz** = disk některého VM (i vypnutého) nebo základní obraz v řetězu jeho disku (do hloubky 16).
   Ostatní obrazy kromě ISO jsou **nepřipojené**. Sdílené úložiště mezi hostiteli CONTIX zatím nezná – nápověda
   upozorňuje, že obraz může používat VM na jiném hostiteli. **Tenké disky:** součet virtuálních velikostí obrazů
   v úložišti (`provisionedBytes`) proti kapacitě.
4. **Nové nálezy** v semaforu hostitele: nepřipojené obrazy ≥ 1 GiB, disky mohou narůst nad kapacitu úložiště,
   snapshot starší než 7 dní, víc než 3 snapshoty u VM. Všechny oranžově.
5. **Přehled hostitelů** (`GET /api/virtualization/fleet`, aktivní společnost): součty VM, vCPU, paměti, úložiště,
   nepřipojených obrazů a snapshotů; hostitelé bez dat za poslední 2 hodiny jsou spočítaní zvlášť.
6. **Umístění nového VM** (`GET /api/virtualization/placement?vcpus&memoryGiB&diskGiB`, jen výpočet): hostitel se
   hodí, když po umístění paměť přidělená VM ≤ 90 % RAM, hostiteli zbude ≥ 10 % dostupné paměti, vCPU ≤ 4 : 1,
   VM nemá víc vCPU než hostitel CPU a disk plnou velikostí vejde do úložiště do 80 %. Pořadí podle nejmenší zbývající
   rezervy přes paměť, vCPU a úložiště (vyšší je lepší); u nevhodných důvody.
7. **Test výpadku N+1** (součást `/fleet`): pro každého hostitele se jeho běžící VM od největší paměti rozmístí
   hladově na ostatní hostitele s nouzovými limity (paměť ≤ 100 % RAM, dostupná paměť ≥ 5 %, vCPU ≤ 6 : 1, úložiště
   ≤ 95 %), disk celou obsazenou velikostí – u lokálních úložišť jde o obnovu ze zálohy, ne o živou migraci.
   Jediný hostitel = výslovně „náhradní kapacita neexistuje“. N+1 zatím není v semaforu (výpočet přes všechny
   hostitele při každém vzorku jednoho z nich by se se zbytkem semaforu nesešel); je v přehledu.
8. Lokality (Aktiva → Lokality) dostaly společnou hlavičku se záložkami aktiv; statický test hlídá, že každá stránka
   ze záložek aktiv, opatření a rizik lištu zobrazuje.

## Důsledky

- Bez agenta 0.8 přehled, umístění a N+1 fungují; obrazy disků a snapshoty se neukážou (tabulka obrazů napíše,
  že je posílá až 0.8) a obsazení poolů zůstává z `pool-info`.
- Hladové rozmístění není optimální rozvrh – může říct „nevejde se“, i když by se VM při jiném pořadí vešly. Pro
  rozhodnutí o kapacitě je to opatrný (pesimistický) odhad.
- Limity jsou zatím pevné (`VIRT_PLACEMENT`, `VIRT_THRESHOLDS`); nastavitelné prahy a konektor Proxmox jsou další krok.
- Další fáze 1.212: pokrytí VM zálohami (virtnbdbackup) a hardening KVM.
