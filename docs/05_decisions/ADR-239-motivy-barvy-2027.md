# ADR-239: Barevné motivy v barvách roku 2027

Stav: **přijato** (v1.149.0) – rozšiřuje motivy vzhledu (ADR-104).

## Kontext

Uživatel chtěl mít ve vzhledu CONTIXu barvy roku 2027: PANTONE 14-4812 Aqua Splash (barva roku 2027 podle Pantone,
vyhlášena 1. 12. 2026) a palety, které dodal sám (WGSN/Coloro Luminous Blue, Dulux Soulful Sage, PPG Country Soil,
Benjamin Moore Webster Green a doplňkové odstíny).

## Rozhodnutí

1. Čtyři nové motivy (`html[data-theme]`, stejný mechanismus jako Petrolej a Noc). Každý přepisuje jen škály
   `brand-*` a `slate-*`; stavové barvy (červená, oranžová, zelená) se nemění, protože nesou význam.

   | Motiv | Barva vzorníku → krok škály | Neutrální tóny |
   |---|---|---|
   | `aqua` Aqua 2027 | PANTONE 14-4812 TCX Aqua Splash #85CED1 → brand-300 | Cloud Dancer #F0EFEA → slate-100, antracit RAL 7016 #383E42 → slate-800 |
   | `sage` Šalvěj | Dulux Soulful Sage 12GY 39/101 #A3A793 → brand-400 | Chiffon White #F2EFE9 → slate-100, Country Soil PPG15-30 #9E9388 → slate-400 |
   | `gallery` Galerie | Coloro Luminous Blue 125-28-38 #1C3D86 → brand-800 | slonová kost RAL 1015 #E6D6B8 → slate-200, Clay 014-60-13 #B59482 → slate-400 |
   | `webster` Webster | Benjamin Moore Webster Green HC-130 #64806C → brand-500 | Glacier White OC-37 #F4F3EE → slate-100, Cape May Cobblestone 1474 #ABA79E → slate-400 |

2. Ostatní kroky jsou dopočtené v OKLCH (odstín barvy vzorníku, světlost podle kroku). Kontrast ověřený výpočtem
   (WCAG 2.x relativní jas):

   | Motiv | brand-600 / bílá | brand-700 / bílá | slate-500 / slate-50 | slate-900 / slate-50 |
   |---|---|---|---|---|
   | aqua | 5,49 | 7,45 | 4,83 | 15,69 |
   | sage | 5,66 | 7,74 | 4,76 | 15,49 |
   | gallery | 5,86 | 7,90 | 4,84 | 15,79 |
   | webster | 5,59 | 7,60 | 4,82 | 15,70 |

   Aqua Splash a Sage jsou světlé (bílý text na Aqua Splash má kontrast 1,79 : 1), proto nesou plochy, výběr
   a zvýraznění; tlačítka používají tmavší krok stejného odstínu.
3. Tmavý režim přepisuje škály až po motivech (pořadí v `styles.css`), takže funguje se všemi motivy beze změn.

## Důsledky a omezení

- Ověřený je jen kód a název barvy roku Pantone (14-4812 Aqua Splash). HEX hodnoty vzorníků jsou obrazovkové
  přiblížení, ne oficiální hodnoty výrobců; ostatní kódy a HEX jsou převzaté od uživatele a samostatně ověřené nejsou.
- Doplňkové akcenty palet (terakota PANTONE 16-1333, Energy Orange, Wild Aster) do motivů nejsou: škály `brand`
  a `slate` mají jen jeden odstín akcentu a oranžová by se pletla se stavovou barvou.

## Doplnění v1.149.1

V 1.149.0 se motivy lišily jen škálou `brand` a jemným nádechem `slate`; uživatel je v praxi nerozeznal (v tmavém
režimu přepisovala společná tmavá škála všechny stejně). Proto:

- `.app-sidebar` každého motivu má vlastní tmavý podklad (stejně jako Noc, lokálně přepsané proměnné): aqua #383E42
  (antracit RAL 7016) s aktivní položkou #85CED1 (kontrast 6,07 : 1), sage a webster tmavý odstín motivu (L 0,31 v OKLCH),
  gallery #1C3D86. Text panelu (slate-600) má s podkladem kontrast 6,4–8,3 : 1.
- `[data-mode="dark"][data-theme=…]` přepisuje tmavou škálu `slate` stejnou světlostí jako výchozí tmavý režim, ale
  s odstínem motivu (slate-500 na slate-50 6,5 : 1); panel v tmavém režimu splyne s povrchem.
