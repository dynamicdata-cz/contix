# ADR-314: Otázky analytika u alertu a IOC

Stav: **přijato** (v1.242.0). Navazuje na obohacení přes Cortex a MISP (ADR-073), zdroje hrozeb a hledání IOC
(ADR-054) a povrch útoku (ADR-313).

## Kontext

Analytik L1 dnes musí vědět, který analyzátor Cortexu spustit, a u každého sám posoudit, jestli hodnota opustí
organizaci. Většinu běžných otázek přitom CONTIX umí zodpovědět z dat, která už má.

## Rozhodnutí

1. **Katalog otázek** (`SOC_QUESTIONS`, `packages/shared/src/socQuestions.ts`): škodlivá hodnota, skenování,
   známý malware, co otevře odkaz, kde jinde v logech, technika ATT&CK, co server ukazuje do internetu. Otázka
   se nabídne jen pro odpovídající typ hodnoty (`questionsForType`); otázka na ATT&CK jen u alertu.
2. **Lokální zdroje vždy**: stažené zdroje hrozeb a vlastní IOC (`lookupThreatIntel`), MISP (vlastní instance,
   jen je-li zapnutý dotaz a hodnota projde `enrichGuard`), alerty ve Wazuh Indexeru a v CONTIXu (`huntIoc`,
   7 nebo 30 dní), mapování ATT&CK s počtem souvisejících alertů a lovů, povrch útoku a aktiva. Nic z toho
   neopouští organizaci. Nenastavený zdroj se zobrazí šedě s odkazem na nastavení.
3. **Externí zdroje jen na výslovnou volbu** (`external: true`, oprávnění soc:write): jen povolené analyzátory
   Cortexu, které jménem odpovídají otázce (`questionAnalyzers`), a nikdy při TLP:RED nebo PAP:RED v nastavení
   Cortexu ani pro interní adresu či jméno (`externalBlock`). Spouští se stejnou cestou jako ruční analýza
   (`startEnrichment`, audit `soc.enrichment_run` s otázkou).
4. **Odpověď** je strukturované shrnutí (`questionSummary`) – UI z něj skládá jednu větu – a detail zdrojů.
   Na pokyn se uloží do poznámky alertu (běžná poznámka) nebo IOC (`/soc/questions/ioc-note`, limit 1000 znaků
   se nepřekročí, nic se nezkracuje). Každý dotaz je v auditu (`soc.question_asked`).
5. Seznam analyzátorů (**Analyzovat**) pro pokročilé zůstává beze změny.

## Důsledky

- Žádná migrace, žádné nové tabulky; výsledky Cortexu a MISP se ukládají jako dosud do `soc_enrichments`.
- Verdikt zdrojů hrozeb je hrubý: přesná shoda nebo vlastní IOC k blokaci = škodlivá, shoda jen hostitele URL
  nebo IOC ke sledování = podezřelá. Detail zdrojů je v odpovědi vždy vidět.
- Otázka „Skenuje tahle IP všechny, nebo jen nás?“ je lokálně zodpovězena jen z pohledu vlastních hostů; „všechny“
  umí jen externí GreyNoise.
