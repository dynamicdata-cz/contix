# ADR-235: Pokrytí MITRE ATT&CK podle pravidel Wazuhu

Stav: **přijato** (v1.145.0) – doplňuje ADR-233.

## Kontext

Matice pokrytí (ADR-233) znala jen alerty, hunty a playbooky. Technika, na kterou existuje pravidlo SIEM, ale za období
nevystřelilo, se ukazovala jako slepé místo – slepých míst bylo víc, než jich ve skutečnosti je.

## Rozhodnutí

1. Pro připojení k Wazuhu s nastaveným API (`wazuhApiReady`), která pokrývají společnosti v rozsahu uživatele, se načtou
   pravidla `GET /rules?status=enabled` po stránkách 500 (nejvýše 20 000).
2. Počítají se jen pravidla s úrovní ≥ `alertMinLevel` připojení (nižší alerty CONTIX nepřebírá, takže by je nikdy
   nezobrazil). Pole `mitre` se čte jako seznam ID i jako objekt s polem `id` (liší se podle verze Wazuhu); dílčí
   technika se počítá k nadřazené.
3. Nový stav buňky `rule` (pořadí `detected` > `rule` > `hunted` > `response` > `gap`); do „pokryto“ se počítá.
4. Výsledek se drží v paměti procesu 30 minut na připojení a minimální úroveň; `refresh=1` načte znovu. Chyba se
   nekešuje a zobrazí se u připojení.

## Neověřeno

- Tvar odpovědi `/rules` (pole `mitre`) proti živému Wazuh manageru – ověřeno jen proti testovacímu serveru a podle
  dokumentace pravidel; proto se čtou oba známé tvary.

## Důsledky

- Bez migrace; pravidla se neukládají do databáze.
- Existence pravidla neznamená, že útok zachytí – nápověda doporučuje ověření testem.
