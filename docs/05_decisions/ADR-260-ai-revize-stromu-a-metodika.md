# ADR-260: Kontrola návrhu stromu rizik s AI a metodika řízení rizik ve zprávě

Stav: **přijato** (v1.173.0). Navazuje na ADR-163 (plán oprav nálezů s AI), ADR-253, ADR-255, ADR-257 až ADR-259.

## Kontext

Zákazník chce strom rizik z modelu prostředí „verifikovat po úpravě s AI“. Zároveň má zpráva o hodnocení rizik
popisovat metodiku – dosud jen stupnice a kritéria, ne hierarchii, podněty, KRI, bow-tie a model prostředí.

## Rozhodnutí

1. **AI jen upozorňuje.** Vstup = profil schopností a strom; uzly mají zkratky N1…, aktiva A1… (stejně jako plán
   oprav nálezů, ADR-163). Názvy existujících rizik se neposílají – název uzlu se poskládá z šablony a pseudonymu.
   Výstup JSON se ověří: druh z pevného číselníku, odkaz jen na existující uzel (jinak se upozornění zahodí –
   ochrana proti vymyšleným uzlům), nejvýš 20 položek / 800 znaků. Nic se nezakládá ani nemění.
2. Poslední kontrola se ukládá za společnost (`app_settings`, klíč `risks.modelReview.<id>`), spuštění je
   v auditní stopě (model, počet uzlů a upozornění). Vyžaduje oprávnění `ai:use` ve společnosti.
3. **Metodika ve zprávě**: nová verze zprávy zmrazí fakta `management` (počty podle úrovně řízení, zařazená rizika,
   ukazatele a jejich překročení, rizika s bow-tie, uzly modelu) a kapitola 1 je vypíše s popisem postupů.
   Verze bez těchto faktů (vytvořené dříve) se vykreslí beze změny – schválený dokument se zpětně nemění.

## Důsledky

- Bez migrace. Text metodiky je pevný (popisuje chování CONTIXu); vlastní metodika organizace se dál doplňuje
  ve vstupech zprávy a v importované metodice hodnocení.
