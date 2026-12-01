# ADR-216: Co je nového po aktualizaci

Stav: **přijato** (v1.125.0)

## Kontext

Zákazníci dostávají nové verze, ale technický CHANGELOG nečtou – o nových funkcích se nedozví a ptají se.

## Rozhodnutí

1. `WHATS_NEW` (`shared/whatsNew.ts`): krátké texty pro uživatele po verzích (nejnovější první), volitelný
   odkaz na obrazovku. Anglicky přes `EN_LABELS` (test hlídá překlad a pořadí).
2. `users.seen_version` = poslední verze, jejíž novinky uživatel viděl. `/auth/me` vrací `seenVersion`;
   uživatel založený v posledních 24 h dostane aktuální verzi (staré novinky nepotřebuje).
   `POST /auth/me/seen-version` uloží aktuální verzi.
3. `whatsNewSince(seen, current)`: verze > viděná a ≤ aktuální; `null` (uživatel z doby před funkcí) =
   jen nejnovější položka.
4. UI: nenápadný pruh nad obsahem stránky (ne modální okno – nepřekáží práci), „Zobrazit vše“ a „Rozumím“;
   celý přehled kdykoli v nabídce uživatele → Co je nového.

## Důsledky

- Každá verze s viditelnou změnou pro uživatele přidá položku do `WHATS_NEW` (+ anglický text).
