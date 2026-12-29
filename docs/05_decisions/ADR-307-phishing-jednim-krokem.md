# ADR-307: Phishing jedním krokem a zpětná vazba zaměstnancům

Stav: **přijato** (v1.235.0). Navazuje na hlášení phishingu (ADR-052) a IOC (ADR-054).

## Kontext

Z nahlášeného phishingu šly IOC převzít a prohledat jednotlivě. Analytik musel vybrat kandidáty, založit je
a každý zvlášť prohledat. Zaměstnanec, který e-mail nahlásil, se nedozvěděl, k čemu hlášení posloužilo – a bez
zpětné vazby hlásí méně.

## Rozhodnutí

1. **`POST /api/soc/alerts/:id/phishing-sweep`** (soc:write, jen zdroj phishing): všechny kandidáty `iocCandidatesOf`
   (interní IP vynechá u blokace) založí nebo obnoví jako IOC s vazbou na alert, prohledá je `huntIoc` za zvolený počet
   dní a souhrn (počet IOC, nové, nálezy, stroje, chyby) zapíše do `sample.sweep` a poznámky alertu. Hledání běží
   nejvýš 8 s (`runWithin`), pak na pozadí; opakování nevytvoří duplicity.
2. **Hlásící:** `sample.reporters` (id uživatelů, kteří kampaň nahlásili; nově i u opakovaných hlášení).
3. **`POST /api/soc/alerts/:id/phishing-feedback`** – verdikt (phishing / nevyžádaná pošta / legitimní) a text do
   `sample.feedback`.
4. **`GET /api/soc/phishing/mine`** (incidents:report) – vlastní hlášení s výsledkem bez technických detailů (kolik
   adres bylo zablokováno, zda se něco našlo, verdikt a text).
5. **UI:** karta v detailu alertu SOC, „Vaše hlášení“ pod formulářem Nahlásit phishing.

## Důsledky

- Bez migrace (vše v `sample` alertu). Hlášení z doby před v1.235 mají jako hlásícího jen zakladatele alertu.
