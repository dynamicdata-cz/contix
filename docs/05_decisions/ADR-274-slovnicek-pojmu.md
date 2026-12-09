# ADR-274: Nápověda k pojmům řízení rizik

Stav: **přijato** (v1.187.0). Navazuje na ADR-268 (průvodce).

## Kontext

Řízení rizik v CONTIXu používá odborné pojmy (schopnost, signál, větev, návrh z větve, podnět, KRI, bariéra…).
Vlastník rizika z provozu jim často nerozumí a nápověda k obrazovce je pro rychlé vysvětlení příliš dlouhá.

## Rozhodnutí

1. Slovníček `GLOSSARY_TERMS` (sdílený balíček) – 16 pojmů, název a vysvětlení v balíčcích `gl.<pojem>.t/.d`
   (čeština, angličtina).
2. Komponenta `Term`: tečkované podtržení, vysvětlení v atributu `title` (myš) a `tabIndex` (klávesnice);
   použita u pojmů na stránkách Model prostředí, Scénáře z dat, Hierarchie a Bow-tie. Štítky úrovní řízení a
   *Návrh z větve* mají vysvětlení v `title`.
3. Celý slovníček je pod kroky na stránce *Rizika → Postup*.

## Důsledky

- Bez migrace a bez API. Nativní `title` nevyžaduje další knihovnu; na dotykových zařízeních je slovníček v Postupu.
