# ADR-209: Témata bezpečnostního povědomí podle přílohy vyhlášky

Stav: **přijato** (v1.118.0) – navazuje na modul Povědomí a školení (§ 10 vyhl. 409, § 5 vyhl. 410).

## Kontext

Příloha č. 6 vyhlášky 409/2025 Sb. a příloha č. 3 vyhlášky 410/2025 Sb. (stejný výčet a) až y)) stanoví témata,
která má rozvoj bezpečnostního povědomí pokrýt. Modul nabízel jen deset vlastních návrhů témat a nikde
neukazoval, která povinná témata plán nepokrývá. Revize dokumentace ukázala, že plán pokrýval 5 z 25 témat.

## Rozhodnutí

1. Výčet je data `ANNEX_TOPICS` (`shared/awareness.ts`, text z e-Sbírky – úřední dílo). Ve formuláři kurzu se
   nabízí jako „a) Techniky zabezpečení zařízení“ … před vlastními návrhy.
2. Pokrytí jen `annexTopicCoverage` (při čtení, nepersistovat): téma je pokryté, když ho obsahuje **aktivní** kurz;
   páruje se podle textu bez písmene, velikosti písmen a diakritiky. Témata se dál ukládají jako text v kurzu.
3. `GET /api/awareness/annex-topics` vrací pokrytí za společnosti v rozsahu s českým profilem (409 / 410);
   jiné profily `applies: false`.
4. Povinnost `awareness_topics` (jedna položka za společnost s aspoň jedním aktivním kurzem a českým profilem),
   odkaz na záložku Povědomí a školení → Témata podle vyhlášky.

## Důsledky

- Kurz, který téma popisuje jinými slovy, se za pokrytí nepočítá – téma je třeba vybrat z výčtu.
- Novela přílohy = úprava `ANNEX_TOPICS`; uložená témata kurzů se nemění.
