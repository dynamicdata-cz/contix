# ADR-224: Návrhy seskupení alertů do případu

Stav: **přijato** (v1.135.0) – navazuje na ADR-047 (případy a automatická korelace SOC).

## Kontext

Automatická korelace (ADR-047) spojuje alerty jen podle hostitele a zdrojové IP a jen když je zapnutá.
Útok se ale často projeví na více hostitelích pod jedním účtem nebo s jedním indikátorem (doména, hash),
a analytik takové alerty skládá do případu ručně z fronty.

## Rozhodnutí

1. `GET /api/soc/cases/groupings` (`soc:read`) vrací návrhy skupin z **otevřených alertů bez případu**
   v okně korelace (alespoň 24 h): společný hostitel (agent / aktivum / `sample.host`), uživatel
   (`srcuser` / `dstuser`, bez systémových účtů), aktivní IOC organizace nalezený v alertu, zdrojová IP.
2. Skupina musí mít aspoň 2 alerty; když existuje otevřený případ se stejným klíčem, stačí 1 alert a návrh
   nabízí **Přidat do SOC-n**. Stejná sada alertů se pod jiným klíčem nenabízí dvakrát (pořadí hostitel → uživatel → IOC → IP).
3. Návrh nic nezakládá; analytik (`soc:write`) potvrdí **Založit případ** (stávající `POST /cases`) nebo přidání do případu.
   Eskalace případu na incident zůstává beze změny.
4. Bez AI – čistě pravidla. Karta se zobrazí na záložce Případy jen když jsou nějaké návrhy.
