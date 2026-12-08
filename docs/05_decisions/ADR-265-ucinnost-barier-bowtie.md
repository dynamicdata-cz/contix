# ADR-265: Bariéry ze schopností a účinnost bariér v bow-tie

Stav: **přijato** (v1.178.0). Navazuje na ADR-256 (bow-tie), ADR-114 (scénáře z dat), ADR-243 (TscopiX) a ADR-259.

## Kontext

Bow-tie ukazoval jen navázaná opatření a akce plánu a nic neříkal o tom, zda bariéry fungují. CONTIX přitom zná
profil schopností obrany, výsledky testů opatření (assurance) a nálezy testů zabezpečení (vlastní sondy i TscopiX),
které lze k opatření přiřadit.

## Rozhodnutí

1. **Bariéry ze schopností**: schopnosti šablon scénářů navázaných na riziko (přijaté / navázané návrhy); u oblasti
   Modelu prostředí šablony oblasti, u strategického rizika všechny. Výchozí strana: detekce a zálohy a obnova
   zmírňující, ostatní preventivní (`BOWTIE_CAPABILITY_SIDE`). Uživatel stranu změní nebo schopnost skryje; klíč
   v uložení je `cap:<klíč>` (validace: uuid nebo známá schopnost).
2. **Účinnost** `effective | partial | ineffective | unknown` s doklady (klíč textu, parametry, datum, odkaz):
   - opatření: poslední dokončený test s výsledkem (`effective` → účinné, `effective_with_exceptions` → částečně,
     `ineffective` → neúčinné) má přednost před hodnocením účinnosti opatření; otevřený nález testu zabezpečení
     s vazbou na opatření: kritický → neúčinné, vysoký → nejvýš částečně (bez jiného dokladu částečně),
   - schopnost: stav z profilu schopností; otevřený kritický / vysoký nález testu zabezpečení na aktivech rizika
     sníží *účinnou* správu zranitelností, hardening, firewall a segmentaci na částečnou (test vyvrací deklaraci),
   - akce plánu: neověřena.
3. Výpočet je čistá funkce ve sdíleném balíčku (`controlBarrierEffectiveness`, `capabilityBarrierEffectiveness`),
   data skládá API při čtení diagramu – nic se neukládá.

## Důsledky

- Bez migrace. Čtení bow-tie s bariérami ze schopností změří profil schopností společnosti (stejně jako stránka
  scénářů) – diagram se načítá o něco déle.
- Účinnost je informace pro vlastníka a vedení; hodnocení rizika se automaticky nemění.
