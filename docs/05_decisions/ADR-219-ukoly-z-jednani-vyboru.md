# ADR-219: Úkoly z jednání Výboru

Stav: **přijato** (v1.129.0) – navazuje na ADR-207 a ADR-211.

## Kontext

Body zápisu z jednání Výboru (odpovědnost, termín) byly jen řádky v evidenci. Neměly řešitele ve frontě práce,
připomínky ani historii plnění a na dalším jednání se kontrolovaly ručně.

## Rozhodnutí

1. Každý bod zápisu (`MeetingAction`) má `taskId` – úkol v CONTIXu (`tasks.source_kind = "committee"`,
   `source_id` = záznam jednání). Úkoly zakládá a synchronizuje server po každém uložení jednání (`syncCommitteeTasks`).
2. Zápis je zdroj pravdy pro název a termín. Stav se synchronizuje oběma směry: zaškrtnutý bod → úkol splněn,
   splněný úkol (detail i hromadná změna) → bod zaškrtnut (`onCommitteeTaskStatus`).
3. Odebraný bod → úkol zrušen; smazané jednání → otevřené úkoly zrušeny. `taskId` úkolu jiného zdroje nebo
   duplicitní `taskId` (kopie řádku) se nepřevezme – bod dostane nový úkol.
4. Vlastník úkolu = funkční místo vlastníka jednání; odpovědná osoba z bodu (text) je v popisu úkolu.
5. Povinnosti a kalendář: bod se sledovaným úkolem se nevypisuje jako povinnost Výboru (hlídá ho úkol).
