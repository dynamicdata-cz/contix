# ADR-316: Srozumitelnější propojení požadavku a opatření

Stav: **přijato** (v1.244.0). Navazuje na odvozenou míru shody z opatření a ruční posouzení požadavku
(prohlášení o aplikovatelnosti / přehled bezpečnostních opatření).

## Kontext

Zpětná vazba z provozu (povinná osoba v nižším režimu, vyhláška 410): uživatel vyplnil u požadavků ruční posouzení
„Splněno“ a způsob plnění, ale opatření N-06 zůstalo „Nezavedeno“ a řádek ukazoval „ručně · z opatření: nesplněno“
a „bez důkazu“. Dokument namapovaný k požadavku nic nezměnil – CONTIX za doklad považoval jen záznamy z Testů
a důkazů. Vztah požadavek ↔ opatření nebyl z obrazovky pochopitelný.

## Rozhodnutí

1. **Platný dokument je doklad.** Dokument ve stavu *platný* (`active`) namapovaný k požadavku
   (`policy_requirements`) nebo k jeho opatření (`policy_controls`) se počítá do dokladů stejně jako záznam
   důkazu (`documentProof.ts`): v řádku SoA (počet + seznam dokumentů), v přehledu Testy a důkazy
   („zavedená opatření bez důkazu“), v průvodci a v nástroji AI. Návrh ani zrušený dokument se nepočítá.
   Dokumenty k požadavku se berou ze společnosti a jejích nadřazených (stejně jako důkazy).
2. **Převzetí ručního posouzení do opatření** (`POST /api/controls/:id/adopt-assessments`, controls:write):
   stav opatření podle ručních posouzení jeho požadavků (`adoptedControlStatus`: vše splněno = zavedeno, vše
   nesplněno = nezavedeno, jinak v procesu), ručně psané způsoby plnění se připíšou do opatření s označením
   požadavku (co už tam je, se nepřidá), chybějící vlastník se doplní, mají-li požadavky jediného odpovědného.
   Ruční posouzení, které pak souhlasí se stavem odvozeným z opatření, se zruší; texty u požadavků zůstanou.
   Jen opatření vlastní společnosti – zděděné skupinové opatření se nemění. Audit `control.assessments_adopted`.
3. V řádku SoA se při nesouladu ukáže věta „Ručně: …, podle opatření: …“ a tlačítko **Převzít do opatření**
   s potvrzením, které popíše, co se změní.

## Důsledky

- Odvozený stav bere v úvahu všechna opatření požadavku včetně skupinových; když jiné opatření zůstává
  nezavedené, ruční posouzení se nezruší (nesoulad trvá a je vidět).
- Migrace se nemění; počty dokladů v přehledech mohou po aktualizaci vzrůst (dříve nezapočtené dokumenty).
