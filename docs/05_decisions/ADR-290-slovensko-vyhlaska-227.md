# ADR-290: Slovensko – vyhláška NBÚ 227/2025 jako dodávaný balíček knihovny

Stav: **přijato** (v1.214.0, fáze 1). Navazuje na [ADR-079](ADR-079-framework-library.md) (knihovna rámců), [ADR-080](ADR-080-regulatory-profile.md) (regulatorní profil) a [ADR-082](ADR-082-country-packs.md) (balíčky států).

## Kontext

Balíček `sk` znal jen zákon č. 69/2018 Z. z., hlášení podle § 24 a obecný rámec NIS2 + 2024/2690. Co slovenský prevádzkovateľ základnej služby skutečně musí, stanoví prováděcí předpisy NBÚ:

| Předpis | Účinnost | Obsah |
|---|---|---|
| vyhl. 227/2025 Z. z. o bezpečnostných opatreniach | 1. 9. 2025 (ruší 362/2018) | § 4 obsah bezpečnostní dokumentace, § 5 řízení rizik vč. analýzy funkčního vlivu (RTO, RPO), § 6 evidence aktiv, § 7 smlouvy s třetími stranami; příloha 1 – 151 opatření v oblastech § 20 odst. 2 písm. a)–q) s relevancí IKT / OT × PZS / PKZS; příloha 2 – klasifikační schéma |
| vyhl. 226/2025 Z. z. o hláseniach | 1. 9. 2025 | prahy závažného narušení fungování, náležitosti hlášení podle § 24 odst. 3, hlášení hrozeb, odvrácených událostí a zranitelností |
| vyhl. 493/2022 Z. z. o audite ve znění 212/2026 | 1. 9. 2026 | žádost o audit, časový rozsah, periodicita auditu a samohodnocení, zpráva o samohodnocení |

ADR-079 a ADR-082 předpokládají, že plná znění národních předpisů se dodají jako **soubory knihovny**, ne jako vestavěný kód.

## Rozhodnutí

1. **Dodávané balíčky rámců** (`modules/frameworks/bundled.ts`, soubory v `modules/frameworks/packs/`): seznam `BUNDLED`, API `GET /frameworks/bundled` (přehled s nainstalovanou verzí) a `POST /frameworks/bundled/:key` (`mode` preview / commit, `replace`). Instalace jde stejnou cestou jako import souboru (`packFromNative` → `validatePack` → `compareWithLibrary` → `commitPack`), rámec je pak běžný vlastní rámec `x-<klíč>` a jde smazat, exportovat i nahradit souborem. „Aktuální“ = `version` balíčku v knihovně se shoduje s dodávaným.
2. **Rámec `sk227`** – 190 požadavků:
   - § 4–7 (39 požadavků, citace `§ X ods. Y písm. z)`),
   - příloha 1 (151 položek, citace `Príl. 1 pol. N`, oddíl = písmeno § 20 odst. 2 zákona),
   - `level` = relevance z přílohy 1 („IKT: PZS áno, PKZS áno | OT: PZS –, PKZS áno“),
   - `mappings` na `cz409:*`, `cz410:*`, `iso27001:*`; všechna ID existují (hlídá unit test), síla vazby (obsahově zhodné / čiastočné) je ve `guidance`. Mapování je odborný odhad, ne úřední převodník.
   - Text převzatý z úředního PDF přílohy (slov-lex.sk) strojovým čtením tabulky a § 4–7 z PDF vyhlášky; kontrola: 151 položek, čtyři příznaky relevance u každé.
   - Oblast § 20 odst. 2 písm. r) (certifikované produkty IKT) příloha 1 neobsahuje – uživatel ji v SoA doplní vlastním opatřením.
3. **Balíček profilu `sk`**: úrovně `higher` = prevádzkovateľ kritickej základnej služby (§ 18), `lower` = prevádzkovateľ základnej služby (§ 17), `none`. Dříve existovala jen `higher` („PZS“) – u existujících slovenských společností je potřeba úroveň zkontrolovat (CHANGELOG). Nové pole `recommendedFrameworks` (`["x-sk227"]`) – profil upozorní, když doporučený rámec není nainstalovaný nebo zvolený jako hlavní. `reportingRef` doplněn o vyhl. 226/2025, `asOf` 2026-12.

## Fáze

1. (1.214.0) Dodávané balíčky, rámec `sk227`, úrovně PKZS / PZS v profilu.
2. Prostředí IKT / OT (a vrstva OT 0–5) u aktiv a systémů (§ 4 odst. 1 písm. d) vyhl. 227 – určení kategorie je povinnou součástí dokumentace), filtrování SoA podle úrovně × prostředí; varianta SK klasifikace incidentu podle přílohy 1 vyhl. 226/2025 (výpadek PKZS > 30 min, PZS > 60 min; omezení PKZS > 60 min, PZS > 180 min; > 25 000 osob; > 0,1 % HDP; > 250 000 € jednomu uživateli; > 100 zraněných nebo úmrtí; neoprávněný přístup s potenciálem těchto následků; dopad na jiného PKZS; významný incident podle 2024/2690) a lhůty § 24 odst. 3 (24 h; 72 h, u důvěryhodných služeb 24 h; 1 měsíc od oznámení; aktualizovaná zpráva 30 dní).
3. Plán auditů a samohodnocení podle vyhl. 493/2022 ve znění 212/2026: PKZS audit do konce 3. kalendářního roku po roce ukončení posledního, PZS se samohodnocením každé 2 roky a audit do konce 5. roku, mimořádný audit do 6 měsíců od významné změny, zpráva NBÚ do 30 dnů (§ 29 odst. 5 zákona); lhůta uchování záznamů „do ukončení následujícího auditu nebo samohodnocení“ (položky 26, 28, 34, 43, 63, 80); šablona struktury slovenské bezpečnostní dokumentace podle § 4.

## Neověřeno

- Vzor bezpečnostní dokumentace a vzor smlouvy podle § 7 odst. 3 vyhl. 227 a bezpečnostní metodika NBÚ (§ 5 odst. 1 písm. c) – zveřejňuje NBÚ, nestaženo.
- Konsolidované znění zákona 69/2018 použito ve verzi účinné od 1. 1. 2026.
- Sektorová bezpečnostní opatření (§ 3 odst. 1 písm. b) vyhl. 227, např. vyhl. 111/2026 pro dopravu) – mimo rozsah.

## Doplnění v1.222.0 – rámec napevno

Na základě zkušenosti z provozu: volitelný hlavní rámec u Slovenska (výchozí NIS2, 227/2025 jen po ruční instalaci a výběru) působil nelogicky vedle českého profilu, kde je vyhláška daná režimem.

- Úrovně `higher` / `lower` balíčku `sk` mají `primary: "x-sk227"` a `fallback: "nis2"`. `profileOf` vrací vyhlášku napevno, je-li v registru, jinak náhradní NIS2. `primaryFramework` se u úrovně s `fallback` nepoužije (`hasFixedPrimary`).
- `ensureBundledForProfiles` (`modules/frameworks/bundled.ts`) doinstaluje chybějící dodávaný balíček, který profil některé společnosti potřebuje. Volá se při startu API a po změně balíčku nebo úrovně (společnosti, nastavení organizace). Nic nepřepisuje a smazaný balíček se při dalším uložení profilu nebo startu vrátí, protože je rámcem napevno.
- `recommendedFrameworks` zůstává jen jako informace pro přehled dodávaných balíčků.
