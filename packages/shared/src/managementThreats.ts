/* ============================================================
 * Vzorové katalogy hrozeb a slabých míst pro další systémy řízení (v1.167, ADR-254):
 * kvalita (ISO 9001), životní prostředí (ISO 14001), BOZP (ISO 45001), hospodaření s energií (ISO 50001).
 * Vlastní formulace CONTIX z běžné praxe integrovaných systémů řízení – nejde o text norem ISO (ty jsou
 * placené a nepřebírají se). Doplňují se do katalogu na pokyn, idempotentně podle kódu.
 * ============================================================ */
import { z } from "zod";

export const MS_CATALOG_SETS = ["qms", "ems", "ohs", "enms"] as const;
export type MsCatalogSet = (typeof MS_CATALOG_SETS)[number];
export const MsCatalogImportInput = z.object({ sets: z.array(z.enum(MS_CATALOG_SETS)).min(1) });
export type MsCatalogImportInput = z.input<typeof MsCatalogImportInput>;
export interface MsCatalogImportDto {
  added: number;
  existing: number;
}
export const MS_CATALOG_SOURCE = "CONTIX – vzorový katalog systémů řízení";

interface Item {
  code: string;
  name: string;
  category: string;
  description: string;
}
type MsSet = { prefix: string; threats: Item[]; weaknesses: Item[] };

const q = (code: string, name: string, category: string, description: string): Item => ({ code, name, category, description });

