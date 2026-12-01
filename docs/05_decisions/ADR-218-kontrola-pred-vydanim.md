# ADR-218: Kontrola před vydáním a poznámky k vydání

Stav: **přijato** (v1.127.0)

## Kontext

Verze 1.117.0 byla commitnutá dřív, než doběhly e2e testy; chyba v popisku tlačítka se pak projevila červeným
e2e na GitHubu u čtyř verzí po sobě. Poznámky k vydání na GitHubu se navíc kopírovaly z CHANGELOGu ručně.

## Rozhodnutí

1. `bun run verify:release` spustí typy, unit a revizní testy, integrační testy a e2e. Verze se commitne až po
   úspěšném běhu (pravidlo v AGENTS.md).
2. GitHub Actions: `actions/upload-artifact@v6` (Node.js 24).
3. Skript vydání (mimo repozitář) při chybějícím `gh` zkopíruje sekci CHANGELOGu do schránky a otevře stránku
   nového vydání s předvyplněným tagem, názvem i popisem.

## Důsledky

- Kontrola trvá déle (e2e cca 10 minut), ale chyba UI se nedostane do řady vydaných verzí.

## Doplněk v1.131

Kontrola čitelnosti (e2e) prochází světlý a tmavý režim souběžně ve dvou kontextech prohlížeče se stejným
přihlášením – zůstává posledním testem nad daty předchozích testů, trvá zhruba polovinu času.
