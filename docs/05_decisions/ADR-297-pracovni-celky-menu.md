# ADR-297: Pracovní celky menu

Stav: **přijato** (v1.225.0). Navazuje na menu podle role (ADR-296) a na záložky modulů (`SubNav`, v1.196).

## Kontext

Ani s menu podle role nebylo plné menu (admin, celé menu, „Další“) krátké. Řada položek patřila k jedné práci,
ale stála v menu samostatně: nálezy, zranitelnosti a bezpečnostní testy; audity, SOC 2 a Trust Center; legislativa,
Informační servis NÚKIB, GDPR, AI Act a CRA; dokumenty, směrnice, znalostní báze a vzdělávání; identity a žádosti
o přístup; BIA a cvičení kontinuity; pokrytí předpisu a průběžné monitorování vedle opatření; výjimky vedle rizik.

## Rozhodnutí

1. **Pracovní celek** je jedna položka menu a jeho stránky jsou záložky (`SubNav`) nahoře na každé z nich.
   Rodiny záložek jsou v `components/moduleNav.tsx` (`findingsNav`, `auditNav`, `regulationNav`, `docsNav`,
   `accessNav`, `continuityNav`). Do `controlsNav` přibylo pokrytí předpisu a do záložek rizik výjimky.
2. **Viditelnost záložek:** `SubNavItem` má `module` (jeden nebo víc modulů, stačí kterýkoli) a `perm`
   (stačí kterékoli oprávnění). Podmínky jsou stejné jako u dřívějších samostatných položek. Filtr dělá jen
   `visibleTabs(tabs, me)`, sdílený záložkami i menu. **Oprávnění se nemění.**
3. **Položka celku** (`UnitLink` v `Layout.tsx`):
   - vede na první záložku, kterou uživatel vidí;
   - je aktivní na kterékoli záložce celku;
   - zobrazuje se jen tehdy, když uživatel vidí aspoň jednu záložku;
   - nese odznaky původních položek (varování NÚKIB u Předpisů, žádosti ke schválení u Identit a přístupů).
4. **Stálý klíč celku** je cesta jeho první záložky (`/findings`, `/audits`, `/legislation`, `/docs`,
   `/identity/{-$tab}`, `/bia`, `/risks`, `/controls`). Používají ho profily menu (`NAV_PRIMARY`) a oblíbené.
   Oblíbené z dřívějších samostatných položek se převedou na celek (`FAV_ALIAS`).
5. Výjimky zůstávají samostatnou položkou jen pro uživatele bez přístupu k rizikům (vidí je bez celku Rizika).
   Portál auditora zůstává samostatně pro externí auditory.
6. Adresy stránek se nemění; odkazy, záložky v prohlížeči a rychlé hledání fungují dál.

## Důsledky

- Plné menu má o 15 položek méně; skupiny Dokumentace a Regulace jsou sloučené do „Dokumentace a předpisy“.
- Nová stránka patřící k celku se přidá jako záložka do jeho rodiny v `moduleNav.tsx` s `module`/`perm`
  a stránka musí rodinu vykreslit (`nav={…}` v `PageHeader`) – hlídá to test v `review.test.ts`.
- Pořadí záložek určuje i to, kam vede položka celku. První záložka celku by měla být ta nejčastější.

## Doplněk (v1.225.1)

Kontrola menu všech systémových rolí ukázala dvě položky profilu, které role neuvidí kvůli chybějícímu oprávnění:
architekt neměl `legislation:read` (profil manager má Předpisy) a pověřenec neměl `risks:read` (profil privacy
má Rizika). Oprávnění jsme rolím doplnili. `PERMISSION_UPGRADES` má nově nepovinné `roles`, které omezí
jednorázové doplnění na vyjmenované role. Bez něj by se oprávnění, které má výchozí sada mnoha rolí, vrátilo
i rolím, kterým ho správce záměrně odebral.
