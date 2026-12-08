# ADR-259: Model prostředí – návrh stromu rizik

Stav: **přijato** (v1.172.0). Navazuje na ADR-114 (scénáře z dat), ADR-253 (hierarchie rizik), ADR-255 (návrh
z větve) a ADR-258 (firewall a detekce).

## Kontext

Zákazník popisuje prostředí obranou (firewall, segmentace, SIEM, EDR…) a chce z něj „efektivně modelovat rizika“ –
dostat strom rizik, který ověří a upraví. CONTIX už měl profil schopností a scénáře šablona × primární aktivum,
ale výsledkem byly jednotlivé návrhy, ne hierarchie.

## Rozhodnutí

1. **Struktura je pevná a vysvětlitelná**: kořen = jedno strategické kybernetické riziko, pod ním oblasti podle
   druhu útoku (mapa šablona → oblast v `TEMPLATE_AREA`), pod nimi scénáře nad primárními aktivy. Žádné
   generování textu ani AI – stejná data dají stejný strom (`buildModelTree`).
2. **Úrovně**: provozní uzel = vyhodnocení scénáře podle metodiky společnosti (`riskScore`), u existujícího
   rizika jeho hodnocení; oblast a kořen = nejhorší ve větvi jen jako orientace. Nová rizika oblastí a kořene
   vznikají **nehodnocená** – úroveň stanoví vlastník (návrh z větve, ADR-255).
3. **Porovnání**: kořen a oblasti se poznají podle `risks.model_key` (`model:root`, `model:area:<oblast>`,
   unikátní ve společnosti), provozní uzly podle přijatého / navázaného scénáře. Akce: založit, zařadit (jen
   riziko bez nadřazeného a s úrovní provozní), ponechat, jinde (nic se nemění – rozhodnutí člověka má přednost).
   Riziko navázané na víc scénářů se zobrazí jen jednou (v první oblasti).
4. **Přijetí jde přes API rizik** (interní volání `POST/PATCH /api/risks` se stejnými validacemi hierarchie,
   oprávněními a auditem); provozní uzel používá stejnou funkci jako přijetí scénáře. Chyba jednoho uzlu nezastaví
   ostatní – vrátí se ve `skipped`.
5. Uzavřené riziko s klíčem modelu klíč uvolní při novém založení; převod do jiné společnosti klíč maže.

## Důsledky

- Migrace 0163 (`risks.model_key`). Strom se mění se scénáři: po přepočtu z dat se objeví nové uzly k založení,
  přijaté scénáře dostanou podnět k přehodnocení při změně doložených skutečností (ADR-115, ADR-258).
- Revize návrhu pomocí AI (ADR-260) dostane strom jako vstup; nic z ní se nepoužije bez potvrzení.
