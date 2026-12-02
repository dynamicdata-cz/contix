# ADR-230: Důkazy přístupů dodavatele z Wombatu

Stav: **přijato** (v1.140.0) – navazuje na ADR-220 (zdroj SBOM z adresy) a § 3 odst. 5, § 8 vyhl. č. 410/2025 Sb.

## Kontext

Wombat (od 0.16.0) je nástroj IT firem pro vzdálené přístupy k zákazníkům. Pro každého zákazníka vystavuje
`GET {adresa}/api/contix/dukazy?od=&do=` (formát `wombat-contix-v1`, token `wcx_…` jen pro čtení dat jednoho zákazníka,
období nejvýš 400 dní, bez parametrů posledních 30 dní, neplatný token = 401). Zákazník tak má doklad, jak k němu
dodavatel přistupoval – relace, technici, připojení, soubory, rotace hesel, ověřená stopa – a stav kontrol se stabilním ID.

## Rozhodnutí

1. Napojení je **u dodavatele** (`suppliers.wombat_source`: adresa, token jen šifrovaně, TLS / vlastní CA, automatické
   stahování, období 1–400 dní; `wombat_state`: stav posledního stažení). Karta *Důkazy přístupů* na detailu dodavatele.
   Uložení a stažení `suppliers:write`, čtení `suppliers:read`. Jiná adresa = nový zákazník → stav i potvrzení se vynulují.
2. **Stažení** jednou denně (plánovač, jen modul Dodavatelé, jen aktivní dodavatelé) a ručně tlačítkem *Stáhnout teď*.
   Jen GET, přesměrování se nesleduje (token nesmí odejít jinam), odpověď nejvýš 20 MB. Validace Zod jen toho, co CONTIX používá.
3. **Důkaz** (`evidence`, druh záznam, období od–do, popis se souhrnem a otiskem manifestu, soubor s celou odpovědí JSON
   a jejím SHA-256) vzniká **jen při změně obsahu** (manifest, souhrn, kontroly – ne klouzavé období ani čas vygenerování),
   takže denní stahování nezaplaví evidenci.
4. **Mapování ID kontrol** (`WOMBAT_CHECKS`): `410-3-5` → § 3 odst. 5, `410-7-1a` → § 7 odst. 1 a), f), `410-8-2`, `410-8-4` → a), b), d),
   `410-9-2` → § 9 odst. 2 a), b), `410-11-d`; `iso-5-19…iso-5-22`, `iso-8-2` → ISO/IEC 27001:2022 A.5.19–A.5.22, A.8.2.
   Důkaz se připojí k požadavkům a k opatřením společnosti, která je pokrývají, **jen u stavu doloženo / částečně**.
   Neznámé ID se nemapuje a zobrazí se upozornění. Vyhláška 409 zatím není ve Wombatu – doplní se, až ji Wombat pošle.
5. **Stav kontroly je podklad**, ne hodnocení dodavatele – CONTIX ho nikam nepřepisuje (hodnocení rizik dodavatele zůstává na člověku).
6. **Upozornění v Moje práce** (nový druh `supplier_access`): otisk manifestu nový nebo změněný a dosud nepotvrzený
   („Otisk odpovídá příloze smlouvy“ – kdo a kdy se zaznamená), kontroly `nedoloženo`, chyba stažení (např. zneplatněný token).
   Nesoulad IČO zákazníka ve Wombatu a společnosti v CONTIXu se zobrazí jako varování.