export const MS_CATALOG: Record<MsCatalogSet, MsSet> = {
  qms: {
    prefix: "QMS",
    threats: [
      q("QMS-H01", "Neshodný výrobek nebo služba dodaná zákazníkovi", "Kvalita – výstup", "Výrobek nebo služba nesplní požadavky zákazníka či specifikaci a projde až k zákazníkovi (reklamace, penále, ztráta důvěry)."),
      q("QMS-H02", "Nesprávně převzaté požadavky zákazníka", "Kvalita – obchod", "Požadavky z poptávky, objednávky nebo změny se do výroby či realizace přenesou neúplně nebo chybně."),
      q("QMS-H03", "Chyba měření – nevhodné, poškozené nebo nekalibrované měřidlo", "Kvalita – metrologie", "Rozhodnutí o shodě vychází z měření, které není správné nebo prokazatelné."),
      q("QMS-H04", "Neshodný materiál nebo komponenta od dodavatele", "Kvalita – dodavatelé", "Vstupní materiál nesplní specifikaci a projde do procesu."),
      q("QMS-H05", "Nedodržení termínu dodání zákazníkovi", "Kvalita – plánování", "Zpoždění výroby, logistiky nebo kooperace vede k pozdní dodávce."),
      q("QMS-H06", "Výpadek klíčového dodavatele nebo kooperanta", "Kvalita – dodavatelé", "Dodavatel bez náhrady přestane dodávat (kapacita, insolvence, havárie)."),
      q("QMS-H07", "Ztráta know-how při odchodu nebo nepřítomnosti klíčového pracovníka", "Kvalita – lidé", "Znalosti potřebné pro shodu výrobku nebo chod procesu nejsou sdílené ani zastupitelné."),
      q("QMS-H08", "Práce podle neplatné nebo neaktuální dokumentace", "Kvalita – dokumentace", "Na pracovišti se používá stará verze výkresu, postupu nebo kontrolního plánu."),
      q("QMS-H09", "Neúčinné nápravné opatření – opakování neshody", "Kvalita – zlepšování", "Příčina neshody není odstraněna a neshoda se opakuje."),
      q("QMS-H10", "Poškození nebo záměna výrobku při skladování a expedici", "Kvalita – logistika", "Výrobek se poškodí, zamění nebo chybně označí po výrobě."),
      q("QMS-H11", "Ztráta klíčového zákazníka", "Kvalita – kontext", "Odchod zákazníka kvůli kvalitě, ceně, termínům nebo změně jeho vlastníka."),
      q("QMS-H12", "Nesplnění požadavků certifikačního nebo zákaznického auditu", "Kvalita – shoda", "Závažná neshoda ohrozí certifikaci nebo status schváleného dodavatele."),
    ],
    weaknesses: [
      q("QMS-Z01", "Chybí matice zastupitelnosti a kvalifikace", "Kvalita – lidé", "Není určeno, kdo koho zastoupí a kdo je pro operaci způsobilý."),
      q("QMS-Z02", "Měřidla bez evidence kalibrace a náhrad", "Kvalita – metrologie", "Chybí seznam měřidel, lhůty kalibrace a náhradní měřidla."),
      q("QMS-Z03", "Chybí uvolnění procesu (první kus) a pracovní instrukce", "Kvalita – výroba", "Seřízení a kontrola nejsou popsané ani prokazatelné."),
      q("QMS-Z04", "Jediný dodavatel nebo kooperant bez náhrady", "Kvalita – dodavatelé", "Pro kritickou položku není schválený druhý zdroj."),
      q("QMS-Z05", "Řízení dokumentace bez přehledu platných verzí", "Kvalita – dokumentace", "Není jasné, která verze dokumentu platí a kdo ji schválil."),
      q("QMS-Z06", "Neevidované poznatky a zkušenosti (lessons learned)", "Kvalita – zlepšování", "Poučení z neshod a reklamací se nikam neukládá."),
    ],
  },
  ems: {
    prefix: "ENV",
    threats: [
      q("ENV-H01", "Únik nebezpečné látky do půdy, vody nebo kanalizace", "Životní prostředí – havárie", "Únik chemikálie, oleje nebo pohonných hmot při skladování, manipulaci či poruše."),
      q("ENV-H02", "Překročení emisních nebo vypouštěcích limitů", "Životní prostředí – emise", "Emise do ovzduší nebo odpadní vody nad limit povolení."),
      q("ENV-H03", "Nesprávné nakládání s odpady", "Životní prostředí – odpady", "Chybné třídění, skladování, evidence nebo předání odpadu neoprávněné osobě."),
      q("ENV-H04", "Požár nebo výbuch s dopadem na okolí", "Životní prostředí – havárie", "Havárie s únikem zplodin, hasebních vod nebo nebezpečných látek."),
      q("ENV-H05", "Nesplnění povinnosti podle právních předpisů a povolení", "Životní prostředí – legislativa", "Zmeškaná lhůta hlášení, měření, revize nebo změna předpisu bez reakce."),
      q("ENV-H06", "Extrémní počasí – povodeň, sucho, vichřice", "Životní prostředí – klima", "Dopad změny klimatu na provoz, areál nebo dodávky (voda, přístup, škody)."),
      q("ENV-H07", "Nadměrná spotřeba vody nebo surovin", "Životní prostředí – zdroje", "Plýtvání zdroji zvyšuje náklady i dopad na životní prostředí."),
      q("ENV-H08", "Stížnost okolí – hluk, prach, zápach", "Životní prostředí – okolí", "Obtěžování sousedů vede ke stížnostem, kontrole nebo omezení provozu."),
      q("ENV-H09", "Kontaminace z dodavatelského nebo smluvního provozu", "Životní prostředí – dodavatelé", "Externí firma v areálu nebo kooperant způsobí znečištění."),
      q("ENV-H10", "Ekologická zátěž nebo kontaminace z minulosti", "Životní prostředí – areál", "Stará zátěž v areálu vyžaduje sanaci nebo omezí využití."),
    ],
    weaknesses: [
      q("ENV-Z01", "Chybí havarijní plán a sorpční prostředky", "Životní prostředí – havárie", "Není připravený postup ani vybavení pro zachycení úniku."),
      q("ENV-Z02", "Nevyhovující skladování chemikálií", "Životní prostředí – skladování", "Chybí záchytné vany, značení nebo seznam látek s expirací."),
      q("ENV-Z03", "Registr právních požadavků není aktuální", "Životní prostředí – legislativa", "Povinnosti a lhůty z předpisů a povolení nejsou sledované."),
      q("ENV-Z04", "Odpady bez průběžné evidence", "Životní prostředí – odpady", "Evidence vzniku a předání odpadů se nevede nebo neodpovídá skutečnosti."),
      q("ENV-Z05", "Neurčené environmentální aspekty a jejich významnost", "Životní prostředí – plánování", "Není známo, které činnosti mají významný dopad na životní prostředí."),
    ],
  },
  ohs: {
    prefix: "OHS",
    threats: [
      q("OHS-H01", "Úraz při obsluze stroje nebo zařízení", "BOZP – stroje", "Zachycení, pořezání, rozdrcení nebo zasažení pohyblivou částí stroje."),
      q("OHS-H02", "Pád osoby – z výšky, uklouznutí, zakopnutí", "BOZP – pracoviště", "Pád na rovině nebo z výšky (žebřík, plošina, regál)."),
      q("OHS-H03", "Zasažení elektrickým proudem", "BOZP – elektro", "Kontakt s živou částí při poruše, údržbě nebo neodborném zásahu."),
      q("OHS-H04", "Expozice nebezpečné chemické látce", "BOZP – chemie", "Vdechnutí, poleptání nebo otrava při práci s látkou či při úniku."),
      q("OHS-H05", "Hluk, vibrace nebo prašnost nad limit", "BOZP – rizikové faktory", "Dlouhodobá expozice vede k poškození zdraví nebo nemoci z povolání."),
      q("OHS-H06", "Úraz při manipulaci s břemenem nebo vozíkem", "BOZP – manipulace", "Přetížení, pád břemene, střet s vysokozdvižným vozíkem."),
      q("OHS-H07", "Požár na pracovišti", "BOZP – požár", "Vznik požáru s ohrožením osob a nutností evakuace."),
      q("OHS-H08", "Úraz návštěvy nebo externího pracovníka v areálu", "BOZP – třetí strany", "Osoba bez seznámení s riziky pracoviště se zraní."),
      q("OHS-H09", "Nadměrná psychická nebo fyzická zátěž, únava", "BOZP – organizace práce", "Přesčasy, směnnost nebo tlak na výkon zvyšují riziko chyb a úrazů."),
      q("OHS-H10", "Úraz při práci s tlakovým zařízením nebo technickými plyny", "BOZP – tlaková zařízení", "Roztržení, únik nebo nesprávná manipulace s tlakovou nádobou či lahví."),
    ],
    weaknesses: [
      q("OHS-Z01", "Nedefinované a neoznačené prostory pro používání OOPP", "BOZP – OOPP", "Není určeno, kde a jaké osobní ochranné prostředky jsou povinné."),
      q("OHS-Z02", "Chybějící nebo neaktuální školení BOZP", "BOZP – školení", "Zaměstnanci, návštěvy nebo externí firmy nejsou prokazatelně seznámeni s riziky."),
      q("OHS-Z03", "Chybí nebo je neúčinné ochranné zařízení stroje", "BOZP – stroje", "Kryty, světelné závory nebo nouzové zastavení chybí či jsou obcházeny."),
      q("OHS-Z04", "Vyhledávání a hodnocení rizik BOZP není aktuální", "BOZP – plánování", "Dokumentace rizik neodpovídá současným pracovištím a činnostem."),
      q("OHS-Z05", "Prošlé revize a kontroly vyhrazených zařízení", "BOZP – revize", "Elektro, tlaková, zdvihací nebo plynová zařízení bez platné revize."),
    ],
  },
  enms: {
    prefix: "EN",
    threats: [
      q("EN-H01", "Výpadek dodávky elektrické energie z distribuční sítě", "Energie – elektřina", "Porucha mimo areál; obnovení závisí na distributorovi."),
      q("EN-H02", "Porucha vlastní trafostanice nebo hlavní rozvodny", "Energie – elektřina", "Výpadek napájení celého areálu nebo jeho části do opravy."),
      q("EN-H03", "Výpadek dodávky zemního plynu", "Energie – plyn", "Porucha přípojky, regulace nebo omezení dodávek."),
      q("EN-H04", "Porucha kompresoru nebo rozvodu tlakového vzduchu", "Energie – tlakový vzduch", "Výpadek tlakového vzduchu zastaví navazující stroje."),
      q("EN-H05", "Výpadek dodávky vody", "Energie – voda", "Porucha přípojky nebo vnitřního rozvodu vody."),
      q("EN-H06", "Výrazný nárůst ceny energií", "Energie – trh", "Cena elektřiny nebo plynu výrazně zvýší náklady a ohrozí marži."),
      q("EN-H07", "Ztráty energie v rozvodech a únicích", "Energie – účinnost", "Úniky tlakového vzduchu, tepla nebo neizolované rozvody zvyšují spotřebu."),
      q("EN-H08", "Překročení rezervovaného příkonu nebo kapacity", "Energie – elektřina", "Odběr nad sjednaný příkon vede k sankci nebo odpojení."),
      q("EN-H09", "Nedostupnost technického plynu nebo média pro výrobu", "Energie – média", "Výpadek dodávky média (např. CO₂, dusík) bez dostatečné zásoby."),
      q("EN-H10", "Nesplnění povinnosti energetického auditu nebo hlášení", "Energie – legislativa", "Zmeškaná povinnost podle zákona o hospodaření energií."),
    ],
    weaknesses: [
      q("EN-Z01", "Chybí záložní zdroj napájení pro kritické provozy", "Energie – elektřina", "Bez UPS nebo dieselagregátu pro kritické systémy a procesy."),
      q("EN-Z02", "Spotřeba energie se neměří po významných spotřebičích", "Energie – měření", "Bez podružného měření nelze najít úspory ani odchylky."),
      q("EN-Z03", "Chybí plán údržby energetických zařízení", "Energie – údržba", "Kompresory, kotle a rozvody se opravují až po poruše."),
      q("EN-Z04", "Neurčené významné spotřeby energie a ukazatele", "Energie – plánování", "Nejsou stanoveny významné spotřeby, výchozí stav ani ukazatele energetické náročnosti."),
      q("EN-Z05", "Chybí havarijní postup pro výpadek energií a médií", "Energie – havárie", "Není popsáno, kdo koho kontaktuje a jak se odstaví nebo obnoví provoz."),
    ],
  },
};

export interface MsCatalogRow {
  kind: "threat" | "weakness";
  code: string;
  name: string;
  category: string;
  description: string;
  systems: MsCatalogSet[];
}

/** Položky katalogu pro zvolené systémy řízení. Hrozby mimo informační bezpečnost neohrožují C/I/A. */
export function msCatalogRows(sets: readonly MsCatalogSet[]): MsCatalogRow[] {
  return [...new Set(sets)].flatMap((s) => [
    ...MS_CATALOG[s].threats.map((x) => ({ ...x, kind: "threat" as const, systems: [s] })),
    ...MS_CATALOG[s].weaknesses.map((x) => ({ ...x, kind: "weakness" as const, systems: [s] })),
  ]);
}
