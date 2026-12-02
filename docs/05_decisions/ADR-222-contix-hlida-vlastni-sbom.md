# ADR-222: CONTIX hlídá vlastní SBOM

Stav: **přijato** (v1.133.0) – navazuje na ADR-145 (SBOM CONTIXu) a ADR-221 (alert z kontroly SBOM).

## Kontext

CONTIX umí vydat vlastní SBOM (Administrace → Provoz), ale zranitelnosti svých knihoven sám nesledoval.
Provozovatel se o zranitelné závislosti CONTIXu dozvěděl jen z vydání nové verze.

## Rozhodnutí

1. `ensureSelfProduct` (plánovač, každý běh; levné – bez nové verze jen čte nastavení) založí v kořenové
   společnosti produkt `CONTIX` (kód CONTIX, role distributor, `monitor_only = true`) a při změně `CONTIX_VERSION`
   nahradí jeho komponenty SBOM z bun.lock a spustí párování.
2. `monitor_only`: mezery produktu jen ke zranitelnostem (žádné povinnosti CRA); role není výrobce, takže
   KEV nezakládá hlášení CRA – jen alert SOC podle ADR-221.
3. Nastavení `cra.selfMonitor` (výchozí zapnuto). Smazání produktu sledování vypne, aby ho plánovač nezaložil znovu.
   Zapnout / vypnout / obnovit může správce (`admin:settings`).
4. Párování potřebuje ekosystém npm v databázi OSV; karta upozorní, když chybí (stahování npm je velké – zapíná
   se vědomě).

## Další krok

Rozšíření na produkty z jiných zdrojů (Harbor, adresa SBOM) založené automaticky – mimo tuto verzi.
