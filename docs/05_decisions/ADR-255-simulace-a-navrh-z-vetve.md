# ADR-255: Simulace „co kdyby“ a návrh hodnocení z větve

Stav: **přijato** (v1.168.0). Navazuje na ADR-253 (hierarchie rizik).

## Kontext

Vedení se ptá „co se stane se strategickým rizikem, když zavedeme opatření X?“ a auditor „proč je strategické
riziko nízké, když je pod ním kritické?“. Obojí jde odvodit ze stromu rizik se souhrnem zdola nahoru.

## Rozhodnutí

1. **Simulace běží jen v prohlížeči**: strom z `GET /api/risks/hierarchy` se rozbalí na vstupní položky
   (`flattenTree`), přepsané úrovně se dosadí a strom se znovu sestaví (`simulateTree` = `buildRiskTree`), rozdíl
   ukáže `treeDiff`. Server nic neukládá ani neaudituje – simulace není rozhodnutí. Simuluje se úroveň CONTIX
   (nízké – kritické), tedy nezávisle na stupnici; „po plánovaných opatřeních“ použije zbytkové hodnocení rizika.
2. **Návrh z větve** (`isUnderrated`): strategické / oblastní riziko je podhodnocené, má-li hodnocené podřízené a
   vlastní úroveň nižší než nejhorší z nich (nebo žádnou). Je to upozornění, ne pravidlo – strategický dopad může
   být oprávněně menší (riziko se týká malé části organizace); hodnocení mění vlastník a zdůvodnění patří do rizika.
3. V detailu rizika se souhrn větve počítá na serveru rekurzivním dotazem přes `parent_id` (bez uzavřených rizik).

## Důsledky

- Žádná migrace. Simulaci lze rozšířit o simulaci opatření (účinnost → zbytkové hodnocení) a uložení scénáře
  simulace jako podkladu pro vedení, pokud o to bude zájem.
