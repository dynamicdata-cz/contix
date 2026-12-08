# ADR-264: Segmentace sítě z bezpečnostních zón

Stav: **přijato** (v1.177.0). Navazuje na ADR-114 (scénáře z dat) a ADR-258 (firewall a detekce ze zón).

## Kontext

Schopnost *segmentace* se dosud odvozovala jen z počtu hlídaných síťových segmentů a neevidovaných zařízení – bez
segmentů byla neznámá, se dvěma a více nejvýš „částečná“. Bezpečnostní zóny (v1.97) přitom říkají přesně, jak je síť
rozdělená a kde aktiva stojí; firewall (v1.171) už z nich měříme.

## Rozhodnutí

1. Má-li společnost zóny a aspoň jedno síťové aktivum (server, VM, databáze, stanice, notebook, síťové zařízení,
   OT/IoT) zařazené do zóny, měří se segmentace ze zón:
   - pokrytí = zařazená aktiva / (zařazená + nezařazená s IP adresou),
   - **nevhodné umístění**: OT mimo zónu `ot`; stanice v zóně `server`, `management` nebo `ot`; server, VM nebo
     databáze v zóně `user` nebo `guest`,
   - plochá síť = všechna zařazená aktiva v jedné zóně.
   Nevhodné umístění, neevidované zařízení nebo plochá síť → *slabá*; jinak stav podle pokrytí.
2. Bez zón zůstává původní výpočet ze síťových segmentů.
3. Nový signál `zone_misplaced` (schopnost segmentace, úroveň aktiva) u šablon `lateral_movement` (2) a
   `ot_compromise` (3). Patří mezi podmíněné signály (ADR-258) – započte se jen při známé segmentaci a do otisku
   scénáře vstupuje jen s nenulovým počtem, aby se stávající návrhy bez zón nezměnily.

## Důsledky

- Bez migrace. U společností se zónami se stav segmentace obvykle změní (z „neznámá“ / „částečná“), u přijatých
  scénářů tím vznikne podnět „změna dat scénáře“ – vlastník rizika posoudí nové hodnocení.
- Pravidla nevhodného umístění jsou záměrně jednoduchá a shodná s kontrolami zón (`zone_workstation_in_server`);
  zóny druhu `custom` se za nevhodné nepovažují (kromě OT mimo zónu OT).
