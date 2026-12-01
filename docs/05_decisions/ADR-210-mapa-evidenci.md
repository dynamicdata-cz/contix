# ADR-210: Mapa evidencí v CONTIXu

Stav: **přijato** (v1.119.0) – navazuje na ADR-207 a dokument EVD-00 konsolidované dokumentace 409.

## Kontext

Konsolidovaná dokumentace nahrazuje evidenční listy dokumentem „Mapa evidencí“ (EVD-00): každá povinná evidence
se vede v modulu CONTIXu. Auditor i manažer KB ale potřebují vidět i **stav** – zda evidence existuje, kolik má
záznamů a kdy se naposledy změnila – a mít ho k dispozici k tisku.

## Rozhodnutí

1. Katalog `EVIDENCE_MAP` (`shared/evidenceMap.ts`): 26 evidencí (klíč, název, právní vazba, kde se vede, odkaz,
   modul, nejdelší přijatelné stáří `maxAgeMonths`). Pořadí a obsah odpovídá EVD-00.
2. `evidenceMap()` (`isms/evidenceMap.ts`) počítá pro společnosti v rozsahu počet záznamů a poslední změnu pevnými
   dotazy (bez vstupu uživatele kromě seznamu společností); výjimky přes `loadExceptions`. Nepersistuje se.
3. Stav jen `evidenceState`: modul vypnutý / prázdná / neaktualizovaná (starší než `maxAgeMonths`) / vedená.
4. `GET /api/isms/evidence-map` (+ `.html` k tisku, `.docx` přes `htmlToDocx`, export do auditního logu);
   stránka Řízení ISMS → Mapa evidencí.

## Důsledky

- Nová povinná evidence = položka `EVIDENCE_KEYS` + `EVIDENCE_MAP` + dotaz v `QUERIES` + test.
- „Neaktualizovaná“ je upozornění, ne nesplnění – některé evidence se legitimně nemění (např. bez incidentů).
