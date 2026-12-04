# ADR-240: Souhrnné lišty a sbalené filtry v seznamech

Stav: **přijato** (v1.150.0) – navazuje na ADR-237 (lišta Přehled rizik).

## Kontext

Po 1.147 začínala tabulka na Rizicích a Aktivech kolem 500 px, ale Opatření, Incidenty, Zranitelnosti a SOC dál
kolem 650 px (měřeno Playwrightem při 1440 × 900 na testovacích datech; u Zranitelností byla hlavní tabulka
„Všechny zranitelnosti“ až pod celým přehledem). Důvody: dlaždice a grafy nad seznamem, filtry ve dvou až třech
řadách a prázdný blok opakujících se incidentů DORA.

## Rozhodnutí

1. **`SummaryBar`** (`components/summaryBar.tsx`) – jednořádkový souhrn: název (přepínač rozbalení, `aria-expanded`),
   čísla (volitelně tlačítka, která filtrují seznam) a „Zobrazit/Skrýt podrobnosti“. Podrobnosti jsou `children`
   a vykreslí se jen rozbalené. Použito u SOC (`contix.soc.summary`), Zranitelností (`contix.vulns.summary`)
   a Opatření (`contix.controls.summary`); výchozí stav sbalený. Lišta Přehled rizik (ADR-237) zůstává vlastní.
2. **Další filtry** (`useMoreFilters`, `MoreFiltersButton` v `listTools.tsx`) – první řada: hledání, hlavní stav,
   seskupení, tlačítko **Filtry (n)**, zrušení filtrů, počet a uložené pohledy; ostatní kritéria v panelu.
   Volba v `contix.filters.<stránka>`; bez ní je panel otevřený, když je některé jeho kritérium aktivní
   (uložený pohled nebo kliknutí na číslo v liště nesmí filtrovat „neviditelně“).
3. **Incidenty** – blok opakujících se incidentů DORA se vykreslí jen při aspoň jedné skupině.
4. **Opatření ve skupině** – míra shody se vede za každou společnost, proto se lišta Míra shody nezobrazí; místo ní
   `NeedsCompany compact` (kratší text a tlačítka společností v jednom řádku).

## Důsledky

- Podrobné karty Zranitelností (import skenu, plán oprav, potlačení) jsou o jedno kliknutí dál; čísla P1/P2/KEV/po
  termínu v liště vedou rovnou do filtrovaného seznamu.
- E2E: pomocné funkce `expandBar` a `moreFilters`; nový test lišt a filtrů.
