# ADR-251: MITRE D3FEND u protiopatření ATT&CK v SOC

Stav: **přijato** (v1.162.0). Navazuje na ADR-236 (protiopatření MITRE → opatření organizace) a ADR-249 (veřejné zdroje).

## Kontext

Pokrytí ATT&CK v SOC ukazuje u techniky protiopatření MITRE (M…) a opatření organizace, která je naplňují (přes
návrh CONTIX protiopatření → ISO 27001). Chybí konkrétní technický pohled „jaké obranné techniky to jsou“ – ten dává
MITRE D3FEND.

D3FEND má dva druhy vazeb na ATT&CK:

1. **výslovně uvedené** v ontologii: protiopatření ATT&CK `d3f:related` technika D3FEND (tabulka na webu
   d3fend.mitre.org/mappings/attack-mitigations);
2. **odvozené** přes digitální artefakty (útočná technika produkuje / používá artefakt, obranná technika ho analyzuje /
   blokuje) – sekce „Inferred Relationships“ na webu. MITRE je počítá dotazy SPARQL, které nezveřejnil; soubor
   s výsledky (`d3fend-full-mappings.csv`) není z prostředí vývoje dostupný a stránky technik ani JSON API nešlo
   strojově načíst (robots).

## Rozhodnutí

1. Převzít jen vazbu 1 (výslovně uvedenou MITRE) z ontologie D3FEND 1.6.0; generátor `infra/scripts/d3fend.py`
   (rdflib) → `packages/shared/src/d3fend.ts`. Taktika techniky se určí z restrikce `d3f:enables` v nadřazených třídách.
2. Vlastní odvozování přes artefakty **neimplementovat**, dokud ho nepůjde ověřit proti oficiálním výsledkům MITRE
   (riziko vlastních, neověřených doporučení vydávaných za D3FEND).
3. Zobrazení: u protiopatření v detailu techniky (SOC → Pokrytí ATT&CK) obranné techniky D3FEND s taktikou a odkazem;
   vazba na opatření organizace vede dál přes protiopatření (ADR-236). Protiopatření bez mapování na ISO se dál
   nezobrazují (M1055 „Do Not Mitigate“, M1056 „Pre-compromise“).
4. Licence MIT – plné znění v přehledu zdrojů dat, odkaz v hlavičce datového souboru.

## Důsledky

- Kontrolní vzorek tabulky webu sedí; web navíc u M1036 uvádí D3-AZET jako „potenciálně související“, v ontologii
  není – nepřebíráme.
- Aktualizace: nová verze ontologie → spustit generátor, zkontrolovat diff a test.
- Možné rozšíření: odvozené vztahy, až budou dostupné oficiální výsledky (soubor mappings) nebo dotazy MITRE.
