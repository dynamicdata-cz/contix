# ADR-300: Profily menu podle role upravitelné v Administraci

Stav: **přijato** (v1.228.0). Navazuje na menu podle role (ADR-296) a sdílená pravidla menu (ADR-298).

## Kontext

Položky sekce „Pro vaši roli“ byly pro všechny organizace stejné (`NAV_PRIMARY` v kódu). Organizace se liší:
někde správce IT řeší i incidenty a dodavatele, jinde auditor nepotřebuje nálezy. Úprava znamenala novou verzi.

## Rozhodnutí

1. **Úprava pro celou organizaci** (Administrace → Menu podle role, oprávnění `admin:roles`): pro každý profil
   seznam položek v pořadí, přidání z položek menu (`NAV_KEYS`), posun, odebrání, návrat k výchozím.
2. **Uložení** v `app_settings` pod klíčem `nav.profiles` (jen upravené profily). Čtení `getNavProfileOverrides`
   při čtení vyřadí neznámé profily i klíče, které v nové verzi neexistují. API `GET /api/admin/nav-profiles`,
   `PUT /api/admin/nav-profiles/:profile` `{ keys | null }` – kontrola `validateNavProfileKeys` (známé klíče, bez
   opakování, 1–16 položek). Do auditu `nav.profile_updated` / `nav.profile_reset`.
3. **Použití:** `/api/auth/me` vrací `navProfiles` (jen úpravy), web skládá sekci `navPrimaryFor(profiles, overrides)`.
   Úvodní stránka podle role (`NAV_HOME`) se nemění.
4. **Upozornění:** u položky, kterou systémová role profilu neuvidí (`navKeyHiddenFor`, všechny moduly zapnuté),
   stránka napíše, které role ji neuvidí. Uložit to jde – položka se jim prostě neukáže; oprávnění se nemění.

## Důsledky

- Test „každá role vidí svůj profil“ (ADR-298) platí pro výchozí profily; úpravy organizace hlídá upozornění v administraci.
- Popisy profilů v dialogu „Menu podle role“ popisují výchozí obsah.
