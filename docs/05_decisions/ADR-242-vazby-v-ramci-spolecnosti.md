# ADR-242: Vazby jen v rámci společnosti

Stav: **přijato** (v1.152.0) – navazuje na ADR-241 a ADR-085 (sdílená aktiva holdingu).

## Kontext

Každá společnost skupiny je samostatná povinná osoba. Směrnice (`err.policies.linkCompany*`) a audity (filtr podle
oprávnění) vazby na záznamy jiné společnosti hlídaly, ale `POST`/`PATCH` rizika, opatření, dodavatele, incidentu
a nastavení aktiv procesu ukládaly seznam ID bez kontroly. Kdo měl zápis ve dvou společnostech (typicky správce
skupiny), mohl omylem navázat riziko dcery A na opatření nebo proces dcery B.

## Rozhodnutí

- `assertLinkableAll(db, c, druh, ids, companyId)` v `links/single.ts` – jedním dotazem na druh ověří všechna ID:
  proces, riziko, opatření a dodavatel musí patřit společnosti záznamu; aktivum smí patřit jí, nadřazené společnosti
  (`ancestorsOf`) nebo být s ní sdílené (`asset_companies`). Jinak 404 a záznam se nezaloží ani nezmění.
- Použito v: riziko (POST, PATCH: aktiva, procesy, opatření), opatření (POST, PATCH: aktiva), dodavatel (POST,
  PATCH: aktiva, procesy, rizika), proces (PUT aktiv, kroky), incident (POST, PATCH: všech pět druhů).
- `assertLinkable` (vazby po jedné) používá stejné pravidlo pro aktiva; dřív povoloval i aktivum, které uživatel jen
  vidí v souhrnném pohledu skupiny (sourozenecká společnost), což byla mezera.

## Ověření

API test „vazby jen v rámci společnosti“ (dvě dceřiné společnosti: cizí aktivum, proces, opatření, riziko
a dodavatel odmítnuty; sdílené aktivum a aktivum mateřské společnosti povoleny; incident). Automatická kontrola
v prohlížeči: incident, směrnice a plán kontinuity jsou vidět z obou stran vazby.
