# Změny (CHANGELOG)

Přehled vydání CONTIXu. Podrobnosti ke každé změně jsou v rozhodnutích [docs/05_decisions](docs/05_decisions/) (ADR).

## 1.246.0

RACI rizik podle typu hrozby (ADR-318). Migrace databáze 0180.

- **Rizika → Matice RACI:** pro každý typ hrozby z katalogu kdo za riziko odpovídá (R), schvaluje (A), koho se ptají (C) a koho informují (I) – v rolích podle zákona č. 264/2025 Sb. (vrcholné vedení, manažer, architekt a auditor KB, garant aktiva, pověřenec GDPR). Kdo role zastává, se bere z funkčních míst. Výchozí rozdělení je návrh k úpravě, ne výklad zákona; správce rizik ho může u každého typu upravit nebo vrátit. Matici jde vytisknout.
- **Karta RACI v detailu rizika:** předvyplněná podle typu hrozby rizika, vlastník rizika je vždy R. Lze ji upravit (vždy právě jedno A) a vrátit podle šablony. Role, kterou nikdo nezastává, je zvýrazněná; v nižším režimu jsou architekt a auditor KB nepovinní.

## 1.245.0

Připravené postupy opravy hardeningu (ADR-317).

- **Tlačítko Postup opravy** u balíčku oprav: pevná šablona CONTIXu (ne generovaná AI) – na co dát pozor, soubor a příkazy pro Linux nebo hodnoty registru a cesta v GPO pro Windows, ověření a návrat. Stáhnout jde postup (.md), úloha Ansible (.yml) pro všechny servery balíčku a pro Windows skript PowerShell (.ps1), který před změnou uloží původní hodnoty. CONTIX nic na serverech nespouští.
- První sada 20 častých kontrol: SSH (přihlášení roota a heslem, počet pokusů, nečinnost, přesměrování), síťové a jaderné parametry (redirects, source route, syncookies, rp_filter, ptrace), auditd, automatické aktualizace; Windows SMBv1, podepisování SMB, LLMNR, WDigest, LM hash, NLA pro RDP, protokolování PowerShellu a uzamčení účtů.
- Změna v ISMS založená z balíčku převezme z šablony riziko změny a postup návratu.
- Texty nápravy používají soubory `/etc/sysctl.d/60-contix-hardening.conf` a `/etc/modprobe.d/contix-hardening.conf`.

## 1.244.0

Srozumitelnější propojení požadavku a opatření (ADR-316).

- **Platný dokument je doklad:** dokument ve stavu *platný* namapovaný k požadavku nebo k jeho opatření se v přehledu bezpečnostních opatření zobrazí („Doloženo dokumentem“) a počítá se jako doklad – zmizí „bez důkazu“, i v přehledu Testy a důkazy a v průvodci. Návrh ani zrušený dokument se nepočítá.
- **Převzít do opatření:** když se ruční posouzení požadavku liší od stavu opatření, řádek to řekne („Ručně: splněno, podle opatření: nesplněno“) a jedním krokem nabídne převzetí. Stav opatření se nastaví podle ručního posouzení jeho požadavků, ručně psané způsoby plnění se připíšou do opatření s označením požadavku, chybějící vlastník se doplní a ruční posouzení, které pak s opatřením souhlasí, se zruší (texty zůstanou). Je to v auditním logu.
- Nápověda: nová sekce *Požadavek a opatření – jak spolu souvisí*.

## 1.243.0

Podpis úloh pro sondy TscopiX (ADR-315).

- **Karta Podpis úloh pro sondy** na záložce TscopiX: správce vytvoří klíč Ed25519 a veřejný klíč zkopíruje do konfigurace sondy. Sonda s klíčem přijme jen úlohu podepsanou CONTIXem, takže rozsah nezmění nikdo mezi schválením a sondou. Sonda bez klíče funguje jako dosud.
- Úloha nese podpis přesného těla v hlavičce `X-Contix-Signature`, ID klíče v `X-Contix-Key-Id` a v těle nově `sondaId` a `issuedAt`.
- Soukromý klíč je uložený jen šifrovaně a nikde se nezobrazuje. Při výměně nový klíč podepisuje hned, starý se vyřadí (soukromá část se smaže) a jeho veřejná část zůstane k přechodu sond, dokud ji neodeberete. Podepisování lze vypnout. Vše je v auditním logu.

## 1.242.0

Otázky analytika u alertu a IOC (ADR-314).

- **Tlačítko Otázky** u IOC, u kandidáta v detailu alertu a v hlavičce alertu: analytik vybere otázku místo analyzátoru – *Je tahle hodnota škodlivá?*, *Skenuje tahle IP nás?*, *Je hash známý malware?*, *Co otevře tenhle odkaz?*, *Kde jinde se to v logech objevilo?*, *Která technika ATT&CK to je?*, *Co ten server ukazuje do internetu?*. Nabídnou se jen otázky k danému typu hodnoty.
- **Lokální zdroje** (zdroje hrozeb a vlastní IOC, MISP, alerty ve Wazuhu a v CONTIXu, ATT&CK a lovy, povrch útoku a aktiva) odpovídají vždy a nic neodesílají. Nenastavený zdroj je šedý s odkazem na nastavení.
- **Externí zdroje** (povolené analyzátory Cortexu, které posílají hodnotu třetí straně) jen po zaškrtnutí a nikdy při TLP:RED nebo PAP:RED ani u interní adresy či jména.
- Odpověď je jedna věta s detailem zdrojů a jde jedním krokem uložit do poznámky alertu nebo IOC. Každý dotaz je v auditním logu. Seznam analyzátorů pro pokročilé zůstává.

## 1.241.1

- Oprava: jména na stránce Povrch útoku a domény mají stejné pořadí na každé databázi (porovnání po znacích, zástupná jména první). Na databázi s jinou výchozí collation dřív padal test v CI.
- Oprava: posun data o měsíce u zpráv o ujištění dodavatelů zachová konec měsíce (31. 12. − 3 měsíce = 30. 9., dřív 1. 10.), takže upozornění na chybějící bridge letter nevzniká o den dřív. Test zpráv dodavatelů počítá data vůči dnešku místo pevných dat.

## 1.241.0

Povrch útoku z certifikátů a bezpečnější spouštění testů TscopiX (ADR-313). Migrace databáze 0179.

- **Zjišťování → Povrch útoku:** jména serverů vašich domén z veřejných záznamů Certificate Transparency (crt.sh). Doménu zadává člověk a potvrdí, že patří společnosti. CONTIX jednou denně (nebo tlačítkem) načte jména, zjistí DNS a spáruje je s aktivy; jméno bez aktiva dostane úkol – založit aktivum, spárovat, nebo ignorovat s důvodem. Zástupná jména se jen zobrazí, jméno s CNAME mimo vaše domény má štítek *cizí infrastruktura*.
- **Testuje TscopiX, cíle vybírá člověk:** tlačítko *Otestovat* jen předvyplní spuštění vektoru.
- **Kontrola cílů před spuštěním:** výjimky rozsahu se porovnávají i s IP adresou, na kterou jméno vede – jméno vedoucí na vyloučenou adresu se nespustí. Nepřeložitelné jméno projde s upozorněním.
- **Cizí infrastruktura jen s potvrzením:** když cíl vede přes CNAME mimo domény společnosti a rozsahu, musí ten, kdo běh spouští, potvrdit, že test je dovolený, a napsat poznámku. Potvrzení je v auditním logu.
- **Nové nástroje TscopiX:** `dnscheck` (jen jména serverů) a `adpaths` (cesty k převzetí domény), vzorové vektory *Povrch útoku* a *Cesty v AD*.
- Běh, ve kterém krok selhal nebo byl zamítnut, je označen *neúplný výsledek* a nepočítá se do přehledů jako dokončený test.

## 1.240.0

Balíčky oprav hardeningu: změna v ISMS a výjimka s kompenzačním opatřením (ADR-312). Migrace databáze 0178.

- **Založit změnu v ISMS** z balíčku oprav jedním tlačítkem: standardní technická změna se stavem „navržená“, popisem a dotčenými servery, opatřením (náprava a očekávaný stav z katalogu kontrol), posouzením rizika, plánem návratu, plánovaným datem podle lhůty úkolů a navázanými aktivy. Změna se propojí se všemi otevřenými balíčky kontroly; opakované kliknutí vrátí tu existující. Text skládá CONTIX z katalogu, ne AI.
- **Výjimka – opravu nejde provést:** u vybraných serverů balíčku se nález přijme s důvodem (alespoň 10 znaků), termínem (nejdéle rok) a kompenzačním opatřením; volitelně i s navázanými kompenzačními opatřeními z registru. CONTIX nabídne typická kompenzační opatření podle oblasti kontroly (segmentace, sledování ve SIEM, omezení přístupu…). Úkoly k nálezům se zruší, výjimka je v přehledu výjimek a po termínu se nález znovu otevře.
- Balíček, ve kterém jsou všechny servery opravené nebo s výjimkou, se uzavře sám i s úkolem.

## 1.239.0

Hlídání dodavatelů: jejich produkty proti aktivně zneužívaným zranitelnostem (ADR-311). Migrace databáze 0177.

- **Karta dodavatele → Produkty a hrozby:** produkty, které dodavatel dodává nebo provozuje (výrobce, produkt, verze), s návrhy z výrobce a modelu navázaných aktiv.
- **Shoda s katalogem CISA KEV** po každém stažení katalogu a tlačítkem *Zkontrolovat teď*. Shoda výrobce i produktu je zásah s úkolem vedoucímu útvaru, který dodavatele vlastní, s termínem podle KEV; ransomware nebo významný dodavatel znamená vysokou prioritu. Shoda jen výrobce je návrh k potvrzení. Nový produkt se porovná jen se záznamy KEV za posledních 90 dní.
- **Zranitelnost z KEV na aktivu dodavatele** je zásah také; když zranitelnost z aktiva zmizí, zásah i úkol se uzavřou samy.
- **Hlášení incidentu dodavatelem** se zapíše k dodavateli s úkolem. Stav zásahu: řeší se, vyřešeno, netýká se (se zdůvodněním); vše se zapisuje do auditního logu.
- Dodavatel s aktivní hrozbou má v seznamu červený štítek, počet je na záložce a v rekapitulaci na Přehledu.
- Oprava: dodavatelé se stejným názvem mají v seznamu stálé pořadí (dál podle data založení).

## 1.238.0

Balíčky oprav hardeningu a měření doby opravy (ADR-310). Migrace databáze 0176.

- **Aktiva → Hardening → Balíčky oprav:** stejná nesplněná kontrola napříč servery se seskupí do balíčku („Přihlášení roota přes SSH – 12 serverů“). Balíčky jsou seřazené podle toho, kolik bodů skóre kontrola bere. U serveru je technický garant, jak dlouho je nález otevřený a o kolik stoupne skóre po opravě.
- **Vytvořit balíček:** jeden úkol každému technickému garantovi aktiva se seznamem jeho serverů, postupem (nejdřív jeden server, pak ostatní) a lhůtou podle závažnosti. Dřívější úkoly k jednotlivým nálezům se sloučí a nález v balíčku další úkol nedostane. Servery bez garanta se ukážou zvlášť.
- **Automatické uzavření:** až agent při dalším hlášení ověří opravu na všech serverech balíčku (nebo jsou zbylé nálezy přijaté či zamítnuté), úkol balíčku se uzavře jako splněný s poznámkou, na kolika serverech byla oprava ověřena.
- **Metriky opravy za 90 dní:** otevřené nálezy hardeningu a kolik je po lhůtě, počet opravených, medián doby od zjištění po ověření agentem a podíl opravených v lhůtě (vysoká 14 dní, střední 30 dní, nízká 90 dní).
- CONTIX ani agent nic na serverech nemění – opravu provádí správce nebo nástroj pro správu konfigurace.

## 1.237.0

Anonymní srovnání klientů pro konzultanta (ADR-309). Bez migrace databáze.

- **Správa → Konzultantský přehled → detail klienta:** anonymní srovnání každé jeho společnosti s ostatními klienty – míra shody, zralost, povinnosti po termínu, podíl neošetřených rizik, úkoly plánu po termínu a hlášení incidentů po lhůtě proti mediánu a běžnému rozpětí (25.–75. percentil) a „lepší než X %“.
- Srovnává se se společnostmi stejného profilu u jiných klientů; je-li jich méně než tři, se všemi společnostmi ostatních klientů. Ukazatel s méně než třemi hodnotami se nesrovnává, názvy ani údaje jednotlivých klientů se nikde neukazují.
- **Jednostránkový výstup pro klienta** k tisku nebo uložení do PDF.

## 1.236.0

Dopad změny předpisu napříč společnostmi a úkoly vlastníkům jedním krokem (ADR-308). Bez migrace databáze.

- **Vytvořit úkoly** v posouzení změny předpisu: každé dotčené opatření a dokument dostane úkol pro svého vlastníka (pozici) s odkazem na změněné požadavky a zvoleným termínem. Co už úkol z tohoto posouzení má, se přeskočí, takže tlačítko lze použít opakovaně.
- **Dopad ve společnostech:** vidíte-li víc společností (konzultant, holding), karta v posouzení ukáže, jak se táž změna dotýká každé z nich – stav posouzení, míru dopadu, počet dotčených opatření a dokumentů a otevřené úkoly. Úkoly vlastníkům lze založit přímo z řádku společnosti.

## 1.235.0

Phishing jedním krokem a zpětná vazba zaměstnancům (ADR-307). Bez migrace databáze.

- **Prověřit phishing jedním krokem** v detailu nahlášeného phishingu (SOC): převezme všechny IOC z hlášení (odesílatel, server odesílatele, domény a odkazy) k blokaci nebo sledování, prohledá logy ve Wazuh Indexeru, jestli na odkaz někdo neklikl, a výsledek zapíše k alertu. Ukáže i stroje s nálezy. Opakované prověření nevytváří duplicity.
- **Zpětná vazba zaměstnancům:** analytik vybere verdikt (phishing, nevyžádaná pošta, legitimní e-mail) a napíše krátký text. Uvidí ho všichni, kdo e-mail nahlásili.
- **Vaše hlášení** pod formulářem Nahlásit phishing: zaměstnanec vidí, zda bylo hlášení prověřeno, kolik škodlivých adres bezpečnostní tým zablokoval a jeho zpětnou vazbu.

## 1.234.0

Měsíční prohlášení vedení (ADR-306). **Migrace databáze 0175** (prohlášení vedení).

- **Měsíční prohlášení** nahoře na Přehledu pro vedení: stav kybernetické bezpečnosti srozumitelně, zachycený první den v měsíci (nebo při prvním otevření). Obsah se po vzniku nemění.
- Člen vedení se s prohlášením seznámí a potvrdí to jedním tlačítkem, případně s poznámkou. Uloží se jméno, role a datum.
- **Archiv** prohlášení s potvrzeními a tiskovou podobou je průběžný důkaz, že vedení o stavu ví a vykonává svou odpovědnost podle zákona 264/2025.

## 1.233.0

Stroj času (ADR-305). **Migrace databáze 0174** (denní snímky stavu).

- **Audity → Stroj času:** jak to bylo k vybranému dni. U rizik (úroveň, zbytkové riziko, stav, ošetření), opatření (stav, účinnost) a prohlášení o aplikovatelnosti hlavního rámce (použitelnost, míra shody) ukáže stav k datu proti dnešku a zvýrazní, co přibylo, ubylo nebo se změnilo. Nahoře je míra shody tehdy a dnes.
- **Dokumenty** jsou přesně z historie verzí, i zpětně: verze schválená a účinná k danému dni proti dnes platné.
- CONTIX nově ukládá **denní snímek stavu** každé společnosti. Historie rizik, opatření a SoA proto začíná touto verzí, protože auditní log ukládá jen nové hodnoty, ne původní stav. Snímky z posledních 400 dní zůstávají denní, starší jen z prvního dne v měsíci.

## 1.232.0

Zkušební kontrola (ADR-304). **Migrace databáze 0173** (tabulka zkušebních kontrol).

- **Audity → Zkušební kontrola:** generálka před kontrolou NÚKIB nebo auditem. CONTIX se zachová jako kontrolor: náhodně vybere požadavky vyhlášky podle režimu společnosti, rovnoměrně ze všech oddílů. Přísný kontrolor míří nejdřív na slabá místa.
- U každé otázky ukáže, co k požadavku eviduje (opatření, dokumentaci, důkazy s platností), a navrhne zjištění s odůvodněním: splněno, částečně, nesplněno, nedoloženo. Důvodem může být třeba chybějící nebo prošlý důkaz, dokument jen v návrhu nebo otevřený závažný nález.
- Zapíšete, co byste kontrolorovi předložili, a zjištění potvrdíte nebo změníte. Po ukončení je výsledek neměnný. K nesplněným a nedoloženým požadavkům můžete rovnou vytvořit úkoly.
- **Protokol** k tisku se skóre, zjištěními a odůvodněním. Výběr a zjištění se ukládají v den založení, stejně jako u skutečné kontroly.

## 1.231.0

Cvičení z vlastních dat (ADR-303). Bez migrace databáze.

- **Navrhnout z vlastních dat** v Kontinuita → Cvičení: vyberete typ scénáře (výpadek aktiva, ransomware, výpadek dodavatele) a aktivum nebo dodavatele. CONTIX navrhne scénář, cíle a časované vstupy ze skutečných vazeb: co na výpadku závisí, které procesy se zastaví a kdy se překročí jejich RTO, jaké plány kontinuity existují, které procesy plán nemají a jaké zneužívané zranitelnosti (KEV) jsou na zasažených aktivech.
- Nahoře v nabídce jsou doporučená aktiva, jejichž výpadek nejvíc bolí (nejkratší RTO, nejvíc závislostí).
- Návrh se před uložením zobrazí. Vytvoří se z něj běžné cvičení s navázanými plány a dál ho upravíte jako každé jiné.

## 1.230.0

Dosah výpadku (ADR-302). Bez migrace databáze.

- **Co se zastaví, když vypadne…:** nová záložka **Dosah výpadku** u aktiva i dodavatele a stránka **Kontinuita → Dosah výpadku**. Ukáže všechna aktiva, která na vypadlém aktivu (i nepřímo) závisí, s cestou „přes co“, zasažené procesy s RTO a RPO z BIA a jestli je kryje plán kontinuity.
- **Časová osa:** po kolika hodinách výpadku se překročí RTO kterého procesu.
- **Závažnost dopadu** (kritický, vysoký, střední, nízký) bere v úvahu kritičnost aktiv, RTO a redundanci. U kritického a vysokého dopadu připomene posouzení hlášení NÚKIB.
- U dodavatele se počítá s aktivy, která zajišťuje, a procesy, které přímo podporuje.

## 1.229.0

Uvítání a rekapitulace stavu na Přehledu (ADR-301). Bez migrace databáze.

- **Jak jsme na tom:** nahoře na Přehledu pozdrav, datum a jedna věta o stavu („Hoří 2 věci, 3 vyžadují pozornost. Ostatních 8 sledovaných oblastí je v pořádku.“) a pod ní seznam s odkazy:
  - **hoří:** vaše úkoly po termínu, neposouzené bezpečnostní události (běží lhůty pro hlášení), kritické alerty SOC a alerty po lhůtě, neposouzená varování NÚKIB, zneužívané zranitelnosti (KEV), kritické nálezy identit a monitoringu, vypršelé certifikáty, selhané kontroly provozu, závažné neshody z auditu;
  - **pozor:** úkoly na dnešek, otevřené incidenty, alerty bez řešitele, zranitelnosti po termínu opravy, nepřijatelná rizika bez ošetření, rizika k přehodnocení, brzy končící certifikáty a další.
- Hodnotí se jen oblasti, které uživatel smí vidět a které jsou zapnuté. Když nic nehoří, karta to řekne. Data jsou ta, která Přehled už načítá, nic dalšího se nestahuje ani neukládá.

## 1.228.0

Menu podle role upravitelné v Administraci (ADR-300). Bez migrace databáze.

- **Administrace → Menu podle role:** pro každý profil (vedení, manažer KB / CISO, auditor, SOC, správce IT, pověřenec) si organizace určí, co má role nahoře v sekci „Pro vaši roli“. Položky jde přidat, posunout a odebrat, tlačítko „Vrátit výchozí“ obnoví nastavení CONTIXu. Platí pro celou organizaci.
- U položky, kterou některá systémová role profilu neuvidí (nemá oprávnění), stránka upozorní, které role to jsou. Oprávnění se úpravou menu nemění.
- Změny se zapisují do auditního logu (`nav.profile_updated`, `nav.profile_reset`). API `GET` a `PUT /api/admin/nav-profiles`.

## 1.227.0

Úvodní stránka podle role, odznaky „čeká na vás“ a hledání záložek (ADR-299). Bez migrace databáze.

- **Úvodní stránka podle role:** po otevření aplikace vás CONTIX pustí tam, kde pracujete: vedení na Přehled pro vedení, SOC analytika do SOC, správce IT do Aktiv, auditora do Opatření. Manažer KB a pověřenec začínají na Přehledu. V profilu si úvodní stránku změníte (podle role, Přehled nebo kterákoli položka menu). Přesměruje se jen při otevření aplikace, kliknutí na Přehled vede vždy na Přehled.
- **Odznaky „čeká na vás“ u položek menu:** Rizika, Nálezy, Opatření, Audity, Dokumentace, Kontinuita, Incidenty, SOC a Dodavatelé ukazují počet vašich úkolů z Moje práce s termínem do týdne. Červeně, pokud je něco po termínu.
- **Ctrl+K najde i záložky:** například „SOC 2“, „cvičení“ nebo „prohlášení o aplikovatelnosti“, i když nejsou samostatnou položkou menu.

## 1.226.0

Sdílená pravidla menu a poslední záložka celku (ADR-298). Bez migrace databáze.

- **Celek si pamatuje poslední záložku:** kdo pracuje hlavně se zranitelnostmi, klikne na Nálezy a otevřou se mu rovnou Zranitelnosti. Platí pro všechny pracovní celky. Pamatuje si to prohlížeč; když záložku uživatel přestane smět vidět, otevře se první dostupná.
- **Incidenty v menu podle role i pro ty, kdo je jen hlásí:** správce IT měl v profilu Incidenty, ale protože incidenty jen hlásí, položka se mu v „Pro vaši roli“ neukázala. Teď tam má „Nahlásit událost“.
- Pravidla, kdo kterou položku menu a záložku uvidí, jsou na jednom místě. Automatický test hlídá, že každá systémová role vidí celé své menu podle role.

## 1.225.1

Oprávnění systémových rolí podle jejich menu (ADR-297, doplněk). Bez migrace databáze.

- **Architekt kybernetické bezpečnosti** nově čte předpisy (legislativa, Informační servis NÚKIB). Měl je v menu podle role, ale bez oprávnění se položka nezobrazila.
- **Pověřenec pro ochranu osobních údajů** nově čte rizika. Měl je v menu podle role, ale viděl jen výjimky.
- U stávajících instalací se oprávnění doplní jen těmto dvěma rolím a jen jednou. Ostatním rolím se nic nevrací, ani když jim správce dříve oprávnění odebral.

## 1.225.0

Pracovní celky menu (ADR-297). Bez migrace databáze.

- **Kratší menu:** stránky, které patří k jedné práci, jsou v menu jednou položkou a nahoře se přepínají záložkami:
  - **Nálezy:** nálezy, zranitelnosti, bezpečnostní testy;
  - **Audity a certifikace:** audity, SOC 2, Trust Center;
  - **Předpisy:** legislativa, Informační servis NÚKIB, GDPR, AI Act, CRA;
  - **Dokumentace:** moje dokumenty, směrnice, znalostní báze, vzdělávání;
  - **Identity a přístupy:** identity a účty, žádosti o přístup;
  - **Kontinuita:** BIA a plány, cvičení;
  - **Opatření** nově se záložkou Pokrytí předpisu, **Rizika** se záložkou Výjimky.

  Plné menu má o 15 položek méně. Skupiny Dokumentace a Regulace jsou sloučené do „Dokumentace a předpisy“.
- Položka celku vede na první záložku, kterou uživatel smí otevřít, a zůstává zvýrazněná na všech jeho záložkách. Odznaky zůstaly (varování NÚKIB u Předpisů, žádosti ke schválení u Identit a přístupů).
- Záložky se řídí stejnými oprávněními a moduly jako dřívější položky menu, oprávnění se nemění. Adresy stránek zůstávají, oblíbené položky se převedou na celek. Menu podle role (1.224) používá celky.

## 1.224.0

Menu podle role, role Vedení a Přehled pro vedení (ADR-296). Bez migrace databáze.

- **Menu podle role:** nahoře sekce „Pro vaši roli“ s položkami, se kterými role denně pracuje. Ostatní dostupné položky jsou pod „Další“ a skupina s otevřenou stránkou je vidět vždy. Profil se odvozuje z rolí:
  - vedení;
  - manažer KB / CISO / architekt;
  - auditor;
  - SOC analytik;
  - správce IT;
  - pověřenec.

  S více rolemi se položky sloučí. Administrátor a vlastní role mají celé menu. Oprávnění se nemění.
- **Uživatelská nabídka → Menu podle role** (dříve „Uspořádání menu“): podle mých rolí, celé menu nebo konkrétní profil. Administrátor si tak prohlédne, jak menu vypadá pro jinou roli. Předvolby z 1.196 se převedou.
- **Nová systémová role „Vedení / statutární orgán“** pro jednatele: přehled, zpráva pro vedení, rizika, incidenty, plnění opatření, dokumenty a jejich schvalování, vlastní povinnosti. Technické moduly ani zápis nemá. U stávajících instalací se doplní sama.
- **Přehled pro vedení** (Řízení → Přehled pro vedení): stav za posledních 30 dní srozumitelně. Ukazuje celkový stav, co rozhodnout, co čeká na schválení a shrnutí plnění předpisu, rizik, incidentů, plánu opatření, auditů a termínů. U každé oblasti je vysvětleno, proč na ní záleží. Zprávu pro vedení jde stáhnout jako PDF nebo Word. Uživatel jen s rolí Vedení se sem dostane rovnou po přihlášení.

## 1.223.0

Samostatná prohlášení o aplikovatelnosti pro každý rámec a převzetí z regulatorního rámce (ADR-295). Bez migrace databáze.

- **Prohlášení o aplikovatelnosti → záložky:** první je regulatorní rámec (vyhláška 409/410, SK 227/2025…), za ním sledované standardy (ISO/IEC 27001, DORA, SOC 2…). Každá záložka je samostatné prohlášení s vlastní aplikovatelností, zdůvodněním a exportem. Všechny stojí na stejných opatřeních. Výběr ostatních rámců zůstává.
- **Převzít z regulatorního rámce:** u standardu navrhne podle mapování vazby opatření a neaplikovatelnost se zdůvodněním (všechny namapované požadavky jsou neaplikovatelné). Ukáže i počet požadavků bez vazby k ručnímu posouzení. Nejdřív náhled, po potvrzení se jen doplní chybějící. Nic se nepřepisuje a výslovná posouzení mají přednost. Zapíše se do auditního logu (`soa.prefilled`).
- API `POST /api/controls/soa-prefill`. Doplnění mapování opatření (`/controls/crosswalk`) se nemění.
## 1.222.1

Oprava CI vydání 1.222.0.

- **Opraven jednotkový test regulatorního profilu Slovensko.** Očekával náhradní NIS2, ale v CI běží jednotkové testy ve stejném procesu po integračních testech, které už balíček vyhlášky 227/2025 zaregistrovaly. Hlavním rámcem tak byla správně 227/2025. Test teď ověřuje obě situace podle toho, zda je balíček v registru. Chování aplikace se nemění.

## 1.222.0

Slovensko: vyhláška NBÚ 227/2025 jako regulatorní rámec napevno (doplnění ADR-290). Bez migrace databáze.

- **Profil Slovensko (PKZS i PZS):** vyhláška 227/2025 je regulatorní rámec napevno, stejně jako vyhlášky 409/410 u českého profilu. Volba „Hlavní rámec“ se u Slovenska už nenabízí. Podle vyhlášky se řídí SoA, audity a přehledy.
- **Dodávaný balíček se instaluje sám:** po uložení slovenského profilu (společnost i nastavení organizace) a při spuštění CONTIXu, pokud ho některá společnost potřebuje. Do auditního logu se zapíše jako `framework.imported` s příznakem `auto`. Dokud nainstalovaný není, používá se NIS2 + 2024/2690.
- **Změna pro stávající slovenské společnosti:** dříve zvolený hlavní rámec (NIS2, ISO 27001…) se u Slovenska už nepoužije. Další standardy přidejte jako sledované rámce, každý má vlastní prohlášení o aplikovatelnosti.

## 1.221.0

Vyhledávání ve zdrojích hrozeb. Bez migrace databáze.

- **SOC → Zdroje → Vyhledat ve zdrojích:** až 50 IP, domén, URL nebo hashů naráz, přijme i zápis evil[.]com a hxxp://. Ke každé hodnotě ukáže, ve kterém zdroji je (abuse.ch, vlastní seznamy, MISP), s jakým malwarem, důvěrou a kdy byla poprvé viděna. U domén, IP a URL ukáže i jiné škodlivé URL na stejném hostiteli a jestli je hodnota mezi vlastními IOC. Hodí se pro adresy z varování NÚKIB a jiných CERTů.
- API `POST /api/soc/threat-intel/lookup` (oprávnění Čtení SOC). Původní dotaz na jednu hodnotu (`GET …/lookup?value=`) zůstává.

## 1.220.0

Oprava HTTP 502 u dlouhých ručních akcí. Bez migrace databáze.

- **Opraveno: HTTP 502 při „Stáhnout nyní“ u zdrojů hrozeb.** Server API zavíral spojení po 10 sekundách nečinnosti (výchozí hodnota Bunu) a proxy pak vrátila 502. Stahování URLhausu a ThreatFoxu s hledáním ve Wazuhu ale trvá i minuty. Limit je nově 255 s, což je strop Bunu.
- **Dlouhé ruční akce běží na pozadí:** stahování zdrojů hrozeb (SOC → Zdroje) a načtení souhrnů z Wazuhu (Aktiva → Pokrytí logováním). Když akce do 8 s neskončí, doběhne na pozadí a stránka ukáže, že běží, a stav průběžně obnovuje. Opakované kliknutí nespustí druhé stahování.

## 1.219.0

Knihovna pevných dotazů do Wazuhu jen pro čtení (ADR-294). Bez migrace databáze.

- **Aktiva → Pokrytí logováním → Dotazy do Wazuhu:** devět pevných dotazů podle § 22 odst. 3 a 5 vyhlášky 409:
  - přihlášení a neúspěšné pokusy;
  - privilegované činnosti (sudo, su);
  - změny účtů a oprávnění;
  - odepřený přístup;
  - spuštění a ukončení systémů;
  - kritická hlášení;
  - mazání logů a změny auditu;
  - změny souborů a konfigurace.

  U každého dotazu je vidět, které požadavky dokládá (409, 410, ISO 27001).
- **Výsledek:** počet záznamů za 1–90 dní, rozpad podle zdroje, pravidla a dne a posledních 20 záznamů. Celá společnost nebo jedno aktivum.
- **Bezpečně:** žádné vlastní dotazy. Vždy jen agenti a IP syslogových zařízení aktivní společnosti, i ve Wazuhu sdíleném celou skupinou. Každé spuštění je v auditním logu a nic se neukládá.
- Skupiny pravidel jsou ověřené proti výchozím pravidlům Wazuhu 4.14. Wazuh 5 jde přes převodní adaptér a proti skutečnému Wazuhu 5 zatím ověřený není.

## 1.218.0

Pokrytí logováním – nálezy, semafor aktiva a důkaz k opatření (doplnění ADR-293). Bez migrace databáze.

- **Nálezy monitoringu** v registru nálezů:
  - Aktivum neposílá logy do Wazuhu;
  - Zdroj syslogu mlčí.

  Závažnost je vysoká u aktiv s vysokou a kritickou kritičností, jinak střední. Nález se otevře, uzavře jako opravený nebo přijme jako výjimka stejně jako ostatní nálezy monitoringu.
- **Semafor aktiva:** otevřený nález pokrytí logováním obarví aktivum oranžově. Přijatý nález semafor neovlivní.
- **Monitor „Pokrytí logováním (Wazuh)“** (Opatření → Monitoring): podíl aktiv ve stavu Pokryto proti minimu, u výjimek aktivum a důvod. Je to průběžný důkaz k opatřením pro zaznamenávání událostí.
- Vše jen se souhrny z Wazuhu načtenými za posledních 48 hodin. Bez nich se nálezy neotevírají ani neuzavírají a monitor skončí chybou, takže CONTIX bez Wazuhu nic neoznačí.

## 1.217.0

Pokrytí logováním u aktiv (ADR-293). Migrace databáze 0172.

- **Aktiva → Pokrytí logováním:** ukazuje, která technická aktiva posílají logy do Wazuhu tak, jak se od nich čeká. Stavy jsou pokryto, částečně, zastaralé, nepokryto, neznámo a nevztahuje se. U každého aktiva jsou důvody, kudy logy jdou (agent Wazuhu / syslog), poslední událost a počet za 24 h. Dole jsou zdroje syslogu, které nejde přiřadit k žádnému aktivu.
- **Očekávání podle typu a kritičnosti:**
  - servery, VM a databáze: centrální sběr a trvalý žurnál, u vysoké a kritické kritičnosti i auditní log;
  - síťové a bezpečnostní prvky a NAS: syslog;
  - kritické stanice: agent Wazuhu.

  U aktiva jde očekávání upravit nebo vypnout.
- **Souhrny z Wazuh Indexeru:** jednou za hodinu se synchronizací alertů (nebo ručně) se načte jedna agregace za 7 dní na agenta Wazuhu a IP odesílatele syslogu. Logy se do CONTIXu nekopírují. Funguje s Wazuhem 4.x i 5.
- **Místní logování z agenta CONTIX:** trvalý žurnál a auditd (u Windows zásady auditu) z kontrol hardeningu.
- **Dlaždice Logování** v detailu aktiva.
- Omezení: poslední událost je poslední uložený alert ve Wazuhu, ne každý řádek logu. Do semaforu aktiva se pokrytí zatím nepromítá.

## 1.216.0

Snazší instalace koncentrátoru u CONTIXu s interní certifikační autoritou (ADR-292). Využívá instalační skript z vydání agenta 0.10.

- **Certifikát CA u registračního kódu:** v Administraci → Konektory → Koncentrátory a agenti se u nového registračního kódu zobrazí odkaz na kořenový certifikát CONTIXu (`/.well-known/contix-ca.pem`) a jeho otisk SHA-256 – stejný jako u `openssl x509 -fingerprint -sha256`.
- **Instalační příkaz s ověřením certifikátu:** příkaz obsahuje `--ca-fingerprint`; skript si certifikát stáhne, ověří otisk a nainstaluje sám. Při neshodě otisku nic neinstaluje.
- **Registrační kód už není v příkazu:** skript se na něj zeptá a kód se nezobrazí ani nezůstane v historii příkazů a ve výpisech.
- Návody `agenti-instalace.md` a `contix-box-prototyp.md` doplněné.
## 1.215.0

Slovensko – závažný incident, lhůty hlášení NBÚ a kategorie IKT / OT (ADR-291). Migrace databáze 0171.

- **Klasifikace incidentu podle § 24 ods. 2 zákona č. 69/2018 Z. z. a přílohy č. 1 vyhlášky NBÚ 226/2025:** u společností s balíčkem Slovensko místo kritérií českého zákona panel kritérií – úplný výpadek (PKZS > 30 min, PZS > 60 min), narušení nebo omezení činnosti (PKZS > 60 min, PZS > 180 min), > 25 000 osob, chráněné údaje, ztráta > 0,1 % HDP, škoda > 250 000 € jednomu uživateli, zranění nebo úmrtí, neoprávněný přístup, dopad na jiného PKZS, významný incident podle 2024/2690 nebo zákona 367/2024 a rozsáhlý incident / škoda podle § 24 ods. 2. Stačí jedno kritérium. Prázdný výpadek a počet osob se berou z části Dopad.
- **Lhůty § 24 ods. 3:** včasné varovanie do 24 h, oznámenie do 72 h (důvěryhodné služby 24 h), záverečná správa do 1 měsíce od oznámení; trvá-li incident, aktualizované informace a aktualizovaná závěrečná zpráva do 30 dnů od vyřešení.
- **Podklad pro hlášení** se slovenskými názvy druhů hlášení, adresátem NBÚ (jednotný informační systém kybernetické bezpečnosti) a právním základem § 24 zákona a vyhl. 226/2025.
- **Úroveň profilu určuje prahy:** Prevádzkovateľ kritickej základnej služby = PKZS, Prevádzkovateľ základnej služby = PZS. Finanční subjekt podle DORA se dál řídí DORA.
- **Aktiva – kategorie IKT / OT** (§ 4 ods. 1 písm. d) vyhl. 227/2025) a u OT vrstva 0–5 podle vysvětlivek k příloze č. 1. Vrstva se u jiné kategorie než OT vymaže.

## 1.214.0

Slovensko – vyhláška NBÚ 227/2025 Z. z. jako balíček knihovny rámců (ADR-290).

- **Balíčky předpisů dodávané s CONTIXem:** v Knihovně rámců nahoře nová část s balíčky k instalaci jedním tlačítkem. Instalace i aktualizace jde stejnou cestou jako import souboru (náhled, potvrzení nahrazení, audit), rámec je pak běžný vlastní rámec.
- **SK 227/2025:** vyhláška NBÚ o bezpečnostných opatreniach ve znění od 1. 9. 2025 – § 4–7 (bezpečnostná dokumentácia, riadenie rizík vrátane analýzy funkčného vplyvu, evidencia aktív, zmluvy s treťou stranou) a 151 položek přílohy č. 1 v oblastech § 20 ods. 2 písm. a) až q) zákona č. 69/2018 Z. z. U každé položky relevance pro IKT a OT a pro PZS a PKZS a mapování na vyhlášky 409, 410 a ISO/IEC 27001:2022 (orientační, síla vazby ve vodítku).
- **Regulatorní profil Slovensko:** úrovně prevádzkovateľ kritickej základnej služby (§ 18) a prevádzkovateľ základnej služby (§ 17). Profil upozorní, když doporučený hlavní rámec SK 227/2025 není nainstalovaný nebo zvolený.
- **Pozor u existujících slovenských společností:** dosavadní jediná úroveň „Prevádzkovateľ základnej služby“ se nyní jmenuje „Prevádzkovateľ kritickej základnej služby“ (stejný klíč `higher`). U společností, které jsou PZS a ne PKZS, přepněte úroveň v Administrace → Společnosti.

## 1.213.0

Virtualizace – zálohy VM a hardening KVM (ADR-289). Vyžaduje agenta CONTIX 0.9; se starším agentem se zálohy ani hardening KVM nehodnotí.

- **Pokrytí VM zálohami:** u každého VM datum poslední zálohy z checkpointů libvirtu, které vytváří **virtnbdbackup** při každé plné i přírůstkové záloze. VM zálohovaný jinak se počítá jako zálohovaný, když má u aktiva vazbu „zálohováno na“. V přehledu podíl VM se zálohou, v semaforu hostitele běžící VM bez zálohy a VM s poslední zálohou starší než 2 dny.
- **Hardening KVM** v katalogu hardeningu (nová kategorie Virtualizace (KVM)): izolace VM AppArmorem/SELinuxem (sVirt), QEMU neběží jako root, konzole VNC/SPICE jen na localhostu, vzdálený přístup k libvirtu jen s ověřením, práva soketu pro zápis, práva adresáře a obrazů disků, členové skupiny libvirt. Výsledky jsou v detailu serveru → Hardening jako u ostatních kontrol.
- **Nové nálezy v semaforu hostitele:** obrazy disků čitelné pro všechny uživatele hostitele (bez ISO), VM bez izolace sVirt.
- U obrazů disků sloupec s právy souboru.
- Nejnovější verze agenta pro upozornění na zastaralé agenty: 0.9.0.

## 1.212.0

Jen dokumentace – návrh zařízení **CONTIX Box** (ADR-287), funkce CONTIXu beze změny.

- **ADR-287 CONTIX Box:** zařízení do sítě zákazníka složené z existujících programů – koncentrátor zóny a agent na Boxu (P0), relé syslogu do SIEM zákazníka (P1), bezagentní sondy a discovery jen z podepsaného seznamu cílů (P2), volitelně sonda TscopiX jen s oprávněním k testu (P3). Zásady: role jako samostatné procesy pod vlastními uživateli, syslog se do CONTIXu nepředává, Pi bez RTC startuje koncentrátor až po synchronizaci času, rizika klíčů bez TPM, povinnosti výrobce podle CRA.
- **Postup prototypu P0** (`docs/04_operations/contix-box-prototyp.md`): Ubuntu Server 24.04 arm64 na Raspberry Pi 3 Model B+, cloud-init bez hesla jen s klíčem SSH, vypnutá Wi-Fi a Bluetooth, šetrnost k microSD, firewall, koncentrátor a agent na Boxu, tabulka měření a test výpadku napájení.

## 1.211.0

Virtualizace – fáze 2 (ADR-288). Snapshoty a obrazy disků vyžadují agenta CONTIX 0.8; ostatní funguje i s 0.7.

- **Přehled hostitelů** (Aktiva → Virtualizace): součty přes všechny KVM hostitele společnosti – VM, vCPU, paměť přidělená VM, úložiště a volné místo, nepřipojené disky a snapshoty; hostitelé bez aktuálních dat zvlášť.
- **Test výpadku hostitele (N+1):** pro každého hostitele, zda se jeho běžící VM vejdou na ostatní (nouzově paměť do 100 % RAM, vCPU do 6 : 1, úložiště do 95 %, disk celou velikostí jako obnova ze zálohy), co kam přesunout a co se nevejde a proč. U jediného hostitele výslovné upozornění, že náhradní kapacita neexistuje.
- **Umístění nového VM:** zadáte vCPU, paměť a disk a CONTIX seřadí hostitele podle zbývající rezervy (paměť do 90 % RAM, vCPU do 4 : 1, úložiště do 80 %); u nevhodných napíše proč. Jen výpočet, nic se nemění.
- **Obrazy disků a plýtvání místem:** u hostitele tabulka obrazů v poolech (formát, obsazená a virtuální velikost, kdo je používá, čas změny). Obrazy nepřipojené k žádnému VM, ISO a tenké disky, které mohou narůst nad kapacitu úložiště.
- **Snapshoty:** seznam snapshotů VM se stářím.
- **Nové nálezy v semaforu hostitele:** nepřipojené obrazy od 1 GiB, disky VM mohou přerůst úložiště, snapshot starší než 7 dní, víc než 3 snapshoty u VM.
- **Přesnější obsazení úložiště:** agent 0.8 čte u poolů typu adresář skutečné obsazení souborového systému – libvirt hodnoty poolu obnovuje až při `pool-refresh`, takže trend a odhad zaplnění mohly být zastaralé.
- **Lokality** (Aktiva → Lokality) mají lištu záložek aktiv jako ostatní stránky aktiv; nový test hlídá, že ji mají všechny stránky záložek aktiv, opatření a rizik.
- Nejnovější verze agenta pro upozornění na zastaralé agenty: 0.8.0.

## 1.210.0

Nový modul **Virtualizace a kapacita** pro KVM/libvirt hostitele (ADR-286). Vyžaduje agenta CONTIX 0.7.

- **Kapacita hostitelů** (Aktiva → Virtualizace): běžící VM, poměr vCPU k CPU, paměť přidělená VM vůči RAM, volná paměť, swap a obsazení úložiště. Pooly libvirtu na stejném místě se počítají jednou. U hostitele graf vývoje za 1, 7 nebo 30 dní, odhad zaplnění úložiště z trendu a tabulka VM (stav, vCPU, využití CPU, přidělená a skutečně využitá paměť, disk, autostart, spárované aktivum).
- **Nálezy v semaforu hostitele:** přidělená paměť nad 100 % RAM, málo volné paměti, swap, plné nebo brzy plné úložiště, poměr vCPU nad 4 : 1, havarovaný nebo pozastavený VM, běžící VM bez autostartu, konzole VNC/SPICE dostupná ze sítě, nedostatek místa pro obnovu největšího VM.
- **VM běží na hostiteli:** VM se spáruje s aktivem podle MAC adresy a dostane vazbu „běží na“ hostitele – graf aktiv a analýza dopadů ukážou, co zasáhne výpadek hostitele. Po přesunu VM se vazba přepíše.
- Agent 0.7 posílá kapacitní vzorek ve zprávě hello každých 5 minut; vzorky se uchovávají 30 dní. Starší CONTIX vzorky ignoruje, agenty a CONTIX lze aktualizovat v libovolném pořadí.
- Modul jde v Administraci vypnout; u stávajících instalací se zapne automaticky.

## 1.209.2

- Oprava vydání 1.209.1: komentář v dekodéru Wazuhu obsahoval interní adresu; nahrazena dokumentační adresou. Funkce beze změny.

## 1.209.1

- **Pravidla Wazuhu pro TP-Link Omada:** přihlášení ke správě brány přes VPN nebo z WAN router loguje jako vzdálenou správu (`remote_mngt`), ne jako přihlášení z LAN – dřív ho pravidla nezachytila. Nová pravidla: přihlášení a odhlášení ze vzdálené správy, neúspěšný pokus a 5 neúspěšných pokusů za 2 minuty ze stejné IP (úroveň 10). Návod doplněn o lokální pravidla pro přihlášení z neočekávané sítě (samostatný soubor, který se řadí až za soubor CONTIXu).

## 1.209.0

Zabezpečení zařízení bez agenta: router, modem, NAS a Wi-Fi AP.

- **Firmware podle oznámení výrobce:** u síťových zařízení a úložišť CONTIX porovná verzi firmwaru (pole Verze OS) s katalogem oznámení výrobce a koncem podpory. Zranitelný firmware je v semaforu aktiva červeně i s **postupem aktualizace** přes povinné mezikroky výrobce (např. TP-Link ER7206 v2: 2.1.2 → 2.2.2 → 2.3.11), zařízení po konci podpory podle nastavení semaforu (např. Synology DSM 6.2 od 1. 10. 2024). Revizi HW lze uvést v modelu („ER7206 v2.0“). Zařízení mimo katalog se nehodnotí (ADR-285).
- **Kontrolní seznam zařízení** (karta aktiva → Bezpečnost): router, modem, NAS, AP – správa z internetu, hesla, přesměrování portů, UPnP, VPN, nepoužívané služby, syslog, zálohy, Wi-Fi. U položky se potvrdí splněno / nesplněno / neplatí s datem a autorem; nesplněná položka nebo potvrzení starší než rok je oranžově v semaforu.
- **Alerty ze syslogu k zařízení:** alerty, které Wazuh přijal syslogem (agent 000), CONTIX přiřadí k aktivu podle IP odesílatele – dřív patřily serveru Wazuhu. Každé zařízení má v SOC frontě vlastní návrhy.
- **Pravidla Wazuhu pro TP-Link Omada ke stažení** (Konektory → Wazuh): přihlášení do správy, hádání hesla, IPsec z internetu a skenování VPN, výpadky WAN; instalační skript pro manager. Návod `docs/04_operations/sitova-zarizeni-wazuh.md`.

## 1.208.0

STIG pro Ubuntu 24.04, diagnostika e-Sbírky a vypnutá upozornění.

- **Hardening – DISA STIG Ubuntu 24.04 LTS V1R6:** servery s Ubuntu 24.04 a novějším se v profilu STIG hodnotí podle čísel pravidel `UBTU-24-…` (24 kontrol). Vazby jsou odvozené bez ručního přiřazování: ID z Ubuntu 22.04 → pravidla ComplianceAsCode → ID z Ubuntu 24.04. Debian a starší Ubuntu dál podle Ubuntu 22.04. RHEL 8/10 a Windows Server 2019/2025 zatím nejsou (ADR-280).
- **Legislativa (e-Sbírka):** když se text předpisu čte ze zálohy (web e-Sbírky), CONTIX si zapamatuje, proč otevřená data text nedala (odpověď SPARQL, vlastnosti znění a fragmentů), a ukáže to v Provozu u upozornění „otevřená data nefungují“. Podle diagnostiky půjde upravit napojení na změněnou strukturu dat.
- **Provoz – upozornění:** vypnutá upozornění (e-mail ani Teams) jsou upozorněním, když existují povinnosti po termínu – s počtem a odkazem, kde upozornění zapnout. Dřív jen „Vypnuto“.

## 1.207.0

Zařazení serverů podle role a návod k agentům.

- **Bezpečnostní zóny → Návrh podle role serverů:** server, který inventář agenta CONTIX nebo sběrače ukazuje jako řadič domény nebo monitoring / SIEM, CONTIX navrhne přesunout do zóny Správa – kdo ho ovládne, ovládne celou síť (Tier 0). Ve ploché síti, kde podle IP padne vše do jedné zóny, tak analýza segmentace dává smysl. Vybraná aktiva dostanou zónu ručně; ručně zařazená nejsou předvybraná.
- **Dokumentace:** nový návod *Agenti, koncentrátory a sběrače ze serverů* (`docs/04_operations/agenti-instalace.md`) – stažení a ověření vydání, první instalace koncentrátoru a agenta (Linux, Windows), schválení, aktualizace, sběrač pro menší infrastrukturu, úklid a odinstalace, přechod ze sběrače na agenta, hardening podle ANSSI a STIG a řešení chybových hlášek. Odkaz je v nápovědě Koncentrátorů a v návodu ke sběrači.

## 1.206.0

Nálezy pro agenty CONTIX a přechod zón; poslední vydání agenta 0.6.0.

- **Agent CONTIX bez spojení** (nález monitoringu): schválený agent spárovaný s aktivem, který neposlal zprávu 7 a více dní – u serveru vysoká, jinak střední závažnost. **Agent CONTIX má starší verzi** (nízká): verze pod posledním vydáním agenta. Nálezy mají garanta, lhůtu, úkol a výjimku jako nálezy Wazuhu a po nápravě se samy uzavřou.
- **Agent posílá data přes koncentrátor v méně důvěryhodné zóně** (nález zón, střední): přechod zón, který mapa propojení označuje oranžově (ADR-284), je nově i v registru nálezů a v auditu segmentace.
- **Koncentrátory a agenti:** seznam zastaralých agentů s hotovým příkazem pro aktualizaci na Linuxu i Windows. Agent příkazy nepřijímá – aktualizaci spouští správce na serveru.
- Poslední vydání agenta je **0.6.0** (MAC adresy fyzických rozhraní, název programu ve výpisu tokenu). Mapa propojení podle něj hlásí zastaralé agenty a koncentrátory.

## 1.205.0

MAC adresy ze sběrače a agenta.

- **Sběrač ze serverů 1.3** posílá MAC adresy fyzických síťových rozhraní (rozhraní se zařízením v `/sys/class/net` – síťová karta, i virtio ve VM; bez bridgů, veth, tunelů a sítí Dockeru). **Agent CONTIX 0.6** posílá totéž (Linux i Windows).
- CONTIX je uloží k aktivu serveru a páruje podle nich server se stejným zařízením z jiných zdrojů – Wazuh, sken sítě, ručně evidované aktivum s MAC adresou. Dřív sběrač a agent MAC adresy neposílaly, takže se server ze sběrače se stejným serverem z Wazuhu pod jiným jménem nespároval.
- Starší sběrač a agent bez MAC adres fungují dál. Nový sběrač nainstalujete stažením instalátoru znovu (Administrace → Konektory → Sběrač ze serverů → Instalátor).

## 1.204.2

Oprava vydání 1.204.1: skript `infra/scripts/publish.sh` ztratil v repozitáři příznak spustitelnosti, takže by ho skript vydání odmítl. Příznak je zpět.

## 1.204.1

- **Duplicity aktiv:** u každého aktiva jsou zdroje discovery s názvem připojení a ID v cizím systému (např. „wazuh · Wazuh 5.0.0 · 001“, „collector · Linux-LAB“), takže je hned vidět, které aktivum je ze sběrače a které z Wazuhu.
- **Vydání:** `infra/scripts/publish.sh --scan-only` jen zkontroluje tajemství a interní údaje vydání (nic nezapíše). Skript vydání ji může spustit hned na začátku, takže nález zastaví vydání dřív, než se verze dostane do GitLabu a na server.

## 1.204.0

Koncentrátory a bezpečnostní zóny (ADR-284).

- **Koncentrátor má bezpečnostní zónu.** V Administrace → Konektory → Koncentrátory a agenti se u nového i stávajícího koncentrátoru vybírá zóna z katalogu bezpečnostních zón společnosti (např. Servery · důvěra 3). Bez volby ji CONTIX odvodí ze zóny aktiva serveru, na kterém koncentrátor běží. Dosavadní textová „zóna“ zůstává jako popisek.
- **Mapa propojení podle zón:** pruhy koncentrátorů jsou bezpečnostní zóny s úrovní důvěry a barvou zóny, seřazené od nejméně důvěryhodné. Koncentrátor bez zóny má v detailu informaci, kde ji nastavit.
- **Přechod zón:** agent v jiné zóně než jeho koncentrátor má v detailu důvod „posílá data přes koncentrátor v zóně …“. Upozornění (oranžově) jen u toku do méně důvěryhodné zóny nebo přes rizikovou hranici (do správy, OT); jinak informace.
- **Mapa bezpečnostních zón** ukazuje koncentrátory ve svých zónách s počtem agentů a u serveru s agentem v nápovědě koncentrátor, přes který hlásí; agent hlášený přes jinou zónu je označený ⇄.
- Oprava: po rozbalení „+ N dalších“ na mapě propojení zasahoval řádek „sbalit“ do další zóny.
- Instalační příkaz koncentrátoru v CONTIXu používá název programu z vydání (`--binary ./contix-agent-linux-amd64`).

## 1.203.6

Úprava: záložky modulu (např. Aktiva – Evidence aktiv … Duplicity), které se nevejdou na šířku okna.

- Po stranách řady záložek se objeví **šipky ‹ ›**, když jsou vlevo nebo vpravo další záložky; kliknutím se řada posune. Dřív šlo jen posouvat kolečkem nebo touchpadem a poslední záložky (Duplicity) byly napůl schované.

## 1.203.5

Oprava 1.203.3: **Duplicity aktiv** nabízely aktivum samo se sebou (např. `web01` × `web01`), když se jeho hostname shodoval s hostname OS uloženým z Wazuhu – typicky hned po sloučení agenta Wazuhu se serverem ze sběrače. Takovou dvojici nešlo vyřešit, sloučení aktiva se sebou samým CONTIX odmítá.

## 1.203.4

Oprava vydání 1.203.3: testy párování používaly adresy a jména z interní sítě – nahrazeny dokumentačními (192.0.2.0/24, `web01`).

## 1.203.3

Oprava 1.203.2: sběrač ani agent CONTIX MAC adresy nehlásí, takže párování s Wazuhem přes MAC nemohlo zabrat.

- **Agent Wazuhu pod jiným jménem** se spáruje s aktivem ze sběrače CONTIX, když hostname z inventáře OS odpovídá hostname aktiva **a** aktivum má IP, pod kterou je agent registrovaný ve Wazuhu. Klon se zastaralým hostname a jinou IP zůstává samostatný.
- Takto spárované aktivum si ponechá svůj hostname – synchronizace Wazuhu ho nepřepisuje na jméno agenta.
- **Duplicity aktiv** nabídnou dvojici, kde hostname OS z Wazuhu odpovídá hostname druhého aktiva (důvod „hostname OS odpovídá“), např. `agent_web01` a `web01`.

## 1.203.2

Oprava: agent Wazuhu a agent CONTIX na stejném serveru jako dvě aktiva.

- **Párování agenta Wazuhu registrovaného pod jiným jménem** (např. agent `agent_web01` na serveru `web01`): když inventář OS hlásí hostname existujícího aktiva a shoduje se fyzická MAC adresa nebo sériové číslo, Wazuh se připojí k tomuto aktivu. Samotné jméno z inventáře bez MAC dál nestačí – zastaralé jméno klonovaných agentů slévalo různé servery (v1.187.2).
- **MAC adresy virtuálních strojů QEMU/KVM** (`52:54:00:…`, libvirt, Proxmox) se berou jako identita zařízení. Dřív je CONTIX kvůli příznaku „lokálně spravovaná“ vyřadil spolu s MAC Dockeru a VPN klientů, takže se VM ze sběrače a z Wazuhu nespárovaly ani nenabídly v Duplicitách. MAC bridgů a veth rozhraní Dockeru dál identitou nejsou.
- Už vzniklou dvojici sloučíte v **Aktiva → Duplicity** (ponechte aktivum s vlastníkem; zdroj Wazuh i zranitelnosti se přesunou).

## 1.203.1

Oprava: agenti dvou různých Wazuhů v jednom aktivu.

- **Změna adresy Wazuh API u připojení** zahodí vazby jeho agentů na aktiva. ID agenta (001, 002…) je jedinečné jen v jednom Wazuhu – po přepnutí připojení na jiný manažer se agenti nového Wazuhu zapisovali do aktiv původních agentů se stejným ID a slévali různé servery do jednoho aktiva. Aktiva, zranitelnosti a alerty zůstanou, další synchronizace agenty spáruje znovu (jméno, MAC, sériové číslo).
- **Znovu spárovat agenty:** nové tlačítko u připojení Wazuhu (Administrace → Konektory) pro ruční opravu již slitých aktiv; zapisuje se do auditu.
- **Manažer Wazuhu (agent 000)** už v kartě aktiva neukazuje poslední spojení „01.01.10000“, ale čas synchronizace.

## 1.203.0

Rozsah platnosti dokumentů – fáze 4: přijetí dokumentace a upozornění ([ADR-283](docs/05_decisions/ADR-283-rozsah-platnosti-dokumentu.md)).

- **Evidence přijetí:** v kartě rozsahu společnost zaeviduje přijetí dokumentu skupiny – datum, rozhodnutí statutárního orgánu (vlastní dokument, např. 00.14) a přijetí „v platném znění“ nebo konkrétní verze. Při novější platné verzi ukáže „přijato ve verzi X, platná Y“.
- **Upozornění:** manažer kybernetické bezpečnosti společnosti má v Mých povinnostech a v souhrnu e-mailem položku *Přijetí dokumentů skupiny* s počtem a označením dokumentů, které ve společnosti platí a nejsou přijaté (nebo byly přijaté ve starší verzi).
- **Výchozí rozsah složky:** volba *Nové dokumenty ve složce platí pro celou skupinu* – nový dokument ve složce (i importem bez sloupce Platí pro) dostane rozsah Celá skupina.
- **Zeptej se dokumentace:** hledá i v dokumentech skupiny, které ve společnosti platí.

## 1.202.0

Rozsah platnosti dokumentů – fáze 3: vazby a pokrytí požadavků ([ADR-283](docs/05_decisions/ADR-283-rozsah-platnosti-dokumentu.md)).

- **Vazby z karty záznamu:** na kartě procesu, aktiva, rizika, dodavatele a opatření lze v sekci Dokumentace navázat platný dokument skupiny (např. směrnici holdingu) a vazbu zrušit; stačí oprávnění měnit záznam. Úprava dokumentu v holdingu tyto vazby nesmaže.
- **Nadřazený dokument:** vlastní dokument dceřiné společnosti může mít jako nadřazený dokument skupiny s rozsahem platnosti; přesun dokumentu do jiné společnosti takovou vazbu zachová.
- **Pokrytí požadavků:** sdílený dokument se započítá do pokrytí společnosti. Oddíly vyhlášky 409 holdingu se u společnosti s vyhláškou 410 převedou přes převodník (označeno „odvozeno z vyhl. 409 (orientačně)“); 410 → 409 se nepřevádí.
- **Požadavky naší společnosti:** společnost v kartě rozsahu určí, které požadavky jejího rámce sdílený dokument pokrývá; mají přednost před převodem a zobrazí se i v prohlášení o aplikovatelnosti.
- Hodnocení AI sdíleného dokumentu je ve společnosti „neposouzeno“ a hromadné hodnocení ho vynechá (přijde ve fázi 4).

## 1.201.0

Rozsah platnosti dokumentů – fáze 2: seznámení ve skupině ([ADR-283](docs/05_decisions/ADR-283-rozsah-platnosti-dokumentu.md)).

- **Seznámení ve společnostech rozsahu:** zaměstnanci společností, pro které dokument platí, dostanou úkol k seznámení, vidí dokument v portálu, mohou absolvovat test a potvrdit seznámení; nová verze v holdingu (s opakováním) vyvolá nové seznámení i u nich.
- **Okruh v cílové společnosti:** výchozí jsou všichni její zaměstnanci; společnost ho v kartě rozsahu zúží na své útvary a funkční místa (*Upravit okruh*).
- **Přehled seznámení po společnostech:** u osob v detailu dokumentu je společnost a filtr; čtenář ze společnosti rozsahu vidí jen své lidi a seznam i monitor opatření počítají seznámení za danou společnost.
- **Změna chování – okruh „Všichni“:** u dokumentů znamená jen zaměstnance vlastní společnosti (dřív i dceřiných společností, které ale dokument neviděly). Dokumentům holdingu bez rozsahu platnosti tak v dceřiných společnostech zmizí povinnost seznámení – **Kvalita dat** je vypíše (*Dokumenty s okruhem „Všichni“, které dřív platily i pro dceřiné společnosti*) a umí jim hromadně nastavit rozsah *Celá skupina*. Bezpečnostní role a vedení v okruhu se nově berou jen z vlastní společnosti dokumentu.
- **Import dokumentace:** nové sloupce **Platí pro** (`skupina` / prázdné / IČO nebo názvy společností oddělené `;`) a **Okruh dotčených osob** (`Všichni` / útvary a funkční místa oddělené `;`); neznámé společnosti a útvary hlásí náhled jako varování. Bez sloupce se rozsah ani okruh nemění.

## 1.200.0

Rozsah platnosti dokumentů ve skupině společností – fáze 1 ([ADR-283](docs/05_decisions/ADR-283-rozsah-platnosti-dokumentu.md)).

- **Rozsah platnosti dokumentu:** nová karta v detailu dokumentu – *Jen vlastní společnost*, *Celá skupina* (všechny dceřiné společnosti, i později založené) nebo *Vybrané společnosti* (dceřiné a sesterské společnosti skupiny). Dokument zůstává v jedné vlastní společnosti; rozsah mění jen ona. Rozšíření přísně důvěrného dokumentu vyžaduje potvrzení, každá změna je v auditním logu.
- **Ve společnostech rozsahu jen pro čtení:** dokumenty jsou v seznamu se štítkem vlastníka, ve virtuální složce *Sdílené dokumenty skupiny* (podle vlastníka a jeho složek) a ve filtru Vlastní / Sdílené. Čtenář vidí platnou a nahrazené verze, soubory, PDF a porovnání verzí; okruh a seznámení, připomínky, opatření a požadavky vlastní společnosti nevidí a vazby vidí jen na své záznamy. Úpravy, nové verze, oběh, úprava v Office, skartace i změna rozsahu vrací ze sdílené společnosti 403.
- **Vazby dokumentu po společnostech:** úprava dokumentu nahrazuje jen vazby na záznamy vlastní (a nadřazené) společnosti; vazby jiných společností se nesmažou.
- **Sdílená politika se počítá** v kontrolním seznamu nastavení, v průvodci (výchozí politika se nezakládá) a u dokumentů navázaných na aktivum.
- Přesun dokumentu do jiné společnosti rozsah zachová.
- Migrace nic automaticky nesdílí. Seznámení ve společnostech rozsahu, import sloupců „Platí pro“ a „Okruh dotčených osob“ a pokrytí požadavků s převodem § 409 → § 410 přijdou v dalších verzích.

## 1.199.0

Podpora Wazuhu 5.0 vedle Wazuhu 4.x ([ADR-282](docs/05_decisions/ADR-282-podpora-vice-verzi-wazuhu.md)).

- **Verze u připojení:** nové pole *Verze Wazuhu* (zjistit automaticky / 4.x / 5.x). Verze se čte z Wazuh API při testu a synchronizaci a je vidět u připojení. Bez zjištění platí 4.x – stávající připojení fungují beze změny.
- **Adaptační vrstva:** dotazy nad alerty (návrhy událostí, SOC fronta, hledání hrozeb, IOC, threat intel, ladění pravidel) se pro Wazuh 5 převádějí na schéma findings (`wazuh-findings-v5-*`) a výsledky zpět; převedené alerty ze 4.x se čtou beze změny.
- **Inventář, SCA a katalog pravidel** se u Wazuhu 5 čtou z indexeru (API už `/syscollector`, `/sca` ani `/rules` nemá); zranitelnosti se párují přes `wazuh.agent.id`. Indexer je u Wazuhu 5 povinný – synchronizace bez něj skončí srozumitelnou chybou.
- **Závažnost:** slovní úroveň Wazuhu 5 se převádí na číslo (informační 3, nízká 5, střední 8, vysoká 11, kritická 14); minimální závažnost alertů se u Wazuhu 5 volí slovem.
- **Omezení Wazuhu 5:** blokace IP z CONTIXu není k dispozici (formulář zásahu na to upozorní) a export ladění pravidel do XML platí jen pro 4.x (upozornění v ladění pravidel).
- **Smíšené prostředí:** verze manageru se bere z API (Wazuh 5 nemá agenta 000); agent starší hlavní verze je označen *čeká na upgrade*.
- Dokumentace: instalace (kap. 8.1), discovery, návrhy událostí, monitoring; nápověda Konektorů a ladění pravidel (CZ i EN).

## 1.198.0

Hardening zařízení patří k aktivům.

- **Aktiva → Hardening:** seznam zařízení, která hlásí sběrač nebo agent CONTIX – servery, stanice i notebooky – se skóre hardeningu a nálezy je nová záložka Aktiv. Samostatná položka menu „Servery“ z 1.196.0 zmizela; agent neběží jen na serverech a stránka je přehled hardeningu, ne evidence serverů. Stará adresa `/servers` přesměruje na záložku.
- **Drobečková navigace** v detailu zařízení vede Aktiva › Hardening › název zařízení. Stránka Zjišťování a import odkazuje na záložku.
- **Neutrální názvy:** „Zařízení ze sběrače a agentů“, „Hardening zařízení“, „Detail zařízení“ místo „serveru“.

## 1.197.0

Čitelnost.

- **Hodnoty kontrol Windows s významem:** úroveň NTLM („3 – odesílá jen NTLMv2“), dotaz UAC („5 – souhlas jen u programů mimo Windows“), vzdálená plocha („vrstva TLS, šifrování vysoké“), podepisování SMB („server vyžaduje, klient nevyžaduje“), anonymní výčet, LM hash, jednotky u hesel a uzamčení („8 znaků“, „po 5 pokusech“, „90 dní“) a velikost logu v MB.
- **Nuly bez barvy:** v detailu serveru je nula nálezů šedě, červeně a oranžově jen skutečné nálezy.
- **Detail serveru:** Machine ID se zobrazí celé a jde zkopírovat; „Spuštěn“ bez prázdného „(—)“; výběr profilu metodiky pod popiskem.
- **Nálezy:** priorita se píše „priorita 28“ (dřív „P28“, šlo zaměnit s lhůtami P1–P3); název serveru pod nálezem se neopakuje, když je ve sloupci Aktivum; filtry mají celé popisky.
- **Aktiva:** méně častá kritéria (zdroj, útvar, vlastník, štítek) jsou za tlačítkem **Filtry** s počtem aktivních – seznam začíná výš.
- **Přehled:** souhrnná čísla (míra shody, nepřijatelná rizika, zranitelnosti, povinnosti po termínu) jsou nahoře, před přehledem týdne.

## 1.196.0

Navigace a orientace.

- **Servery mají vlastní položku v menu** (Evidence → Servery) se seznamem serverů ze sběračů a agentů. Drobečková navigace v detailu serveru vede na Servery. Stránka „Discovery & import“ se jmenuje česky **Zjišťování a import** a na seznam serverů odkazuje.
- **Méně položek v menu:** Mapy a půdorysy, Bezpečnostní zóny a Lokality jsou záložky Aktiv (Lokality nově i jako záložka), ne samostatné položky menu.
- **Uspořádání menu podle role** (nabídka uživatele → Uspořádání menu): manažer kybernetické bezpečnosti, správce IT, auditor, vše rozbalené nebo sbalené. Rozbalí jen skupiny, se kterými role pracuje; nastavení platí v prohlížeči.
- **Jednotné hlavičky detailů:** tlačítko přesunu do jiné společnosti má popisek „Přesunout“ (dřív jen ikona ⇄), Upravit je vždy poslední vpravo, štítky rizika jsou pod hlavičkou jako u aktiva. V Moje práce se záložka jmenuje „Moje úkoly a akce“ (odlišení od celé stránky Akce a úkoly).

## 1.195.0

Opravy z prohlídky rozhraní.

- **Nápověda je v horní liště** (otazník vedle zvonku). Plovoucí tlačítko vpravo dole překrývalo obsah stránek, např. hodnoty kontrol hardeningu.
- **Stejný server ze dvou sběračů je jeden záznam.** Když server se stejným Machine ID začne hlásit jiný sběrač nebo koncentrátor stejné společnosti (např. přechod ze skriptu na agenta), záznam se k němu přesune i s nálezy, úkoly a historií. Server tak není v mapě propojení ani v nálezech dvakrát. Bez Machine ID (jen podle názvu) se servery nespojují.
- **Čeština místo angličtiny:** kontext hardeningu ukazuje „kritičnost střední“ a název druhu zóny (dřív „kritičnost medium“); hodnoty auditu Windows jsou česky („Uzamčení účtu: úspěch“ místo „account lockout: success“); neexistující stránka ukáže českou stránku „Stránka neexistuje“ s odkazem na přehled (dřív holé „Not Found“).
- **Přehled si neodporuje:** „Dnes pro vás“ říká, že vám osobně nic nečeká, a když má společnost povinnosti po termínu, upozorní na ně (dřív „Nic nečeká – vše je hotovo“ vedle povinností po termínu).
- **Tmavý režim:** odkazy jsou barevné (dřív téměř bílé a nešly odlišit od textu).
- **Mapa propojení:** dlouhé hodnoty v panelu (systém, otisk klíče) se zalamují a panel nepřetéká mimo obrazovku.

## 1.194.2

- Nejnovější verze agenta je 0.5.0 (agent pro Windows – Windows Server 2016+, Windows 10/11). Agenti se starší verzí jsou v mapě propojení označeni jako zastaralí; aktualizace instalačním skriptem z vydání agenta (`install-agent.sh` na Linuxu, `install-agent.ps1` na Windows).

## 1.194.1

- Mapa propojení a přehled agentů už neoznačují jako zastaralého agenta sestaveného z gitu po vydané verzi (např. 0.4.0-3-geea336d = 3 commity po 0.4.0). Takové sestavení se bralo jako předběžná verze 0.4.0, a tedy starší než 0.4.0.

## 1.194.0

Hardening: komentář AI podle role serveru.

- **Komentář AI k hardeningu** v detailu serveru: pořadí oprav podle role serveru (řadič domény, webový server, databáze…), zóny, dostupnosti z internetu a kritičnosti. AI seskupí kontroly řešené jednou změnou, napíše poznámky k roli a upozorní, co může oprava rozbít (např. starší klienti po vypnutí NTLM). Kontroly v krocích se dají rozkliknout.
- **Služby serveru** podle naslouchajících portů a procesů (web, databáze, pošta, DNS, VPN, kontejnery, vzdálená správa) – vidět jsou i u skóre hardeningu.
- Do modelu jde jen popis role, zóny a nesplněné kontroly zvoleného profilu metodiky – ne název serveru, IP adresy, zjištěné hodnoty ani název zóny. Odkazy na kontroly se ověřují, neznámé se zahodí.
- Rozbor se uloží u serveru (vidí ho tým) a karta upozorní, když od něj přibyly nesplněné kontroly. Úkoly z kroků vznikají jen tlačítkem – řešitel je technický garant aktiva, krok s jednou kontrolou se naváže na nález hardeningu.

## 1.193.0

Hardening: vazba kontrol na ANSSI BP-028 a DISA STIG.

- U kontroly hardeningu jsou **metodiky**: doporučení ANSSI BP-028 v2.0 (R-číslo a úroveň minimal / intermediary / enhanced) a ID z DISA STIG – Ubuntu 22.04 LTS (V2R8), RHEL 9 (V2R10) a Windows Server 2022 (V2R11) podle systému serveru. Vazby pro Linux vycházejí z projektu ComplianceAsCode, pro Windows ze SCAP benchmarku DISA.
- **Profil metodiky** v detailu serveru: všechny kontroly CONTIX, ANSSI BP-028 (minimal, intermediary, enhanced – vyšší úroveň zahrnuje nižší) nebo DISA STIG. Seznam kontrol, skóre a pořadí oprav se počítají jen z kontrol zvoleného profilu. Profil je v adrese stránky, odkaz jde poslat.
- Vazba znamená související požadavek – prahové hodnoty CONTIX se mohou lišit (např. STIG pro Windows chce nejvýš 3 neúspěšná přihlášení, CONTIX 5). Kontejnery a několik kontrol (např. LLMNR, ochrana LSA, NLA u vzdálené plochy) zatím vazbu nemají, protože v těchto metodikách odpovídající požadavek není.
- Microsoft Security Baseline zatím vazbu nemá – soubory baseline nebylo z čeho ověřit.

## 1.192.0

Hardening: vlastní katalog kontrol CONTIX bez odkazů na CIS Benchmark.

- Kontroly hardeningu (Linux, Windows, kontejnery) už neuvádějí čísla kapitol CIS Benchmark a nepíší se jako „podle CIS“. U každé kontroly je místo toho **oblast nastavení** (např. OpenSSH – sshd_config, sysctl, PAM, rozšířené zásady auditu Windows, zabezpečení Dockeru) a vazba na vyhlášku 409 nebo doporučení NÚKIB, kde ji kontrola má. Popisek v detailu kontroly je „Oblast a předpis“.
- Kontroly, výpočet skóre, vazby na požadavky rámců (včetně CIS Controls v8.1) i nálezy zůstávají stejné.
- Výsledky Wazuh SCA (politiky dodávané s Wazuhem) a rámec CIS Controls v8.1 se nemění.

## 1.191.0

Hardening: typy útoků a priorita oprav podle kontextu serveru.

- **Útok u každé kontroly hardeningu**: jak se nesplnění zneužívá v praxi a techniky MITRE ATT&CK s odkazem na attack.mitre.org – u Windows i u hlavních kontrol pro Linux (SSH, účty, firewall, audit, kontejnery).
- **Zneužíváno ve světě**: kde kontrola chrání před konkrétní zranitelností (EternalBlue u SMBv1, BlueKeep u RDP bez NLA, PrintNightmare u tiskové fronty), ukáže CONTIX z katalogu CISA KEV, že je zneužívaná ve světě, případně ransomwarem.
- **Skóre v kontextu a pořadí oprav**: skóre podle CIS zůstává pro porovnání serverů; vedle něj je skóre, ve kterém nesplněné kontroly váží víc podle zóny serveru (DMZ, internet, OT, správa), dostupnosti z internetu, kritičnosti aktiva, role serveru (u řadiče domény účty a krádež hesel) a zneužívání ve světě. Karta **Pořadí oprav** ukazuje deset nejdůležitějších nesplněných kontrol s důvodem vyšší priority.

## 1.190.2

Oprava: detail nálezu serveru z registru nálezů.

- Kliknutí na nález serveru (v registru nálezů, v detailu serveru i na kartě aktiva) otevřelo jen detail serveru a nález bylo nutné hledat. Nález hardeningu teď otevře záložku **Hardening** s rozbalenou kontrolou (očekávaný stav, zjištěná hodnota, proč to vadí, jak to opravit). Ostatní nálezy otevřou záložku **Nálezy** s rozbaleným popisem a postupem opravy.

## 1.190.1

Opravy po prvním ověření agenta pro Windows na řadiči domény v laboratoři.

- Inventář serveru se zahodil, když agent poslal víc než 5 000 položek jednoho druhu. Řadič domény hlásil přes 5 000 soketů UDP serveru DNS a server pak v CONTIXu zůstal bez dat. Příliš dlouhé seznamy (porty, služby, účty, balíčky, plánované úlohy) se teď zkrátí na nejvyšší povolený počet a inventář se uloží.
- Kontrola „SMBv1 je vypnutý“ hlásila nesplnění na Windows Server 2019 a novějším, kde SMB 1.0 vůbec není nainstalované. Bez klienta SMB 1.0 a bez nastavení serveru se kontrola teď bere jako splněná („SMB 1.0 nenainstalováno“).

## 1.190.0

Servery s Windows: kontroly hardeningu a příprava na agenta pro Windows.

- **Kontroly hardeningu pro Windows**: 39 kontrol podle CIS Microsoft Windows Server Benchmark (Level 1) a doporučení Microsoftu – politika hesel a uzamčení účtů, Guest a vestavěný Administrator, UAC, ochrana LSA, WDigest, LM hash a NTLMv2, anonymní výčet, firewall ve všech profilech, SMBv1 a podepisování SMB, vzdálená plocha (NLA, TLS), LLMNR, Defender (ochrana v reálném čase, stáří signatur, počet výjimek), agent detekce, rizikové služby, auditní politika, velikost bezpečnostního logu, záznam skriptů PowerShell, automatické aktualizace, čekající restart a Secure Boot. Každá kontrola má vazbu na požadavky vyhlášek 409/410, ISO 27001 a CIS Controls, takže slouží jako důkaz k opatřením a v monitorech hardeningu (u kontroly je označení „Windows:“).
- Server s Windows se vyhodnocuje jen kontrolami pro Windows, linuxový jen linuxovými – skóre se nemíchá.
- Inventář serveru zná firewall Windows (profily, počet pravidel) – server s Windows už nehlásí „firewall chybí“.
- Data posílá agent pro Windows (contix-agent 0.5.0), který vyjde po ověření v laboratoři.
- Verze agentů se zobrazuje jednotně bez „v“ (0.4.0), za aktuální verzi agenta se považuje 0.4.0 – starší agenti jsou na mapě propojení označení jako zastaralí.

## 1.189.1

Oprava: aktualizace serveru instalovaného rootem.

- `update.sh` spouštěl `git pull` pod uživatelem, který zavolal `sudo`. Na serveru, kde repozitář v `/opt/contix` patří rootovi a uživatel do složky nevidí, aktualizace po záloze skončila chybou `fatal: not a git repository`. `git pull` teď běží pod vlastníkem repozitáře (root nebo uživatel se svým klíčem ke GitLabu) a při jeho selhání se aktualizace zastaví – dřív pokračovala sestavením staré verze.
- Servery se starší verzí aktualizujte jednou z rootovského shellu: `sudo -i`, `cd /opt/contix`, `env -u SUDO_USER ./infra/scripts/update.sh`. Další aktualizace už fungují obvyklým příkazem.

## 1.189.0

Pravidla výjimek u zranitelností.

- **Pravidla výjimek** (*Zranitelnosti → Přehled oprav → Pravidla výjimek*): výjimka nebo „falešně pozitivní“ pro kombinaci CVE, produktu a verze na všech aktivech organizace (volitelně i dceřiných společností) najednou. Hodí se, když skener chybně hlásí stejnou zranitelnost na mnoha počítačích – např. Wazuh špatně vyhodnotí verzi programu.
- Verze může být **jen tato**, **tato a novější**, nebo **všechny**. Starší, skutečně zranitelné verze tak zůstanou otevřené; náhled před uložením ukáže, kolik nálezů na kolika aktivech pravidlo zasáhne a které jiné verze vynechá.
- S volbou **automaticky použít na nové nálezy** se pravidlo použije po každé synchronizaci Wazuhu a Action1, po importu skenu, z CI/CD i DefectDojo. Platnost „do“ – po ní se nálezy znovu otevřou. Vypnutí nebo smazání pravidla vrátí jím označené nálezy mezi otevřené.
- U otevřeného nálezu je nové tlačítko **Pravidlo…**, které pravidlo předvyplní z CVE, produktu a verze nálezu. Nález, který u pravidla ručně znovu otevřete, pravidlo už neoznačí.

## 1.188.3

Oprava: seznam aktiv v Safari po návratu z jiné stránky.

- V Safari se po návratu na seznam aktiv (z detailu aktiva, z Procesů…) zobrazila tabulka s prázdnými řádky a obsah naskočil až po chvíli. Příčinou byla chyba vykreslování v Safari: během obnovy dat na pozadí měla tabulka poloprůhledné tělo (`<tbody>`) a Safari jeho řádky nevykreslilo. Indikace obnovy je teď na obalu tabulky. Totéž v tabulce zranitelností.
- Ztlumené neaktivní řádky (vypnuté segmenty, certifikáty, monitoring, neaktivní hrozby v katalogu, zrušené požadavky auditu, uzavřené projekty, neaktivní přístupy a kampaně) mají ztlumení na buňkách místo na celém řádku – ze stejného důvodu.
- Nová kontrola v testech hlídá, aby se průhlednost na části tabulky znovu neobjevila.

## 1.188.2

Opravy panelu Stav aktiva a načítání z Wazuh Indexeru.

- **Zranitelnosti v panelu**: u aktiva s tisíci zranitelností ukazoval panel nejvýš 5000 a počty nesouhlasily se zbytkem karty. Počty teď počítá databáze ze všech záznamů (stejně jako na aktivu a v seznamu, tj. se známou závažností) a načítá jen řádky, které panel zobrazí – panel se u velkých aktiv i rychleji vykreslí. Zranitelnosti, které Wazuh ještě nevyhodnotil (*Pending evaluation*), jsou uvedené zvlášť.
- **Agent a data** ukazuje všechny zdroje aktiva: agenta CONTIX (i když se k aktivu váže jen jménem hostitele) a koncentrátor, přes který hlásí, sběrač inventáře, Wazuh, Action1, sken sítě… u každého kdy se naposledy ozval a odkaz na detail serveru.
- **Hardening** u serveru jen se sběračem ukáže *Bez dat* s vysvětlením (kontroly sbírá agent CONTIX od verze 0.3) místo toho, aby dlaždice chyběla.
- Nová dlaždice **Nálezy**: otevřené nálezy konfigurace serveru ze sběrače a nálezy bezpečnostních testů.
- **Wazuh Indexer**: počet záznamů se nově vyžaduje přesný (`track_total_hits`). Dosud mohl indexer ohlásit jen zaokrouhlený odhad a kontrola, že se načetlo vše, pak neplatila. V protokolu synchronizace je vidět i počet skutečně přečtených záznamů.

## 1.188.1

Oprava: rozvržení v užším okně.

- **Řádky záložek** (podsekce modulů, např. *Aktiva → Bezpečnostní zóny*, záložky na kartách záznamů, v Identitě, Auditech, ISMS a Kontinuitě): v Safari s trvale zobrazenými posuvníky překrýval posuvník text záložek. Posuvník je skrytý, okraj se skrytými záložkami plynule vybledne, řádkem jde posouvat kolečkem myši i na trackpadu a aktivní záložka se sama posune do viditelné části.
- **Obsah stránky se zúží na šířku okna**: dosud ho mohl roztáhnout nejširší prvek (řádek záložek, filtr) – vpravo se pak ořízl popis stránky a tlačítka se zbytečně zalomila pod záložky. Opraveno v rozvržení aplikace i v záhlaví stránky Bezpečnostní zóny.
- Další místa, která v úzkém okně přetékala: filtry katalogu hrozeb a zranitelností (výběr zdroje), filtry seznamu zranitelností (na užší obrazovce ve dvou sloupcích), dlaždice tříd rizika v AI Act (dlouhý štítek se zalomí). Tabulky v kartách (31 míst) se v úzkém okně posouvají do strany místo oříznutí.
- Nový automatický test projde všech 74 hlavních obrazovek v okně širokém 900 px a hlídá, že nic nepřetéká.

## 1.188.0

Přehledná karta aktiva: stav na jednom místě.

- **Panel Stav aktiva** nahoře na kartě aktiva (nahrazuje barevný pruh se semaforem, je vidět ve všech záložkách). Dlaždice s barvou podle stavu, kliknutím se rozbalí detail s odkazy dál; dlaždice bez dat nebo bez oprávnění se nezobrazí:
  - **Agent a data** – agent CONTIX a agent Wazuhu (online / neozývá se, verze, kdy naposledy), poslední inventář a další zdroje.
  - **Hardening** – skóre a nejzávažnější nesplněné kontroly s odkazem na všechny kontroly.
  - **Zranitelnosti** – počty podle závažnosti a priority, po termínu opravy, nejvyšší EPSS, pět nejdůležitějších.
  - **Aktivně zneužívané (KEV)** – u každé zranitelnosti z katalogu CISA KEV *co říká katalog* (výrobce a produkt, popis útoku, zneužívání ransomwarem, CWE, požadovaná náprava, termín CISA) a *co se děje u vás* (kterého balíčku se týká, termín opravy, alerty SOC na aktivu za 90 dní, které CVE zmiňují nebo byly vyhodnoceny jako pokus o zneužití).
  - **Incidenty** – otevřené incidenty aktiva a počet za 12 měsíců.
  - **Rizikovost** – napojená rizika, nejvyšší a zbytková úroveň, rizika nad apetitem.
  - **Záznam a dokumentace** – úplnost záznamu podle druhu aktiva (vlastník, technický garant, CIA, zóna, umístění, popis, posouzení rozsahu, riziko, dokumentace), dokumenty po termínu přezkumu, otevřené úkoly.
- Katalog CISA KEV se nově ukládá i s výrobcem, produktem, popisem útoku, požadovanou nápravou a CWE – vidět je také v detailu CVE. U existujících instalací se doplní při příští aktualizaci katalogu (automaticky jednou denně, nebo *Zdroje hrozeb → Stáhnout nyní*).
- API: `GET /api/assets/:id/status`. Migrace 0165 (nové sloupce `vuln_intel`). ADR-275.

## 1.187.2

Opravy konektoru Wazuh (podle hlášení z provozu u zákazníka).

- **Párování agentů**: aktivum z Wazuhu se nově identifikuje podle registrovaného jména agenta, ne podle hostname z inventáře OS. Starý (vypnutý) agent měl v inventáři hostname jiného serveru, a CONTIX proto spojil dva různé servery do jednoho aktiva a přiřazoval mu historické, už opravené zranitelnosti. Odlišný hostname z inventáře zůstane pro informaci v atributu `wazuh.osHostname`. Dříve chybně spojená aktiva se rozdělí při příští synchronizaci aktiv (oprava z v1.103.1) a staré zranitelnosti se uzavřou při následující synchronizaci zranitelností.
- **Import zranitelností**: Wazuh u některých CVE posílá datum s rokem 0000, které PostgreSQL odmítne, a synchronizace zranitelností mohla selhat. Nesmyslné datum (před rokem 1970 nebo po roce 9999) se nově uloží jako prázdné.
- Pokud jste obě opravy drželi jako vlastní úpravu zdrojového kódu, po aktualizaci na 1.187.2 ji můžete zahodit – řešení je shodné.

## 1.187.1

Oprava: test obnovy zálohy selhával při vytváření indexu vektorů.

- Obnova (`restore.sh`, automatický test obnovy i skutečná obnova) skončila chybou *could not resize shared memory segment … No space left on device* u indexu `record_vectors_hnsw_768`: paralelní sestavení indexu HNSW potřebuje víc sdílené paměti, než má kontejner databáze (výchozí 64 MB). Obnova teď staví indexy bez paralelních pracovníků (`max_parallel_maintenance_workers=0`) a kontejner databáze má 512 MB sdílené paměti (`shm_size`).
- Změna `shm_size` se projeví po znovuvytvoření kontejneru databáze (`update.sh` / `docker compose up -d`) – krátký výpadek databáze při aktualizaci.

## 1.187.0

Srozumitelnější pojmy řízení rizik.

- **Nápověda k pojmům**: tečkovaně podtržená slova vysvětlí pojem po najetí myší nebo fokusu klávesnicí – *Profil schopností* a *Slabé a částečné schopnosti* v Modelu prostředí, *Nízká jistota*, *Deklarace* u schopnosti, *Nejhorší ve větvi* v hierarchii, *Bariéry* v bow-tie; štítky úrovní řízení (strategické / oblastní / provozní) a štítek *Návrh z větve* vysvětlí, co znamenají.
- **Rizika → Postup → Slovníček pojmů**: 16 pojmů (schopnost, signál, scénář z dat, strategické / oblastní / provozní riziko, větev, návrh z větve, podnět k přehodnocení, KRI, apetit, bariéra, zbytkové riziko, ALE, nízká jistota, deklarace) srozumitelně i pro vlastníka rizika, který není bezpečák. Česky i anglicky.
- Anglická nápověda doplněna o segmentaci ze zón (1.177), účinnost bariér (1.178) a model pro další systémy řízení (1.179).
- ADR-274.

## 1.186.0

Doporučené ukazatele rizik jedním kliknutím.

- **Detail rizika → Ukazatele (KRI) → Doporučené ukazatele**: u rizika ze scénářů z dat (a u oblastí a strategického rizika Modelu prostředí) CONTIX nabídne automatické ukazatele podle schopností, které riziko zmírňují, s výchozími prahy a dnešní hodnotou z dat – např. *Koncová zařízení bez EDR* (varování 5 %, překročení 15 %), *Privilegované účty bez MFA* (1 / 3), *Servery a síťová zařízení bez sběru logů* (10 % / 30 %). *Přidat* / *Přidat všechny* založí ukazatele se zdrojem z dat CONTIX; už založené se nenabízejí. Jen pro toho, kdo smí riziko upravovat.
- API: `GET /api/risks/:id/kris/suggest`. Výběr schopností rizika je společný s bow-tie (v1.178). ADR-273.

## 1.185.0

Zpráva pro vedení s trendem a pravidelným rozesíláním.

- **Trend**: zpráva ukazuje u klíčových čísel změnu oproti minulému měsíci (▲ horší červeně, ▼ lepší zeleně, = beze změny) a u strategických rizik šipku, když se nejhorší úroveň větve změnila. Měsíční stav se uloží při každém vytvoření zprávy (jeden záznam za měsíc, 24 měsíců).
- **Rizika → Hierarchie → Rozesílání**: měsíční odesílání e-mailem – zapnutí, den v měsíci (1–28), příjemci, jazyk (čeština / angličtina). Příloha Word, s převodní službou i PDF; v těle klíčová čísla se změnou. *Odeslat teď*. Odesílá plánovač upozornění jednou za měsíc; stav posledního odeslání je vidět. Bez nastaveného e-mailu upozornění.
- Náhled zprávy zůstává v *Zpráva pro vedení (1 strana)* (tisková stránka).
- API: `GET/PUT /api/risks/strategic-report/schedule`, `POST …/schedule/send`; historie i plán v nastavení společnosti (bez migrace). ADR-272.

## 1.184.0

Simulace „co kdyby“ s předvolbami a uložením.

- **Model prostředí → Co kdyby**: předvolby jedním kliknutím – *MFA všude*, *EDR na všech stanicích*, *SIEM a detekce*, *Segmentace a firewall*, *Záplatování a hardening*, *Otestovaná obnova*, *Ověření dodavatelé*, *Výpadek EDR (licence)*; nastaví schopnosti a hned spočítají dopad.
- **Uložit simulaci** pod názvem (`risks:write`): uloží se nastavení i výsledek (strategické riziko před/po, počty, ALE), kdo a kdy. Seznam uložených simulací s *Načíst* a *Smazat*; nejvýš 20 na společnost.
- **Zpráva pro vedení** ukazuje tři nejnovější uložené simulace – podklad k rozhodnutí o investici.
- API: `GET/POST /api/risks/scenarios/model/simulations`, `DELETE …/:id` (uloženo v nastavení společnosti, bez migrace). ADR-271.

## 1.183.0

Akce přímo z problému.

- **Profil schopností → Co s tím**: schopnost, která není silná, ukáže konkrétní kroky z dat s odkazem na místo, kde se dělají – např. *Nasaďte agenta (EDR / Wazuh) na 12 koncových zařízení bez něj*, *Zapněte MFA 8 uživatelským účtům*, *Přesuňte 2 aktiva do správné bezpečnostní zóny*, *Rozdělte síť alespoň do dvou zón*, *Otestujte obnovu 3 kritických procesů*, *Zapněte sběr logů na 5 serverech*. Bez dat: připojit zdroj nebo vyplnit deklaraci.
- **Bow-tie → Naplánovat test**: u opatření s neověřenou nebo neúčinnou účinností založí test účinnosti (provozní, inspekce, termín za 30 dní) a nabídne odkaz na něj. Jen s oprávněním testovat nebo spravovat opatření.
- **Model prostředí (ISO 9001/14001/45001/50001)**: bez vzorového katalogu tlačítko *Doplnit vzorový katalog* přímo na stránce (oprávnění ke katalogu).
- ADR-270.

## 1.182.0

Moje rizika dnes – vše, co má vlastník rizika vyřídit, na jednom místě.

- **Rizika → Moje rizika dnes** (první položka menu rizik): rizika pozic, které uživatel zastává, ve čtyřech kartách – *K přehodnocení* (podněty nebo propadlé pravidelné hodnocení; *Potvrdit beze změny* se zdůvodněním přímo na stránce, nebo *Přehodnotit*), *Ukazatele k zapsání* (ruční KRI bez aktuální hodnoty; hodnota se zapíše jako dnešní měření, desetinná čárka funguje), *Akce po termínu* (*Hotovo*) a *Čeká na rozhodnutí o zvládání* (rizika nad apetitem bez zvoleného zvládání).
- Správce rizik (`risks:write`) přepne na *Všechna rizika* společnosti. Bez zastávané pozice stránka vysvětlí, jak vlastnictví nastavit.
- **Oprava**: zpráva pro vedení (1.180) počítala podněty k přehodnocení vždy jako 0 – nyní je načítá stejně jako registr rizik.
- API: `GET /api/risks/today[?all=1]`. ADR-269.

## 1.181.0

Průvodce řízením rizik.

- **Rizika → Postup** (první položka menu rizik): devět kroků – primární aktiva s C/I/A, profil schopností, scénáře z dat, strom rizik, vlastníci, hodnocení provozních rizik, zvládání vysokých a kritických rizik, ukazatele (KRI), zpráva pro vedení. U každého stav z dat („Rizika bez vlastníka: 3 z 12“), co krok znamená a tlačítko na místo, kde se dělá; první nehotový krok je zvýrazněný. Ukazatel postupu nahoře.
- Kroky bez předmětu (žádná vysoká rizika) jsou hotové; bez primárních aktiv, návrhů scénářů nebo strategického rizika zůstává krok otevřený s nápovědou, co spustit.
- API: `GET /api/risks/scenarios/guide`. ADR-268.

## 1.180.2

Oprava: `infra/scripts/publish.sh` přišel ve verzi 1.180.1 o příznak spustitelnosti (100755 → 100644), takže by `vydani.sh` vydání zastavil kontrolou skriptů. Příznak je zpět; obsah skriptu se nemění.

## 1.180.1

Pojistka proti vydání starší verze přes novější.

- `infra/scripts/publish.sh` odmítne zveřejnit verzi starší, než je poslední tag ve veřejném repozitáři. Vydání je celý strom zdrojů k tagu, takže by starší verze vrátila starší kód přes už vydanou novější (kód starší verze je v novější obsažen). Ověřeno na zkušebních repozitářích.

## 1.180.0

Jednostránková zpráva o strategických rizicích pro vedení.

- **Rizika → Hierarchie → Zpráva pro vedení (1 strana)**: tisková stránka (HTML), Word a – je-li nastavená převodní služba – PDF. Obsah: klíčová čísla (otevřená rizika, kritická a vysoká, nad apetitem, vysoká a kritická bez rozhodnutí o zvládání, podněty k přehodnocení, KRI nad prahem, akce plánu po termínu), strategická rizika seřazená podle nejhorší úrovně ve větvi (hodnocení a zbytkové, počty pod ním, ALE větve, systémy řízení, co vyžaduje pozornost, vlastník) a pět nejzávažnějších rizik nad apetitem. Rizika mimo strom strategických rizik se sečtou s výzvou k zařazení.
- Tisk na A4 na jednu stranu (zúžené okraje a písmo); vzhled společnosti (logo, barva) jako u ostatních výstupů. Export do auditní stopy.
- API: `GET /api/risks/strategic-report/{html|docx|pdf}`; hierarchie vrací `pdfAvailable`. ADR-267.

## 1.179.0

Model prostředí pro další systémy řízení – ISO 9001, 14001, 45001 a 50001.

- **Rizika → Model prostředí**: přepínač *Kybernetická bezpečnost / Kvalita / Životní prostředí / BOZP / Hospodaření s energií*. Pro systém řízení: strategické riziko systému → oblasti podle kategorií vzorového katalogu (v1.167) → existující provozní rizika systému podle hlavní hrozby (bez hrozby z katalogu do *Ostatní rizika systému*) a hrozby katalogu bez rizika.
- Akce jako u kybernetického modelu (*Nové riziko*, *Zařadit pod oblast*, *Už v hierarchii*, *Jinde v hierarchii*); výchozí výběr založí kořen a oblasti a zařadí rizika bez nadřazeného, nepokryté hrozby se zakládají jen vybrané (bez hodnocení, s hrozbou a systémem). Kořen a oblasti si pamatují klíč modelu (`ms:<systém>:…`).
- Bez vzorového katalogu ukáže strom jen existující rizika systému a odkáže na doplnění katalogu.
- API: `GET /api/risks/scenarios/ms-model/:system`, `POST /api/risks/scenarios/ms-model/apply`. ADR-266.

## 1.178.0

Bow-tie: bariéry ze schopností a jejich účinnost z testů.

- **Detail rizika → Bow-tie**: riziko se scénáři z dat (a oblast / strategické riziko Modelu prostředí) má i bariéry **ze schopností** svých scénářů (detekce a zálohy zmírňující, ostatní preventivní; stranu lze změnit nebo schopnost skrýt – uloží se jako `cap:<klíč>`).
- **Účinnost bariér**: *účinná / částečně účinná / neúčinná / neověřena* s doklady a odkazy:
  - opatření: poslední dokončený test opatření, jinak hodnocení účinnosti; otevřený kritický nález testu zabezpečení (TscopiX) navázaný na opatření → neúčinné, vysoký → nejvýš částečně účinné;
  - schopnost: stav profilu (změřený / deklarovaný); závažný nález testu zabezpečení na aktivech rizika sníží účinnou správu zranitelností, hardening, firewall a segmentaci na částečnou;
  - akce plánu: neověřena.
- Souhrn účinnosti preventivních a zmírňujících bariér pod diagramem.
- ADR-265.

## 1.177.0

Segmentace sítě měřená z bezpečnostních zón.

- **Scénáře z dat → Profil schopností → Segmentace sítě**: se zónami a zařazenými síťovými aktivy (servery, VM, databáze, stanice, síťová zařízení, OT) se stav počítá ze zón – pokrytí = aktiva v zónách / (v zónách + nezařazená s IP adresou); slabá při nevhodném umístění, neevidovaném zařízení nebo ploché síti (vše v jedné zóně). Metriky: zařazená aktiva, využité zóny, aktiva v nevhodné zóně, neevidovaná zařízení. Bez zón beze změny (síťové segmenty).
- **Nevhodné umístění** (OT mimo zónu OT, stanice v serverové / správcovské / OT zóně, server v uživatelské / hostovské zóně) je nový signál u scénářů *Pohyb útočníka sítí ke kritickým systémům* (váha 2) a *Napadení průmyslových a OT systémů* (váha 3); počítá se jen tam, kde je segmentace známá.
- Změna stavu segmentace se u přijatých scénářů projeví jako podnět „změna dat scénáře“ – očekávané u společností, které mají zóny.
- ADR-264.

## 1.176.0

Simulace „co kdyby“ nad bezpečnostními schopnostmi.

- **Rizika → Model prostředí → Co kdyby – simulace schopností**: u každé schopnosti (firewall, segmentace, EDR, SIEM, MFA, privilegované přístupy, správa zranitelností, hardening, zálohy, dodavatelé) zvolíte *silná / částečná / slabá* a **Spočítat** ukáže, jak se změní strategické riziko, oblasti a jednotlivé scénáře (zlepšeno, odpadne, zhoršeno, beze změny; zlepšení i v rámci stejné úrovně podle skóre). Nic se neuloží a nevzniknou podněty.
- Silná schopnost v simulaci potlačí i související nálezy (např. zařízení bez EDR), slabá je naopak přidá do výpočtu jako deklarace.
- U kvantifikovaných rizik navázaných na scénáře se zobrazí orientační změna očekávané roční ztráty (ALE).
- API: `POST /api/risks/scenarios/model/simulate`. ADR-263.

## 1.175.0

Připomínky měření ukazatelů rizik a podnět při trvajícím překročení.

- **Moje povinnosti → Měření ukazatele rizika (KRI)**: ruční ukazatel, u něhož od posledního měření (nebo od založení) uplynula perioda (týden – rok), se objeví vlastníkovi rizika jako úkol *Zapsat hodnotu ukazatele* s odkazem na záložku Ukazatele; v e-mailových souhrnech podle nastavení upozornění. Automatické ukazatele z dat CONTIX se nepřipomínají.
- **Trvající překročení**: dosud podnět z KRI zmizel po potvrzení rizika beze změny, i když ukazatel zůstal přes práh. Nově vznikne 30 dní po rozhodnutí vlastníka nový podnět (detail „≥ 30 d“; překročení = silný podnět), dokud se hodnota nevrátí do normálu.
- ADR-262.

## 1.174.0

Ukazatele rizik (KRI) z dat CONTIX, import CSV a zápis přes API.

- **Detail rizika → Ukazatele (KRI) → Zdroj hodnot**: *ručně* nebo **z dat CONTIX** – 11 ukazatelů z profilu schopností: koncová zařízení bez EDR (%), účty bez MFA (%), privilegované účty bez MFA, aktiva se zranitelností KEV, aktiva se zranitelností po termínu opravy, nepodporované systémy, neevidovaná zařízení, rizikové vazby mezi zónami bez firewallu, servery a síťová zařízení bez sběru logů (%), kritické procesy bez otestované obnovy (%), významní dodavatelé bez ověření (%). Název, jednotka a směr se předvyplní.
- Automatický ukazatel dostane hodnotu hned po založení a pak jednou denně z plánovače (profil schopností se měří jednou za společnost, ukazatele s dnešní hodnotou se přeskočí); *Načíst teď* nahradí dnešní hodnotu. Bez dat se nic nezapíše.
- **Import CSV** u ručních ukazatelů: `datum;hodnota;poznámka` (oddělovač `;` `,` nebo tabulátor, datum ISO nebo české, desetinná čárka, hlavička se přeskočí); budoucí datum, neplatné hodnoty a datum, které už hodnotu má, se vypíšou po řádcích. Do auditní stopy.
- U ručního ukazatele je vidět adresa API pro zápis z jiného systému (HR, výroba): `POST /api/risks/kris/<id>/values`.
- API: `POST /api/risks/kris/:id/refresh`, `POST /api/risks/kris/:id/values/import`, `source` u ukazatele (migrace 0164). ADR-261.

## 1.173.1

Oprava souběhu v Modelu prostředí (padající test e2e v CI).

- **Rizika → Model prostředí**: tlačítko *Vytvořit a zařadit vybrané* šlo stisknout, i když ještě běžel *Přepočítat z dat*. Přepočet, který doběhl až po přijetí, pak přidal nové uzly a návrh dál ukazoval „Založit“ – v CI pod zátěží na tom padal test e2e. Přijetí je teď během přepočtu a načítání návrhu nedostupné a po přepočtu se počká na nový návrh.
- Test e2e čeká na dokončení přepočtu a ověřuje, že se při přijetí nic nepřeskočilo.

## 1.173.0

Kontrola návrhu stromu rizik s AI a metodika řízení rizik ve zprávě o hodnocení rizik.

- **Rizika → Model prostředí → Kontrola návrhu s AI** (při zapnutém AI asistentovi a oprávnění AI): model dostane profil schopností a strom (uzly N1, N2…, aktiva jen jako A1, A2…, vlastní názvy existujících rizik se neposílají) a vrátí shrnutí a nejvýš 12 upozornění: chybějící scénář, úroveň neodpovídá datům, schopnost k ověření, struktura stromu, slabé zdůvodnění. Upozornění s odkazem na neexistující uzel nebo s neznámým druhem se zahodí. Nic se nemění samo; poslední kontrola se uloží za společnost a zapíše do auditní stopy.
- **Zpráva o hodnocení rizik → 1. Metodika**: nové podkapitoly *Hierarchie rizik a souhrn zdola nahoru*, *Podněty k přehodnocení* (druhy podnětů, lhůta 30 dnů, záznam rozhodnutí), *Ukazatele rizika (KRI)*, *Rozbor příčin a následků (bow-tie)* a *Model prostředí* (schopnosti, rozhodnutí člověka, role AI) s počty ke dni vytvoření. Fakta se zmrazí ve verzi; dříve vytvořené verze se nemění.
- API: `GET` / `POST /api/risks/scenarios/model/review`. ADR-260.

## 1.172.0

Model prostředí: návrh stromu rizik ze schopností obrany a scénářů z dat.

- **Rizika → Model prostředí** (nová podsekce): profil deseti schopností (firewall, segmentace, EDR, SIEM, MFA…) a návrh hierarchie – strategické kybernetické riziko → 8 oblastí podle druhu útoku → provozní scénáře nad primárními aktivy. U uzlu navržená úroveň (oblasti a strategické = nejhorší ve větvi), slabé schopnosti a doložené signály.
- **Porovnání se stávajícími riziky**: nové riziko / zařadit pod oblast / už v hierarchii / jinde v hierarchii. Riziko navázané na víc scénářů je ve stromu jen jednou.
- **Přijetí**: vybrané uzly (výběr uzlu vybere i nadřazené) a vlastník → rizika přes běžné API rizik se stejnými kontrolami a auditní stopou; provozní z přijetí scénáře (katalog, aktiva, opatření, hodnocení), oblasti a strategické bez hodnocení, se systémem ISMS. Stávající rizika se jen zařadí – hodnocení se nemění. Opakované spuštění najde vytvořené uzly (sloupec `model_key`, migrace 0163).
- Přijetí scénáře z dat se sjednotilo do jedné funkce (scénáře i model). Při převodu rizika do jiné společnosti se vazba na model zruší.
- API: `GET /api/risks/scenarios/model`, `POST /api/risks/scenarios/model/apply` (`{ keys, ownerPositionId }` → `{ created, attached, skipped }`). ADR-259.

## 1.171.0

Firewall a detekce (SIEM) jako bezpečnostní schopnosti – první krok modelování prostředí.

- **Rizika → Scénáře z dat → Profil schopností**: nové schopnosti **Firewall a filtrování provozu mezi zónami** a **Detekce a vyhodnocení událostí (SIEM)** – celkem deset.
- Firewall se měří z bezpečnostních zón: podíl rizikových vazeb přes hranici zón vedených přes řízený přechod (firewall, proxy, jump server) a aktiva dostupná z internetu mimo DMZ. Bez zón nebo bez rizikových vazeb rozhodne deklarace (např. FortiGate s popisem pravidel).
- Detekce se měří z podílu serverů a síťových a bezpečnostních zařízení se sběrem logů (agent, kolektor, Wazuh); má-li většina technik ATT&CK ze scénářů slepé místo, stav klesne o stupeň.
- Nové signály: *vazba přes hranici zón bez řízeného přechodu*, *aktivum z internetu mimo DMZ*, *server nebo síťové zařízení bez sběru logů*. Šablony ransomware, laterální pohyb, zneužití známé zranitelnosti, OT, DDoS, převzetí privilegovaného účtu, phishing, únik dat a zneužití zevnitř s nimi počítají.
- Bez dat o nových schopnostech se úrovně návrhů ani jistota nemění; do otisku přijatých scénářů se nové údaje započtou jen při slabině, takže aktualizace sama nevyvolá podněty k přehodnocení.
- Požadavky: firewall ISO 27001 A.8.20, A.8.21, NIS2 21/2/e, CIS 4.4, 4.5, 13.4, 13.10; detekce A.8.15, A.8.16, NIS2 21/2/b, CIS 8.2, 8.9, 8.11, 13.1. ADR-258.

## 1.170.0

Ukazatele rizika (KRI) u rizik s automatickým podnětem k přehodnocení.

- **Detail rizika → záložka Ukazatele (KRI)**: libovolný počet ukazatelů u rizika (u strategických např. fluktuace zaměstnanců, prostoje strojů) – jednotka, směr (horší je vyšší / nižší hodnota), práh varování a překročení, perioda měření (týdně – ročně), poznámka. Server hlídá, že práh varování předchází prahu překročení.
- **Měření**: datum (ne v budoucnosti), hodnota, poznámka; historie s autorem, mazání chybného zápisu. Graf vývoje s pásmy varování a překročení. Stav ukazatele: v pořádku / varování / překročeno / neaktuální (poslední měření starší než 1,5× perioda) / neměřeno.
- **Podnět k přehodnocení**: poslední hodnota ve varování nebo nad prahem překročení, zapsaná po posledním hodnocení rizika, je podnětem druhu *Překročený ukazatel KRI* (překročení = silný podnět) – v kartě Přehodnocení rizika, v počtu podnětů a se lhůtou 30 dní. Hodnocení se samo nemění, rozhoduje vlastník rizika.
- **Hierarchie rizik**: štítek *KRI: varování / překročeno / neaktuální* ve schématu i v seznamu.
- Ukazatele zakládá a hodnoty zapisuje vlastník rizika nebo správce rizik; změny jdou do auditní stopy. Liší se od KRI v Ochotě riskovat (metriky celé společnosti).
- API: `GET` / `POST /api/risks/:id/kris`, `PATCH` / `DELETE /api/risks/kris/:id`, `POST /api/risks/kris/:id/values`, `DELETE /api/risks/kris/values/:id`, `kri` v `GET /api/risks/hierarchy`. Tabulky `risk_kris` a `risk_kri_values` (migrace 0162). ADR-257.

## 1.169.1

Oprava ruční synchronizace identit během plánované synchronizace (padající test e2e v CI při vydání).

- **Identity a přístupy → Synchronizovat**: plánovač synchronizuje nově uložený zdroj hned při nejbližším běhu (zdroj ještě nemá poslední synchronizaci). Kliknutí na *Synchronizovat* v té chvíli vrátilo chybu 409 „Synchronizace už probíhá“ a výsledek se nezobrazil – v CI pod zátěží na tom padal test e2e (*Načteno 2 účtů* se neobjevilo). Ruční spuštění během běžící synchronizace teď počká na ni a vrátí její výsledek; stejně tak dvě souběžná ruční spuštění.

## 1.169.0

Bow-tie diagram rizika (příčiny → událost → následky).

- **Detail rizika → záložka Bow-tie**: vlevo příčiny, uprostřed riziková událost s úrovní, vpravo následky; mezi nimi sloupec **preventivních** a **zmírňujících bariér**, spojnice se kreslí za kartami (široký diagram se posouvá vodorovně).
- Příčiny se doplní z hrozby a slabého místa rizika, následky ze složek C/I/A ohrožených hrozbou (šedý popisek „z hrozby“). Vlastní příčiny a následky (až 30) přidáte v úpravě diagramu.
- Bariéry jsou navázaná opatření a akce plánu zvládání. Dokud stranu nepotvrdíte, CONTIX ji navrhne podle názvu (obnova, zálohy, detekce, monitoring, reakce, pojištění → zmírňující; jinak preventivní) a bariéra má čárkovaný rámeček. Bariéru lze z diagramu skrýt.
- Ukládá vlastník rizika nebo správce rizik; změna se zapisuje do auditní stopy. Hodnocení rizika se nemění.
- API: `GET` / `PUT /api/risks/:id/bowtie` (`{ causes, consequences, barriers: { id: "preventive" | "mitigating" | null } }`), tabulka `risk_bowties` (migrace 0161). ADR-256.

## 1.168.0

Simulace „co kdyby“ a návrh hodnocení z větve (hierarchie rizik).

- **Simulace „co kdyby“** (Rizika → Hierarchie): po zapnutí kliknete na riziko ve schématu nebo v seznamu a zvolíte jinou úroveň, případně úroveň po plánovaných opatřeních (zbytkové hodnocení). Strom se přepočítá v prohlížeči, změněná rizika mají žluté zvýraznění a „bylo → nově“, panel ukazuje přehled změn (s vrácením) a zda se změní nejhorší úroveň strategických rizik. **Nic se neukládá.**
- **Návrh z větve**: strategické a oblastní riziko hodnocené níž, než je nejhorší riziko pod ním (nebo nehodnocené), má štítek *Návrh z větve: …* ve schématu i v seznamu; souhrnná karta *Hodnoceno níž než větev* (v simulaci se přepočítá); v detailu rizika řádek *Souhrn větve* s počtem rizik pod ním a nejhorší úrovní. Hodnocení se samo nemění – rozhoduje vlastník.
- API: `underrated` a `rollup.childWorst` u uzlu stromu, `underrated` v `GET /api/risks/hierarchy`, `branch` v detailu rizika. Sdílené funkce `simulateTree`, `flattenTree`, `treeDiff`, `isUnderrated`. ADR-255.

## 1.167.0

Schéma hierarchie rizik a vzorové katalogy pro další systémy řízení.

- **Rizika → Hierarchie – Schéma** (nové výchozí zobrazení): organigram se spojnicemi – strategická rizika nahoře, oblasti vedle sebe pod nimi, provozní rizika jako sloupec dlaždic pod oblastí (šetří šířku). Karta: barevný pruh nejhorší úrovně větve, úroveň řízení, kód, vlastní úroveň, počet rizik pod ní, minipruh rozložení úrovní, závažná rizika bez zvládání; legenda barev. Přepínač **Schéma / Seznam** (v adrese `?view=`).
- **Souhrn ALE**: u kvantifikovaných rizik (FAIR) se ve větvi sčítá očekávaná roční ztráta – ve schématu i v seznamu.
- **Katalog → Systémy řízení**: na pokyn doplní vzorové hrozby a slabá místa – kvalita / ISO 9001 (12 + 6), životní prostředí / ISO 14001 (10 + 5), BOZP / ISO 45001 (10 + 5), energie / ISO 50001 (10 + 5); kódy `QMS-`, `ENV-`, `OHS-`, `EN-`. Vlastní formulace CONTIX z praxe, ne text norem ISO. Idempotentně podle kódu, položky jdou upravit i smazat.
- Položka katalogu nese **systémy řízení** (`systems`, migrace 0160): výběr hrozby nebo slabého místa doplní systém do rizika; hrozby mimo informační bezpečnost se nepoužijí v pokrytí katalogu hrozeb u aktiv a neohrožují C/I/A. Filtr zdroje „Systémy řízení“ a štítek normy u položek.
- API: `POST /api/risks/catalog/management-systems` (`{ sets: ["qms","ems","ohs","enms"] }` → `{ added, existing }`), `systems` u položky katalogu, `ale` a `quantified` v souhrnu větve. ADR-254.

## 1.166.0

Hierarchie rizik od strategických po provozní (požadavek zákazníka).

- **Úroveň řízení** u rizika: strategické → oblastní → provozní (výchozí provozní – stávající rizika se nemění) a **nadřazené riziko** vyšší úrovně stejné společnosti. Server hlídá, že nadřazené je výš, ve stejné společnosti a bez cyklu, a nedovolí snížit úroveň rizika, které má podřízená stejné nebo vyšší úrovně.
- **Systémy řízení** u rizika (více najednou): ISMS / KB, ISO 9001, ISO 14001, ISO 45001, **ISO 50001** (nově i v číselníku systémů řízení u dokumentů), GDPR, ISO 22301.
- **Rizika → Hierarchie**: strom od strategických rizik dolů. U každého rizika vlastní úroveň a **souhrn větve zdola nahoru** – nejhorší úroveň pod ním, počet rizik, pruh rozložení úrovní, počet závažných rizik bez rozhodnutí o zvládání a dotčené systémy řízení; barevný proužek karty = nejhorší úroveň větve. Počty podle úrovně řízení, počet rizik bez vazby v hierarchii, filtr systému řízení (ponechá i nadřazená rizika), rozbalit / sbalit vše. Uzavřená rizika se nepočítají.
- Souhrn sčítá úrovně CONTIX (nízké – kritické), takže funguje pro jakoukoli stupnici – 3×3, 4×4, 5×5 i vlastní metodiku (volba stupnice zůstává v Administraci → Rizika).
- **Detail rizika**: cesta k předkům nad názvem, sekce Hierarchie (úroveň, nadřazené, podřízená rizika s úrovní, systémy řízení); ve formuláři úroveň řízení, výběr nadřazeného a systémy řízení.
- **Registr rizik**: filtry úroveň řízení a systém řízení, štítek u strategických a oblastních rizik.
- API: `tier`, `parentId`, `systems` u rizika; `ancestors` a `children` v detailu; `GET /api/risks/hierarchy?system=`; filtry `tier` a `system` v seznamu. Migrace 0159. ADR-253.

## 1.165.0

Aktiva podle vlastníka (požadavek zákazníka).

- **Aktiva → filtr Vlastník**: výběr osoby vedle filtru útvaru; zobrazí aktiva, jejichž vlastníkem je vybraná osoba. Filtr je v adrese (`?owner=`), takže jde sdílet odkazem.
- **Hledání** v aktivech najde aktivum i podle jména vlastníka – osoby i staršího volného textu vlastníka.

## 1.164.1

Oprava zobrazení v Bezpečnostních testech.

- **Detail nálezu** (a ostatní rozbalovací řádky testů): dlouhý řetězec bez mezer v textu – typicky název proměnné, adresa nebo DN v radě AI (*Doporučení AI*, *Ověření*) – roztáhl detail přes šířku karty a text vpravo byl uříznutý. Dlouhé řetězce se teď zalomí a detail zůstane v šířce karty.

## 1.164.0

TscopiX v mapě propojení.

- **Mapa propojení** (Konektory, Discovery, dlaždice v Přehledu) ukazuje připojení **TscopiX** ve skupině Bezpečnostní monitoring – dosud v ní chyběla.
  - **Režim push**: čára CONTIX → TscopiX (`HTTPS :port · webhook`), údaje: adresa control API, poslední webhook stavu běhu.
  - **Režim pull**: čára sonda → CONTIX (`HTTPS · token`), údaje: ID a verze sondy, poslední heartbeat.
  - U obou: povolené vektory, poslední evidence a počet odeslání (odznak), prefix tokenu; odkaz na Bezpečnostní testy.
- **Stavy a důvody**: sonda se zatím neozvala / neozývá déle než 35 min (upozornění) nebo 24 h (chyba), sonda má starší katalog vektorů, chybí token control API (push), připojení nemá žádný povolený vektor, vypnuto. Adresa a token se uživatelům bez správy systému nezobrazují jako u ostatních konektorů.

## 1.163.1

Oprava zobrazení na Přehledu.

- **Co mám udělat tento týden → Zákonné lhůty**: názvy lhůt měly větší písmo než ostatní sloupce a dlouhý text bez mezer (např. DN objektu z Active Directory v názvu incidentu) přetékal do vedlejšího sloupce. Teď mají stejnou velikost písma jako ostatní sloupce, zalamují se i uvnitř dlouhých slov a zkracují se na dva řádky (celý název v bublině). Datum má pevnou šířku a stejný formát jako jinde (`15. 10. 2026 14:43` místo `15.10.2026 14:43`); totéž formátování data s časem platí v Kalendáři lhůt.

## 1.163.0

Katalog hrozeb AI pro analýzu rizik: OWASP Top 10 pro aplikace s LLM a MITRE ATLAS (poslední část doplnění veřejných zdrojů).

- **Rizika → Katalog → Hrozby AI**: na pokyn doplní do katalogu hrozeb (původní anglické znění)
  - **OWASP Top 10 for LLM Applications 2026** – 10 rizik (`LLM01:2026` … `LLM10:2026`) s popisem, **opatřeními podle OWASP** a **taktikami MITRE ATLAS**, které k riziku přiřadil OWASP (hlavní / podpůrné, příloha A publikace). Vydání 2026 (srpen 2026) nahradilo verzi 2025 – pořadí i obsah se liší (např. nové LLM08 Hidden Context Exposure).
  - **MITRE ATLAS 2026.11** – 137 technik útoků na systémy AI (`AML.T…`) s taktikami, zralostí a odkazem na atlas.mitre.org – doplní se jako **neaktivní** knihovna; aktivujte jen ty, které chcete posuzovat (aktivní hrozby se v pokrytí katalogu hrozeb posuzují u každého primárního aktiva).
  Položky se doplňují idempotentně podle kódu (existující se nemění), nejsou výchozí (rizika OWASP jsou po doplnění aktivní) – nepotřebné lze deaktivovat nebo smazat. Ohrožené složky C/I/A u rizik OWASP jsou návrh CONTIX, u technik ATLAS všechny tři. Hrozby pak jde použít v riziku, pokrytí katalogu hrozeb i modelování jako ostatní položky katalogu.
- Katalog: filtr **Zdroj** (vyhláška / OWASP LLM Top 10 / MITRE ATLAS / vlastní), štítek zdroje u položek AI, delší popis zkrácený na tři řádky.
- API: `POST /api/risks/catalog/ai-threats` (`{ sets: ["llm", "atlas"] }` → `{ added, existing }`), oprávnění `risks:catalog`, audit.
- Licence: OWASP © OWASP Foundation, CC BY-SA 4.0 (uvedení u každé položky); ATLAS © MITRE, Apache 2.0. Generátor `infra/scripts/ai-threats.py`, přehled zdrojů dat doplněn. ADR-252.

## 1.162.0

MITRE D3FEND v SOC (třetí část doplnění veřejných zdrojů).

- **Obranné techniky MITRE D3FEND u protiopatření ATT&CK**: v SOC → Pokrytí ATT&CK u techniky má každé protiopatření MITRE (M…) i obranné techniky D3FEND (ID, název, taktika Harden / Detect / Isolate / Deceive / Evict, odkaz na d3fend.mitre.org). Řetězec technika → protiopatření → technika D3FEND → opatření ISO 27001 → **vaše opatření** je tak v jednom místě. API: `d3fend` u protiopatření a `d3fendVersion` v `GET /api/soc/coverage/{technika}`.
- Data z ontologie D3FEND 1.6.0 (`d3fend/d3fend-ontology`, © MITRE, licence MIT) – jen vztah protiopatření ATT&CK → technika D3FEND, který MITRE v ontologii výslovně uvádí (shodný s tabulkou d3fend.mitre.org/mappings/attack-mitigations; vynechána je jen jedna dvojice, kterou web označuje jako „potenciálně související“). **Odvozené vztahy přes digitální artefakty** (sekce „Inferred Relationships“ na webu D3FEND) zatím nejsou – MITRE nezveřejnil dotazy, kterými je počítá, a jejich soubor s výsledky není z prostředí vývoje dostupný, takže je nešlo ověřit.
- Generátor `infra/scripts/d3fend.py`, přehled zdrojů dat doplněn o D3FEND. ADR-251.

## 1.161.0

Nový rámec OWASP ASVS 5.0 (druhá část doplnění veřejných zdrojů).

- **OWASP Application Security Verification Standard 5.0.0** (`asvs5`): 345 požadavků na ověření bezpečnosti aplikací v 17 kapitolách, původní anglické znění z repozitáře OWASP (`OWASP/ASVS`, © OWASP Foundation, CC BY-SA 4.0 – uvedení autora a licence v popisu rámce a v přehledu zdrojů dat). Oddíl = kapitola (V1–V17), kontext = oddíl kapitoly, úroveň L1–L3.
- **Cílová úroveň ASVS** u sledovaného rámce (Administrace → Nastavení, Společnosti – i vlastní pro dceřinou společnost): L1 (70 požadavků), L2 (253) nebo L3 (345); požadavky nad cílovou úrovní jsou bez výslovného posouzení neaplikovatelné s odůvodněním (stejně jako implementační skupiny CIS). Nastavení `asvsLevel`.
- Přehled zdrojů dat doplněn o ASVS.

## 1.160.0

Nový rámec NIST CSF 2.0 a názvy CWE u zranitelností (první část doplnění veřejných zdrojů; další: OWASP ASVS, MITRE D3FEND, MITRE ATLAS a OWASP Top 10 pro LLM).

- **NIST Cybersecurity Framework (CSF) 2.0** (`csf2`): oficiální jádro NIST v původním anglickém znění – 6 funkcí, 22 kategorií a 106 subkategorií, u každé subkategorie **příklady implementace** NIST jako vodítko a popis kategorie jako kontext. Data z oficiálního OSCAL katalogu NIST (`usnistgov/oscal-content`); prvky CSF 1.1 zrušené ve verzi 2.0 nejsou. Rámec jde zvolit ve Sledovaných rámcích (Administrace → Nastavení, Společnosti), v Prohlášení o aplikovatelnosti, gap analýze a auditech jako ostatní rámce. Automatické mapování z vyhlášky 409 pro CSF zatím není – oficiální mapování NIST na ISO 27001 není ve strojově čitelném repozitáři NIST.
- **CWE u zranitelností**: místo samotného čísla `CWE-326: Inadequate Encryption Strength` s odkazem na cwe.mitre.org. Názvy z katalogu MITRE CWE 4.14 (bez zastaralých položek); novější CWE se zobrazí jen číslem. API: `cweName` u zranitelnosti.
- Nový přehled **Zdroje dat třetích stran** (`docs/00_overview/zdroje-dat.md`): odkud jsou převzatá data, verze a podmínky užití (včetně podmínek CWE).

## 1.159.0

Webhook stavu běhu TscopiX (režim push, control API) – podle handoffu `contix-webhook-handoff.md` z repozitáře TscopiX. Polling zůstává jako záložní zdroj pravdy.

- `POST /api/v1/tscopix/runs/webhook` – tělo = objekt běhu jako `GET /api/v1/runs/{id}` (`id`, `state`, `startedAt`, `finishedAt`, `steps`, `findings`, `error`, `evidence`, `pendingStep`). Ověření **servisním tokenem připojení** (`Authorization: Bearer ctxt_…`, tj. `CONTIX_WEBHOOK_TOKEN` = servisní token); běh se páruje podle `id` jen v rámci připojení tokenu. Odpovědi: `200 { ok: true }`, `401`, `400 invalid-webhook`, `404 unknown-run`, `413` (> 64 kB). Mimo session a CSRF.
- Webhook i polling zpracovává stejná logika: stav, kroky, nálezy, chyba, časy; běh, do kterého už přišla evidence, se nepřepíše. Stav `awaiting-approval` uloží čekající krok.
- **Schválení invazivního kroku i v režimu push**: u běhu *Čeká na schválení* → **Schválit / Zamítnout** (oprávnění schvalovat rozsah testů); rozhodnutí CONTIX pošle do control API `POST /api/v1/runs/{id}/approvals/{stepId}` (`approve`, `by`, `note`) a uloží ho, až ho TscopiX přijme. Audit.
- U připojení v režimu push: adresa webhooku k nastavení v TscopiX a čas posledního webhooku.
- ADR-248.

## 1.158.0

Nové nástroje TscopiX v katalogu vektorů – podle handoffů `httpcheck`, `hostaudit` a `mailcheck` z repozitáře TscopiX.

- `TSCOPIX_TOOLS`: **httpcheck** (platnost TLS certifikátu, verze TLS, bezpečnostní hlavičky, přesměrování HTTP→HTTPS; cíl host/URL), **hostaudit** (hardening Linuxu přes SSH jen pro čtení; cíl host; přístup SSH účtem sondy, ne přes CONTIX), **mailcheck** (MX, SPF, DMARC, DKIM přes DNS; cíl doména). Všechny bez parametrů – jiný klíč v `params` = `400`.
- Vzorové vektory (stejné jako `configs/` TscopiX): **VEC-WEB-ZAKLAD** (httpcheck), **VEC-WEB-APP** (nmap 80,443,8080,8443 + nuclei cve,exposure,misconfiguration medium–critical + httpcheck), **VEC-LINUX-HARDENING** (hostaudit), **VEC-MAIL-DNS** (mailcheck). Nová společnost je dostane rovnou; existující katalog nabídne **Doplnit vzorové vektory** (doplní jen chybějící, upravené vektory nemění; `POST /api/security-tests/tscopix/vektors/defaults`, audit).

## 1.157.0

Katalog vektorů TscopiX v CONTIXu – podle handoffu „katalog vektorů“ z repozitáře TscopiX. CONTIX je autoritativní zdroj definic vektorů, sonda si je stahuje odchozím HTTPS (lokální `configs/` v TscopiX zůstanou jako offline záloha).

- **Bezpečnostní testy → TscopiX → Katalog vektorů** (katalog společnosti): ID (`[A-Za-z0-9._-]`, 1–100, po založení neměnné), název, verze, popis, zapnuto, kroky v pořadí. Krok: nástroj **nmap** (`ports`), **nuclei** (`tags`, `severity`) nebo **adcheck** (bez parametrů), hodnoty parametrů se kontrolují; příznak **invazivní** je závazný – na něm stojí ochrana v TscopiX (invazivní krok jen po schválení u běhu). Změna kroků bez ruční změny verze verzi zvýší (1.0 → 1.1). Úpravy smí správce (`admin:settings`), každá změna jde do auditu. Nová společnost dostane výchozí katalog podle vzorových `configs` TscopiX (Externí perimetr, AD hygiena).
- `GET /api/v1/sondy/vektory` (servisní token sondy): `{ catalogVersion, vektory: [{ id, name, version, description?, steps: [{ tool, params, invasive }] }] }`, `ETag` = `"<catalogVersion>"`, `If-None-Match` → `304`. `catalogVersion` = otisk obsahu (`c-` + 16 hex). Sonda dostane jen zapnuté vektory, omezené výběrem u připojení a nástroji, které hlásí v heartbeatu.
- Heartbeat: volitelně `catalogVersion` (odpověď `catalogStale`) a `tools` (nástroje sondy). Seznam `vektory` od sondy se jen eviduje – katalog už nepřepisuje (změna oproti 1.156).
- **Připojení**: výběr vektorů pro sondu (všechny zapnuté, nebo jen vybrané) místo ručního seznamu; u sondy v režimu pull je vidět, zda má aktuální katalog, a její nástroje. Spustit vektor jde jen z katalogu připojení; vektor vypnutý nebo smazaný před vyzvednutím úlohy → úloha se sondě nepředá. Úloha nese `vektorVersion` a `catalogVersion`.
- Migrace `0158_tscopix_catalog` (tabulka `tscopix_vektors`). ADR-247.

## 1.156.1

Oprava CI (běh „CONTIX 1.155.0“, úloha `check`): test grafu vazeb aktiv si bral „první“ vazbu aktiv bez řazení. PostgreSQL mohl vrátit vazbu na sdílené aktivum holdingu (primární aktivum v dceřiné společnosti, podpůrné v holdingu) – primární aktivum pak v grafu společnosti podpůrného aktiva není a test spadl (`undefined is not an object … .layer`). Test teď vybírá deterministicky vazbu v rámci jedné společnosti (nejstarší, aktiva v provozu). Chování aplikace se nemění.

## 1.156.0

Pull protokol pro sondu TscopiX za NAT/firewallem – podle handoffu „pull protokol pro sondu“ z repozitáře TscopiX. Všechna spojení iniciuje sonda (odchozí HTTPS), CONTIX vystaví frontu úloh, příjem stavu a výdej rozhodnutí.

- **Režim pull** = připojení TscopiX bez adresy control API (s adresou zůstává push jako v 1.153). Sonda se ověřuje servisním tokenem připojení `ctxt_…` (Bearer).
- `POST /api/v1/sondy/heartbeat` (`sondaId`, `version`, `status`, `vektory`) – u připojení *sonda online/offline* (online = heartbeat do 3 minut), verze a poslední heartbeat; seznam vektorů od sondy nahradí ruční katalog.
- `GET /api/v1/sondy/jobs/next?wait=0–30` (long-poll) – vydá nejstarší čekající úlohu sondy: `jobId` (`JOB-…`, vydává CONTIX), `engagementId`, `authorizationRef`, `vektorId`, `targets`, `windowTo` (21:59:59 UTC posledního dne platnosti rozsahu = před půlnocí v Praze). Rozsah se ověří znovu při vydání (schválený, platný, cíle v rozsahu); jinak úloha skončí jako selhaná a sondě se nepředá. `204` = nic.
- `POST /api/v1/sondy/jobs/{jobId}/status` (`running`, `awaiting-approval` s `pendingStep`, `done`, `failed`, `cancelled`, `steps`, `findings`, `error`) – odpověď nese `cancelRequested`. Ukončený běh (evidence, zrušení, časový limit) pozdní hlášení nevrátí zpět.
- `GET /api/v1/sondy/jobs/{jobId}/approvals/{stepId}?wait=0–30` – rozhodnutí o invazivním kroku (`approve`, `by`, `note`), `204` = nerozhodnuto; u zrušeného nebo ukončeného běhu vždy `approve: false`.
- `GET /api/v1/sondy/jobs/{jobId}/control` – `cancelRequested`.
- Evidence beze změny (`POST /api/v1/evidence:submit`); `run.id` = `jobId` připojí nálezy k téže úloze (jeden běh).
- **Bezpečnostní testy → TscopiX**: Spustit vektor i pro připojení v režimu pull; u běhu *Čeká na sondu*, *Čeká na schválení* s tlačítky **Schválit** / **Zamítnout** (oprávnění schvalovat rozsah testů, záznam v auditu), *Požádáno o zrušení*. Zastavit u nevyzvednuté úlohy zruší hned, u převzaté nastaví `cancelRequested`.
- **Výpadek sondy**: převzatý běh, který 15 minut nehlásí stav, plánovač ukončí jako selhaný (i při vyzvedávání úloh).
- Migrace `0157_tscopix_pull` (řízení běhu `sec_test_runs.control`).

## 1.155.0

Konektor **Action1** (správa záplat, cloud) – jen čtení přes REST API Action1 (OAuth 2.0, bez příplatku).

- **Administrace → Konektory → Action1**: region účtu (Evropa, Severní Amerika, Severní Amerika 2, Velká Británie, Austrálie, případně jiná adresa API), Client ID a Client Secret (uloží se šifrovaně a nevrací se), rozsah na společnost nebo přiřazení **organizace Action1** (název nebo ID) ke společnosti, zranitelnosti zapnout/vypnout, automatická synchronizace (vypnuto, 6, 12, 24 h), **Otestovat připojení** (počet organizací a spravovaných zařízení). Návod k vytvoření credentials s rolí Viewer je přímo ve formuláři i v nápovědě.
- **Zařízení → aktiva**: název, operační systém (typ aktiva podle OS: server, pracovní stanice, notebook s macOS), MAC adresa, stav agenta, poslední spojení, čeká na restart. Párování s existujícími aktivy jako u ostatních zdrojů (zdroj `action1`, klíč `organizace:zařízení`).
- **Zranitelnosti (CVE) → Zranitelnosti aktiv**: závažnost a CVSS z Action1, dotčený software a verze; CVE, které Action1 na zařízení už nehlásí, se při další synchronizaci uzavřou. Semafor aktiv bere Action1 jako zdroj dat o zranitelnostech (stejně jako Wazuh).
- **Discovery & import**: tlačítko **Synchronizovat Action1**; mapa propojení ukazuje připojení Action1.
- Stránkování API (`next_page`, případně `from`/`limit`), obnova tokenu po vypršení, srozumitelné chyby (špatné credentials, region, chybějící role, limit dotazů).
- Cesty a pole API podle oficiálního modulu PSAction1 od Action1 (ADR-245). Chybějící aktualizace (počty a seznam KB) zatím nenačítáme – tvar odpovědi těchto endpointů jsme neměli jak ověřit.
- Migrace `0156_action1_connector` (nový zdroj aktiv a konektor).

## 1.154.0

Nálezy TscopiX na účtech Active Directory (kontrola `adcheck` hlásí účty `sAMAccountName`, ne síťové cíle).

- **Evidence verze 1.1**: nález může nést volitelný **subjekt** `subject: { kind: "ad-account", id: "<sAMAccountName>" }`. Cíl (`target`) zůstává testovaný systém – doména nebo řadič domény v rozsahu testů –, takže kontrola rozsahu a párování na aktivum platí beze změny. Verze 1.0 bez subjektu funguje dál. Neznámý druh subjektu se odmítne (`400`).
- **Účty nejsou aktiva**: nález se uloží k aktivu řadiče domény a propojí s účtem v modulu **Identity a přístupy** (stejný `sAMAccountName` ze zdroje Active Directory, bez ohledu na velikost písmen, i ve tvaru `DOMÉNA\účet`). Účet, který v modulu Identity není, nález neblokuje – vrátí se v `problems` jako `unknown-account` a nález se uloží bez vazby.
- Stejné pravidlo na různých účtech jsou **různé nálezy** (subjekt je součástí klíče nálezu); opakovaná dávka je nezdvojí.
- **Bezpečnostní testy**: nález ukazuje účet AD a odkaz na jeho detail v modulu Identity. **Identity → účet**: nová sekce Nálezy bezpečnostních testů (jen s oprávněním k testům). Adresa `/identity/accounts?account=<id>` otevře detail účtu.
- Proč ne nový typ aktiva ani automatické zakládání aktiv z evidence: ADR-244.
- Migrace `0155_tscopix_subject` (subjekt a vazba nálezu na účet).

## 1.153.0

Integrace s TscopiX (samostatný produkt DynamicData pro autorizované testy) – strana CONTIXu podle handoffu a kontraktu evidence v1 z repozitáře TscopiX. Propojení jen přes API.

- **Příjem evidence** `POST /api/v1/evidence:submit` (Bearer servisní token CONTIXu `ctxt_…`, hlavička `Idempotency-Key`, tělo podle `evidence.schema.json` – neznámá pole se odmítnou). Odpovědi `202` (`submissionId`, `accepted`, `mapped`, `unmapped`, případně `problems`), `400` (JSON, schéma, chybějící klíč), `401`, `403` (neznámý engagement, jiný doklad autorizace, neschválený nebo vypršelý rozsah, běh mimo platnost), `409` (stejný klíč s jiným tělem), `422 unmapped-findings` (žádný nález nejde napárovat – nic se neuloží).
- **Engagement = rozsah testů** s novými poli **ID engagementu** a **doklad autorizace (LOA)**; ID je ve společnosti jedinečné.
- **Mapování**: cíl → aktivum (IP, hostname, FQDN, host z URL); cíle mimo rozsah se neuloží (`out-of-scope`), nálezy bez aktiva se uloží k ručnímu přiřazení (`unknown-asset`). Nálezy jdou do nálezů bezpečnostních testů (`tscopix.<nástroj>`) se stejnými pravidly jako sonda: CVE do zranitelností, semafor aktiv, úkoly, vazba na opatření (podklad pro SOC 2 Type II), zpráva z testů.
- **Ovládání běhů** (control API TscopiX): spustit vektor na cíle v rozsahu (`POST /api/v1/runs`), načíst stav (`GET /api/v1/runs/{id}`), zastavit (`POST /api/v1/runs/{id}/cancel`). Běh v CONTIXu nese ID z TscopiX; evidence se stejným ID běhu se k němu připojí.
- **Bezpečnostní testy → TscopiX**: připojení (servisní token se zobrazí jednou, nový token, token a adresa control API, katalog vektorů, volba bez ověření certifikátu jen pro laboratoř), běhy se stavem, obnovením a zastavením, přijaté dávky evidence.
- Migrace `0154_tscopix_integration` (pole rozsahu a běhu, tabulka přijatých dávek).

## 1.152.0

Vazby jen v rámci společnosti a kontrola vazeb dalších oblastí.

- **Kontrola společnosti u vazeb**: založení i úprava rizika, opatření, dodavatele, procesu (aktiva procesu a kroků) a incidentu odmítne vazbu na aktivum, proces, riziko, opatření nebo dodavatele jiné společnosti skupiny (chyba 404, záznam se nezaloží). Povolené zůstává aktivum nadřazené společnosti a aktivum sdílené se společností záznamu (ADR-085). Dřív to ověřovaly jen směrnice, audity a nové vazby po jedné (1.151); hromadné seznamy vazeb ne.
- **Kontrola vazeb dalších oblastí** (automaticky v prohlížeči): incident, směrnice a plán kontinuity navázané na aktivum, proces, riziko, opatření a dodavatele se ukazují na obou stranách. Plán kontinuity se váže jen na procesy a aktiva, jak má. Chyba se nenašla.
- Test ukázkových dat (asi 100 volání API) má delší časový limit – výchozích 5 s bylo na hraně a test občas selhal i bez chyby v kódu.

## 1.151.0

Vazby z obou stran a jednotné záložky detailu procesu (z kontroly vazeb aktivum–proces–riziko–opatření–dodavatel).

- **Aktivum** (záložka Řízení a vazby): karta **Vazby aktiva** ukazuje procesy, rizika, opatření a dodavatele a každou vazbu jde přidat (**+ Přidat**) nebo odebrat (✕). Dřív šlo z aktiva jen založit nové riziko a opatření s dodavateli byly jen ve výpisu zpětných vazeb.
- **Proces**: záložky používají stejné ovládání jako ostatní detaily (klávesnice, čtečky obrazovky) a vybraná záložka je v adrese, takže návrat z navázaného záznamu vrátí na ni. Nová záložka **Vazby** s dodavateli procesu (přidat, odebrat) a ostatními zpětnými vazbami – dřív byly schované dole na Procesní kartě. Na záložce **Rizika** jde navázat existující riziko a vazbu odebrat. Názvy záložek Kroky, Rizika a Verze jsou přeložené i v angličtině (dřív byly napevno česky).
- **Riziko**: aktiva a procesy jde přidat i odebrat přímo z přehledu. **Opatření**: aktiva také.
- **Dodavatel**: vazby na aktiva, procesy a rizika jde z přehledu i odebrat (✕); přidání zapisuje jen jednu vazbu.
- API: `POST` a `DELETE` pro jednu vazbu – `/api/risks/:id/{assets|processes|controls}/:otherId`, `/api/controls/:id/assets/:assetId`, `/api/processes/:id/assets/:assetId`, `/api/suppliers/:id/{assets|processes|risks}/:otherId`. Druhý záznam musí patřit stejné společnosti (aktivum smí být sdílené se společností záznamu); ostatní vazby se nemění.

## 1.150.0

Kompaktní seznamy – stejný princip jako lišta Přehled rizik (1.147) i v dalších modulech.

- **Incidenty**: blok „Opakující se incidenty (DORA)“ se zobrazí, jen když nějaká skupina existuje. Klasifikace, stav, kategorie, odpovědnost, aktivum, období a významný dopad jsou za tlačítkem **Filtry** (číslo = počet aktivních); počet záznamů a zrušení filtrů zůstávají v první řadě.
- **SOC**: šest dlaždic nad záložkami je v jedné liště **Přehled SOC** (otevřené, nepřevzaté, kritické a vysoké, po lhůtě, otevřené případy, doba do převzetí); čísla filtrují frontu, dlaždice se rozbalí kliknutím. Zdroj, AI triáž, období, známá hrozba, moje a nepřevzaté jsou za tlačítkem **Filtry**.
- **Zranitelnosti**: priority oprav, plán oprav podle balíčků, metriky, skeny, semafor a grafy jsou za lištou **Přehled oprav** (P1, P2, KEV, po termínu, otevřené CVE, aktiva v červené). Seznam všech zranitelností je hned pod ní.
- **Opatření**: míra shody podle rámců je v liště **Míra shody** (rámec a skóre, kliknutím rozbalí dlaždice a rozpis oddílů); ve skupině (kde se míra shody vede za každou společnost) lišta není a výzva k výběru společnosti je v jednom řádku. Filtr útvaru je za tlačítkem **Filtry**.
- Rozbalení lišt i panelu filtrů si pamatuje prohlížeč. Bez uložené volby se panel filtrů otevře, když je některý z jeho filtrů aktivní (např. z uloženého pohledu).

## 1.149.1

Oprava: motivy v barvách roku 2027 byly od sebe téměř k nerozeznání (měnila se jen tlačítka a jemný nádech pozadí, v tmavém režimu vypadaly stejně).

- Každý motiv má vlastní tmavý boční panel: Aqua 2027 antracitový (RAL 7016) s aktivní položkou v Aqua Splash, Šalvěj olivově zemitý, Galerie v Luminous Blue, Webster tmavě zelený.
- V tmavém režimu mají neutrální tóny (pozadí, karty, okraje) nádech odstínu motivu místo společné modrošedé.
- Kontrast textu v panelu i v tmavém režimu zůstává podle WCAG AA (běžný text ≥ 4,5 : 1).

## 1.149.0

Barevné motivy v barvách roku 2027.

- V **Můj profil → Vzhled** přibyly čtyři motivy:
  - **Aqua 2027**: PANTONE 14-4812 Aqua Splash (barva roku 2027 podle Pantone), podklad Cloud Dancer, tmavé tóny antracit RAL 7016.
  - **Šalvěj**: Dulux Soulful Sage, Chiffon White, PPG Country Soil.
  - **Galerie**: Coloro Luminous Blue (WGSN), slonová kost RAL 1015, Coloro Clay.
  - **Webster**: Benjamin Moore Webster Green, Glacier White, Cape May Cobblestone.
- Barva vzorníku je v každém motivu přesně na jednom kroku škály. Ostatní kroky jsou dopočtené v OKLCH tak, aby tlačítka a odkazy měly kontrast s bílou alespoň 4,5 : 1 (WCAG AA). Světlé barvy (Aqua Splash, Sage) proto nesou plochy a zvýraznění, ne bílý text.
- HEX hodnoty vzorníků jsou obrazovkové přiblížení, ne oficiální hodnoty výrobců. Tmavý režim funguje se všemi motivy beze změn.

## 1.148.0

SOC ve skupinách záložek a rychlé vazby z detailu (z UX procházky).

- **SOC**: záložky jsou ve skupinách **Provoz** (fronta alertů, případy, hostitelé, reakce, playbooky), **Detekce** (pokrytí ATT&CK, pravidla, potlačení, hunty, IoC, zdroje) a **Výkonnost**. Pás taktik MITRE ATT&CK za 30 dní se přesunul z fronty na záložku **Pokrytí ATT&CK**; kliknutí na taktiku otevře frontu vyfiltrovanou podle taktiky, filtr nad frontou jde zrušit.
- **Rychlé vazby** v přehledu detailu bez přepnutí do úprav (odkaz **+ Přidat**, hledání, kliknutí uloží): opatření → požadavky a rizika; riziko → opatření; dodavatel → aktiva, procesy a rizika. Vazbu riziko–opatření lze odebrat (✕) z obou detailů.
- Anglická nápověda doplněna i o změny z 1.147.0 (panel Jak postupovat, lišta Přehled rizik).
- API `POST` a `DELETE /api/risks/:id/controls/:controlId` (přidá nebo odebere jednu vazbu, ostatní vazby nemění; oprávnění jako úprava rizika, opatření musí patřit stejné společnosti).

## 1.147.0

Jednodušší ovládání modulů (z UX procházky).

- Panel **Jak postupovat** je ve výchozím stavu sbalený do jednoho řádku (průběh a odkaz **Další krok**); rozbalený zůstává jen v modulu, kde ještě není hotový žádný krok. Volba rozbalení se dál pamatuje v prohlížeči.
- **Rizika**: teplotní mapa, souhrn úrovní a návrhy ze zranitelností jsou v jedné liště **Přehled rizik** nad tabulkou (počty podle úrovní, bez ošetření, po termínu, k přehodnocení, návrhy). Kliknutím se rozbalí; stav se pamatuje.
- **Opatření a aktiva** mají podsekce jako záložky pod nadpisem (stejně jako rizika): katalog, prohlášení o aplikovatelnosti, testy a důkazy, průběžné monitorování, shoda konfigurace, knihovna rámců; evidence aktiv, stanovený rozsah, graf vazeb, analýza odolnosti, certifikáty a TLS, mapy, bezpečnostní zóny, duplicity. Vpravo nahoře zůstávají jen akce (nové opatření, výchozí katalog, doplnit mapování, nové aktivum).
- Podnavigace všech modulů má jednotný vzhled záložek s podtržením.

## 1.146.0

Protiopatření MITRE ATT&CK propojená s opatřeními organizace.

- Detail techniky v **Pokrytí ATT&CK** ukazuje protiopatření MITRE (M…, data ATT&CK v20.1), opatření ISO/IEC 27001:2022, na která je CONTIX přiřazuje, a **vaše opatření**, která je naplňují – se stavem zavedení a odkazem. Shoda přes paragraf vyhlášky 409/410 (mapování na ISO) je označená jako orientační. Bez opatření se zobrazí upozornění.
- Přiřazení protiopatření MITRE k opatřením ISO je **návrh CONTIX** (tabulka v ADR-236), ne oficiální mapování.
- API `GET /api/soc/coverage/:technique`; data generuje `infra/scripts/attack-mitigations.py`.

## 1.145.0

Pokrytí MITRE ATT&CK podle pravidel Wazuhu.

- Matice **Pokrytí ATT&CK** načítá z Wazuh API zapnutá pravidla s technikami ATT&CK (jen od minimální úrovně alertů připojení – nižší alerty CONTIX nepřebírá; dílčí technika se počítá k nadřazené). Nový stav **Pravidlo SIEM (bez alertu)**: pravidlo existuje, ale za období nevystřelilo – už se nepočítá jako slepé místo.
- Nad maticí je stav načtení pravidel po připojeních (počet pravidel, s ATT&CK, chyba) a tlačítko **Znovu načíst pravidla**; pravidla se drží v mezipaměti 30 minut. Detail techniky ukazuje počet pravidel.
- API `GET /api/soc/coverage?refresh=1`; buňka má `rules`, souhrn `rule`, odpověď `ruleSources`, `ruleSyncedAt`.

## 1.144.0

Registr DORA: pobočky, přepočet měn a vlastní popisy stupnic.

- **Pobočky** (B_01.03): u subjektu se evidují pobočky (kód, název, země); u smlouvy se volí, zda služby využívá pobočka – B_04.01 pak uvádí „pobočka“ a kód pobočky. Smlouva s neexistující pobočkou je nález.
- **Přepočet měn**: částky ve smlouvách, u poskytovatelů a celková aktiva v jiné měně se v balíčku přepočtou do měny vykazujícího subjektu. Kurzy se zadávají v dialogu balíčku ručně nebo tlačítkem **Načíst kurzy ČNB** (denní kurzovní lístek k referenčnímu datu, přepočet přes Kč); ukládá se i datum a zdroj kurzu. Chybějící kurz je nález a balíček se nevydá.
- **Popisy stupnic (B_99.01)**: vlastní texty podle metodiky subjektu; prázdné pole = výchozí text.
- API `PUT /api/suppliers/dora/settings`, `GET /api/suppliers/dora/fx/cnb?date=`; řádek smlouvy v registru má `companyId` a `branchCode`, registr `fx`.
- E2E: delší čekání na dokončení synchronizace LDAP v testu Identity (v CI občas nestihla 5 s).

## 1.143.0

Pokrytí MITRE ATT&CK v SOC a doba do zjištění incidentů.

- SOC má novou záložku **Pokrytí ATT&CK** (`/soc/coverage`): matice 14 taktik a sledovaných technik za zvolené období (30–365 dní). Každá technika je **zachycená detekcí** (za období přišel alert s technikou, i dílčí – T1059.001 se počítá k T1059), **hlídaná huntem** (zapnutý hunt bez alertu), **jen s playbookem reakce**, nebo **slepé místo**. Souhrn ukazuje počet zachycených technik, slepých míst a alertů bez mapování na ATT&CK; techniky z alertů mimo matici jsou zvlášť. Detail techniky vypíše alerty (z toho útoky), hunty a playbooky.
- **Zpráva pro vedení** (obrazovka i tisk) uvádí u incidentů medián **doby do zjištění** (vznik → zjištění, jen incidenty s vyplněným vznikem) a **doby do vyřešení** (zjištění → vyřešení).
- API `GET /api/soc/coverage?days=`; souhrn incidentů má `mttdHours`, `mttdN`, `mttrHours`, `mttrN`.

## 1.142.0

Registr informací DORA jako balíček xBRL-CSV pro podání do SDAT ČNB (taxonomie EBA 4.0, modul DORA 1.1.0).

- Tlačítko **Balíček pro ČNB (xBRL-CSV)** v registru informací: zvolíte **referenční datum** (výchozí 31. 12.) a **úroveň** (individuální / konsolidovaný). Vznikne ZIP `{LEI}.IND|CON_{země}_DORA010100_DORA_{datum}_{razítko}.zip` s `META-INF/reportPackage.json`, `reports/report.json`, `parameters.csv`, `FilingIndicators.csv` a soubory všech 15 šablon (B_01.01 až B_07.01 a B_99.01).
- **Kontrola před exportem**: povinná pole podle validačních pravidel EBA, hodnoty číselníků, formáty, jedinečnost klíčů řádků, **vazby mezi šablonami** (např. funkce v B_02.02 musí být v B_06.01, poskytovatel v B_05.01), podmínky (navazující ujednání musí mít zastřešující, obtížná nahraditelnost důvod) a měna částek. Při chybě se balíček nevydá a seznam ukáže šablonu, řádek a sloupec.
- Šablony se sestavují rovnou v **kódech taxonomie** (`eba_CT:x12`, `eba_GA:CZ`, `eba_qCO:qx2000` …), sloupce podle taxonomie – opraven posun sloupců v B_06.01 a doplněny sloupce „Link“ v B_02.03, B_03.01 a B_03.03.
- **Licencovaná činnost** funkce (B_06.01) se vybírá z číselníku EBA (131 činností, výchozí „supporting function“); dříve zadaný volný text se ukáže jako nález.
- Poskytovatel: u **nejvyššího mateřského podniku** se doplňuje název a země (vykazuje se i jako poskytovatel v B_05.01), druh kódu z číselníku (LEI, EUID, IČO, DIČ …); subdodavatel v řetězci má zemi sídla. Nové typy subjektů skupiny **nefinanční subjekt** (jen B_01.02).
- Původní export CSV v pořadových číslech možností ITS (`/suppliers/dora/export.zip`) byl nahrazen balíčkem. Nic se neodesílá – balíček nahrajete do SDAT sami.

## 1.141.0

Klasifikace incidentů podle DORA (nařízení v přenesené pravomoci (EU) 2024/1772) a lhůty podle nařízení (EU) 2025/301.

- U finančního subjektu se **závažný incident související s IKT** určuje podle čl. 8 a 9 nařízení 2024/1772: dotčeny **významné služby** a zároveň **zlovolný neoprávněný přístup**, nebo alespoň **dva prahy** (klienti, protistrany a transakce; dobrá pověst; trvání > 24 h nebo odstávka > 2 h; 2 a více členských států; ztráty údajů; ekonomický dopad > 100 000 EUR). Dříve se v režimu DORA chybně používala kritéria českého zákona (kybernetický původ, úmysl, únosná míra újmy), takže výpadek bez útoku mohl vyjít jako nehlášený.
- Detail incidentu má v režimu DORA vlastní panel **Klasifikace podle DORA** s živým výsledkem a dosaženými prahy.
- **Okamžik klasifikace jako závažného** se zapíše sám (lze opravit). Prvotní oznámení má lhůtu **4 h od klasifikace**, nejpozději 24 h od zjištění; při pozdější klasifikaci 4 h od ní (čl. 5 odst. 2).
- **Víkendy a svátky ČR** (čl. 5 odst. 4–5): lhůta se posune na poledne dalšího pracovního dne; u prvotního oznámení a průběžné zprávy ne pro úvěrové instituce, ústřední protistrany, obchodní systémy a subjekty regulované podle NIS2.
- **Opakující se incidenty** (čl. 8 odst. 2): seznam incidentů ukazuje nezávažné incidenty se stejnou příčinou za 6 měsíců, které společně splňují kritéria závažného incidentu.
- Podklad hlášení DORA obsahuje okamžik klasifikace a dosažené prahy.

## 1.140.0

Napojení na Wombat – důkazy přístupů dodavatele.

- U dodavatele je nová záložka **Důkazy přístupů**: zadáte adresu Wombatu dodavatele a token `wcx_…` (dodavatel ho vystaví ve Wombatu u vaší organizace). Token se ukládá šifrovaně.
- CONTIX si přehled přístupů stahuje **jednou denně** a na tlačítko **Stáhnout teď** – relace, technici, hodiny, připojení, soubory, rotace hesel, ověření stopy a stav kontrol.
- Při změně se uloží **důkaz** (souhrn + celá odpověď jako soubor s otiskem SHA-256) a připojí se k požadavkům vyhl. 410/2025 (§ 3 odst. 5, § 7, § 8, § 9, § 11) a ISO/IEC 27001 (A.5.19–A.5.22, A.8.2) i k opatřením, která je pokrývají – jen u kontrol *doloženo* a *částečně*.
- **Moje práce** upozorní na nový nebo změněný otisk manifestu (= nová příloha smlouvy, potvrdíte, že odpovídá), na kontroly *nedoloženo* a na nefunkční napojení.
- Stav kontroly z Wombatu je podklad, ne konečné hodnocení dodavatele.

## 1.139.1

- Oprava testu identit pro novou adresu záložky (`/identity/findings`) – CI hlásila chybu, aplikace se nemění.

## 1.139.0

Přehlednější odkazy a adresy.

- **Záložky mají vlastní adresu** v SOC, Identitách a přístupech, Povědomí a Trust Center – např. `/soc/cases`, `/identity/reviews`, `/awareness/certs`. Odkaz na záložku jde uložit a poslat, tlačítko Zpět vrací na předchozí záložku a drobečková navigace ukazuje i záložku (SOC › Případy › detail případu).
- **Jednotnější adresy**: detail alertu `/soc/alerts/…`, cyklus hodnocení pod svým modulem (`/risks/cycles/…`, `/bia/cycles/…`), nahlášení události `/incidents/new`.
- **Povinnosti k ohlášení NÚKIB** (ohlášení, změny, hlášení údajů, zavedení opatření) vedou rovnou na kartu ohlášení vybrané společnosti.
- **Staré odkazy fungují dál** – z e-mailů, záložek i exportů se automaticky přesměrují.
- Opraven odkaz z modelu scénářů a apetitu rizik na neexistující stránku (vede na Kontinuitu – BIA).
- Aktualizována knihovna fast-xml-parser (5.12.1) kvůli středně závažné zranitelnosti.

## 1.138.1

Lhůta pro hlášení údajů podle § 11 odst. 1.

- Po zápisu **data doručení rozhodnutí o registraci** CONTIX hlídá lhůtu **30 dnů** pro nahlášení **kontaktních a doplňujících údajů** NÚKIB (§ 11 odst. 1 zákona č. 264/2025 Sb.). Termín je u rozhodnutí a jako povinnost v **Moje práce** pro odpovědné funkční místo.
- Podání se zaznamená tlačítkem **Zaznamenat hlášení údajů** (datum a číslo podání); povinnost tím zmizí. Záznam lze zrušit.

## 1.138.0

Stanovený rozsah řízení kybernetické bezpečnosti (§ 12 zákona č. 264/2025 Sb.).

- U **primárního aktiva** je nové pole **Stanovený rozsah**: *V rozsahu*, *Vyjmuto* (vždy s **důvodem vyjmutí**) nebo *Neposouzeno*. Neposouzené aktivum se podle § 12 odst. 4 počítá do rozsahu. CONTIX zaznamená, kdo a kdy rozsah posoudil.
- **Aktiva → Stanovený rozsah**: přehled primárních aktiv v rozsahu, vyjmutých (s důvody) a neposouzených a podpůrných aktiv – v rozsahu, bez vazby na primární aktivum (počítá se do rozsahu) a mimo rozsah. Mezery: neposouzená aktiva, primární aktiva bez podpůrných, podpůrná bez vazby a rozsah nepřezkoumaný déle než 12 měsíců.
- Přehled je k dispozici k **tisku a ve Wordu** jako doklad pro kontrolu NÚKIB. Seznam aktiv lze filtrovat podle rozsahu (`scope`).
- **Oprava lhůty ohlášení změn NÚKIB**: změny kontaktních a doplňujících údajů se ohlašují do **14 dnů** (§ 11 odst. 2 zákona, dříve chybně 30 dnů); změna režimu nebo regulovaných služeb do 60 dnů (§ 9 odst. 1).

## 1.137.0

Úkoly z poučení incidentu.

- Na detailu incidentu je karta **Úkoly z poučení**: každý bod poučení se nabídne jako úkol, k navázaným opatřením úkol „Ověřit účinnost“ a k navázaným rizikům „Přehodnotit riziko“. Vyberete, které založit – objeví se ve frontě práce u incidentu, opatření nebo rizika.
- **AI asistent – úkoly z poučení**: z průběhu incidentu navrhne konkrétní nápravná opatření s prioritou a vazbou na opatření či riziko. Založí se jen přijaté.
- Už založené úkoly se znovu nenabízejí. Bez AI funguje návrh podle pravidel.

## 1.136.0

Denní předávka směny SOC.

- **SOC → Reakce → Denní předávka směny**: v nastavenou hodinu přijde týmu SOC e-mail (a zpráva do Teams) s přehledem za 24 h – nové alerty podle závažnosti, eskalace na incident, uzavřené alerty, otevřené případy bez analytika či po lhůtě, nejzávažnější otevřené alerty a **doporučené kroky** pro další směnu.
- Se zapnutým AI asistentem je na začátku krátké **shrnutí od AI**; bez AI se pošle přehled a kroky podle pravidel.
- **Náhled předávky** a **Odeslat teď** přímo v nastavení. Výchozí stav je vypnuto.
- Návrhy seskupení alertů (v1.135) řadí skupiny stejné závažnosti od nejnovější.

## 1.135.0

Návrhy seskupení alertů do případu.

- **SOC → Případy → Návrhy seskupení alertů**: otevřené alerty bez případu, které mají společného **hostitele, uživatele, indikátor (IOC)** nebo **zdrojovou IP**, CONTIX nabídne jako skupinu – se závažností, časovým rozsahem a seznamem alertů.
- Jedním kliknutím **Založit případ**, případně **Přidat do SOC-n**, když už otevřený případ se stejným hostitelem či uživatelem existuje. Případ lze dál eskalovat na incident jako dosud.
- Návrhy fungují i s vypnutou automatickou korelací a bez AI; nic se nezakládá samo.

## 1.134.0

AI pomáhá s významností a hlášením incidentu.

- **AI asistent – posouzení významnosti incidentu**: z popisu, doby výpadku, dotčených aktiv a únosné míry újmy navrhne, zda je incident významný (překročení tolerance, oblasti významnosti, regulovaná služba, kybernetická příčina) a zdůvodní to. Rozhodnutí zůstává na manažerovi KB.
- **AI asistent – návrh textů hlášení NÚKIB**: doplní jen prázdná pole hlášení (popis, dopad, přijatá opatření, indikátory, příčina, poučení) a vypíše, které údaje ještě chybí.
- Bez AI se nic nemění: kontrolní seznam významnosti a předvyplněná šablona hlášení fungují jako dosud. Oblasti významnosti se nově překládají do angličtiny.

## 1.133.0

CONTIX hlídá sám sebe.

- V kořenové společnosti se automaticky založí produkt **CONTIX** (označený „Jen sledování zranitelností“ – bez povinností podle CRA) se **SBOM aktuální verze** sestaveným z bun.lock. Po každé aktualizaci CONTIXu se SBOM obnoví a znovu spáruje se zranitelnostmi.
- Nová zranitelnost komponenty CONTIXu se ohlásí jako **alert v SOC** (v1.132); u aktivně zneužívané nevzniká hlášení CRA, jen alert.
- **CRA → Databáze OSV → CONTIX hlídá vlastní komponenty**: stav, Obnovit SBOM, Vypnout / Zapnout (správce). Smazání produktu CONTIX sledování vypne. Pokud databáze OSV nestahuje ekosystém npm, karta na to upozorní.

## 1.132.0

Alert z kontroly SBOM.

- Když po stažení či nahrání SBOM nebo po aktualizaci databáze OSV přibude **zranitelnost komponenty produktu** (OSV, CSAF, Harbor), vznikne **alert v SOC** se zdrojem „Kontrola SBOM“ – produkt, komponenta, CVE, závažnost, opravená verze a odkaz na produkt v CRA. Upozornění odešle běžné upozornění na nové alerty SOC.
- **Aktivně zneužívaná zranitelnost (KEV)** → alert s nejvyšší závažností a u produktu, kde je společnost výrobcem, rovnou **hlášení podle čl. 14 CRA** (lhůty hlídá kalendář povinností).
- Stejná zranitelnost alert znovu nevytvoří; když ji VEX označí jako „nezasaženo“ / „opraveno“ nebo komponenta ze SBOM zmizí, alert se sám zavře. Nálezy starší než tato verze alerty nevytvoří.

## 1.131.0

Konzultantský přehled: vývoj a upozornění.

- **Vývoj za 12 měsíců** u každého klienta (po rozkliknutí): povinnosti po termínu a míra shody po dnech. Každý přijatý souhrn zapíše bod dne; drží se 400 dní.
- **Upozornění e-mailem** správcům konzultantské instance, když klient přejde do stavu „souhrn nepřišel“ (déle než 3 dny) nebo „vyžaduje pozornost“ (povinnosti nebo hlášení incidentů po termínu) – jednou za změnu stavu; po návratu do pořádku se stav vynuluje. Použije se e-mail z nastavení upozornění.
- Rychlejší kontrola před vydáním: e2e kontrola čitelnosti všech obrazovek běží ve světlém a tmavém režimu souběžně.

## 1.130.0

SBOM produktu se stahuje sám.

- **CRA → produkt → SBOM → Stahovat SBOM z adresy**: adresa SBOM (CycloneDX nebo SPDX JSON), volitelný token (posílá se v hlavičce `Authorization: Bearer`, ukládá se šifrovaně), vlastní certifikační autorita serveru nebo vypnuté ověřování TLS (jen lab).
- CONTIX si SBOM stáhne **jednou denně** (nebo tlačítkem Stáhnout teď); komponenty nahradí jen **při změně** a přepočítá párování zranitelností. Ručně nahraný SBOM má přednost – nahradí se jen výslovně.
- Vhodné pro produkty, které SBOM vydávají samy – např. Wombat (`/api/system/sbom` s tokenem jen pro čtení).
- Oprava: metriky zranitelností (měsíční vývoj) vynechávaly aktuální měsíc, když databáze neběžela v UTC.

## 1.129.0

Úkoly z jednání Výboru.

- Každý bod zápisu z jednání Výboru je **úkol ve frontě práce** (termín, odpovědné funkční místo jednání, v popisu odpovědná osoba a odkaz na jednání). U bodu je odkaz **Úkol**.
- Splnění se propisuje **oběma směry**: splněný úkol odškrtne bod v zápisu, zaškrtnutý bod splní úkol; odebraný bod úkol zruší, smazané jednání zruší jeho otevřené úkoly. Změna názvu nebo termínu bodu se přenese do úkolu.
- Bod se sledovaným úkolem už není v povinnostech a kalendáři podruhé.

## 1.128.0

Úkoly z hodnocení zralosti.

- **Řízení ISMS → Zralost**: u oddílu, kde stávající úroveň nedosahuje cíle, **Založit úkol**; tlačítkem **Založit úkoly** pro všechny mezery najednou. Úkol dostane termín podle termínu cíle, prioritu podle velikosti mezery a popis cílové úrovně; u oddílu se pak zobrazuje jeho číslo a stav.
- Úkol odkazuje zpět na hodnocení (ve frontě práce i v kalendáři lhůt); stejný oddíl nedostane druhý úkol. Smazáním hodnocení úkoly nezaniknou.

## 1.127.0

Spolehlivější vydávání.

- **`bun run verify:release`**: jedna kontrola před vydáním – typy, unit, revize, integrační i e2e testy (pravidlo v AGENTS.md).
- **GitHub Actions**: `actions/upload-artifact@v6` (Node.js 24) – bez varování o ukončené podpoře Node.js 20.
- Poznámky k vydání na GitHubu se předvyplní ze CHANGELOGu (skript vydání otevře stránku nového vydání s textem).

## 1.126.0

Roční zpráva pro vedení.

- **Zpráva pro vedení** (přehled, tisk i Word) nově obsahuje: **zralost** (průměr a cíl, oddíly s největším rozdílem, cíle po termínu), **povinné evidence** (vedené, prázdné, neaktualizované), **témata povědomí** podle vyhlášky, **jednání Výboru** v období a otevřené úkoly z jednání a **cíle a plán na další období** (otevřené cíle ISMS k projednání a schválení).
- Nové ukazatele v semaforu: zralost, evidence, témata povědomí, jednání Výboru.
- Rychlejší mapa evidencí a souhrn pro konzultanta (souběžné dotazy).

## 1.125.0

Co je nového.

- Po aktualizaci se uživateli **jednou** nad obsahem stránky zobrazí krátké shrnutí novinek s odkazy na nové obrazovky (Zobrazit vše / Rozumím). Nový uživatel staré novinky nevidí.
- **Nabídka uživatele → Co je nového**: přehled novinek posledních verzí kdykoli.

## 1.124.0

Konzultantský přehled přes instance zákazníků.

- **Administrace → Konzultant → Klienti konzultanta**: jedna tabulka všech zákazníků – stav (v pořádku / vyžaduje pozornost / souhrn nepřišel), míra shody, povinnosti po termínu a blížící se, verze CONTIXu, čas posledního souhrnu; po rozkliknutí souhrn za každou společnost (zralost, rizika, plán zvládání, incidenty, evidence, nejbližší termíny).
- **Odesílání souhrnu konzultantovi** (u zákazníka): jednou denně a tlačítkem Odeslat teď; jen směrem ven, jen počty a stav – žádné názvy rizik, incidentů, aktiv ani osob. **Náhled** ukáže přesně odesílaná data.
- Token klienta vydává konzultant (zobrazí se jednou), lze ho vyměnit nebo klienta odpojit.

## 1.123.0

Hodnocení zralosti.

- **Řízení ISMS → Zralost**: úroveň 0–5 za každý oddíl rámce (§ vyhlášky 409/410, kapitoly a témata ISO 27001, DORA …) – stávající a cílová úroveň, termín dosažení cíle a poznámka.
- **Návrh úrovně z míry shody** v prohlášení o aplikovatelnosti (orientační) a tlačítko pro doplnění návrhů do prázdných řádků.
- **Radarový graf** stávající stav × cíl × předchozí hodnocení a **vývoj v čase** (každé hodnocení je snímek k datu; nové lze založit převzetím posledního).
- **Tisk a Word** se srovnáním s předchozím hodnocením a popisem stupnice – podklad pro vedení i výstup GAP analýzy.

## 1.122.0

- **Detail aktiva → Kde je záznam použit**: kryptografické klíče (termín výměny) a vzdálené přístupy a servisní zásahy (od – do), které se aktiva týkají, s odkazem do evidence.
- **CI**: u tagu vydání se testy neopakují (commit už prošel testy na main) – v GitLabu jen sestavení se SBOM, na GitHubu jen běh na main. Žádné zdvojené pipeline u vydání.

## 1.121.0

Přehlednější graf aktiv a lokality.

- **Graf vazeb: nová vrstva Prostory** – budovy, patra, místnosti a racky mají vlastní pás, seřazený po úrovních (budova nahoře, rack dole). Vrstva „Lidé a dodavatelé“ už prostory neobsahuje.
- **Hrana „Umístěno v“** se kreslí jinak než technická závislost a dá se v grafu vypnout.
- **Lokality → Nový rack**: rack se založí a rovnou umístí do vybrané místnosti.
- Formulář lokality upozorní, když název vypadá jako rack (RACK1, R03, Rozvaděč…) – rack je zařízení, ne lokalita.
- Oprava (1.117.0): tlačítko importu dokumentace má opět popisek „Importovat N dokumentů“, pokud se nic neaktualizuje ani nevyřazuje.

## 1.120.0

Výbor pro řízení KB: zápis z jednání jedním klikem.

- **Zápis (Word)** u jednání Výboru: záznam o průběhu jednání podle § 4 odst. 3 písm. d) – údaje jednání, účastníci, program, projednané podklady, průběh, rozhodnutí, úkoly s odpovědností a termínem a místo pro ověření.
- **Předvyplněný program** nového jednání (kontrola úkolů, přezkoumání SŘBI, rizika, BIA, audity, incidenty a změny, zdroje) a seznam podkladů podle § 4 odst. 2 písm. a)–e).

## 1.119.0

Mapa evidencí přímo v CONTIXu.

- **Řízení ISMS → Mapa evidencí**: 26 povinných evidencí vyhlášky 409 a ISO 27001 (role, Výbor, aktiva, rizika, dodavatelé, školení, incidenty, testy kontinuity, zóny, zdroje logů, klíče, vzdálené přístupy…) s počtem záznamů, poslední změnou a stavem – vedená, prázdná, neaktualizovaná, modul vypnutý. Proklik do evidence.
- **Tisk a Word** – podklad pro auditora; odpovídá dokumentu EVD-00 konsolidované dokumentace.

## 1.118.0

Témata bezpečnostního povědomí podle vyhlášky.

- **Povědomí a školení → Témata podle vyhlášky**: všech 25 témat přílohy č. 6 vyhl. 409 (= příloha č. 3 vyhl. 410) s kurzy, které je pokrývají; nepokrytá témata jsou vyznačená.
- Ve formuláři kurzu se témata přílohy nabízejí jako první („a) Techniky zabezpečení zařízení“…).
- **Fronta práce**: „Plán povědomí nepokrývá N témat přílohy vyhlášky“ s výčtem chybějících písmen.

## 1.117.0

Nahrání nové verze dokumentace do společnosti, která už starou sadu má.

- **Import dokumentace – „Existující dokumenty aktualizovat (nahrát jako novou verzi)“**: dokument se stejným označením (např. POL-07) dostane novou verzi jako návrh se souborem z archivu. Projde kontrolou a schválením, do té doby platí stávající verze. Dokument, který už má rozpracovanou verzi, se přeskočí.
- **Sloupec „Nahrazuje“** v tabulce metadat: náhled ukáže starší dokumenty, které nová sada nahrazuje (např. sloučené směrnice a postupy). Volbou „Vyřadit dokumenty nahrazené novou sadou“ dostanou stav Zrušený – historie a verze zůstávají.
- Konsolidovaná dokumentace 409 v3 a 410 v2 sloupec „Nahrazuje“ obsahuje.

## 1.116.0

Evidence, které dosud chyběly – Mapa evidencí v konsolidované dokumentaci 409 je teď celá v CONTIXu.

- **Výbor pro řízení kybernetické bezpečnosti** (Řízení ISMS): jednání s účastníky, programem, projednanými podklady, rozhodnutími, záznamem a úkoly (odpovědnost, termín). Ve frontě práce je termín příštího jednání (alespoň 1× ročně, § 4 odst. 3) a nesplněné úkoly.
- **Revize detekčních a korelačních pravidel** (SOC → Pravidla): pravidlo / signatura, systém, změna, důvod, kdo provedl a schválil, termín příští revize (§ 21 odst. 3, § 23 odst. 2).
- **Kryptografické klíče** (Certifikáty a TLS): klíče mimo TLS certifikáty – účel, algoritmus, délka, uložení (HSM, trezor, KMS…), ochrana, výjimky a termín výměny; upozornění 60 dní předem, kompromitovaný klíč hned (§ 25).
- **Vzdálené přístupy a servisní zásahy** (Identity a přístupy → Vzdálené přístupy): kdo, kam, proč, jak a do kdy, schválení, nahrávání relace a výsledek; upozornění na nevyřízenou žádost a přístup po konci platnosti (§ 27, § 18).
- Záznamy vlastní funkční místo (předání při změně místa) a jsou v auditním logu.

## 1.115.3

- **Rack a síťová zásuvka bez síťových údajů**: formulář i detail racku (a síťové zásuvky) ukazují jen „Fyzické údaje“ – výrobce, model a sériové číslo; hostname, FQDN, IP a MAC adresy, OS, bezpečnostní zóna a „Dosažitelné z internetu“ se u nich už nezobrazují.

## 1.115.2

Stejný obsah jako 1.115.1 (bezpečnostní oprava rolí ze skupin AD / IdP – viz níže); 1.115.1 nebyla zveřejněna kvůli úpravě testovacích dat.

## 1.115.1

Bezpečnostní oprava přihlášení účty AD a SSO ve skupině společností.

- **Role ze skupin AD / IdP platí jen pro společnost uživatele.** Dřív se zapisovaly ke kořenové společnosti, takže ve sdílené instalaci s více společnostmi dávaly přístup i k ostatním společnostem. U AD platí pro společnost připojení, u SSO pro domovskou společnost uživatele. Migrace přesune dříve zapsané role ze skupin k domovské společnosti uživatele.
- **Připojení AD pro přihlášení má volbu „Společnost uživatelů“** (Administrace → Přihlášení): uživatelé z domény se zakládají v této společnosti a jejich role platí jen pro ni a její dceřiné společnosti. Dříve se všechna připojení zakládala v kořenové společnosti.

## 1.115.0

Přehlednější Lokality: budova › místnost › rack › zařízení.

- **Strom lokalit s racky**: racky se ve stromu zobrazují pod lokalitou, ve které stojí, s počtem zařízení; kliknutím se otevře jejich lokalita.
- **Obsah lokality po úrovních**: místo jednoho seznamu jsou zvlášť podřízené lokality (proklik), racky s jejich zařízeními a technika přímo v lokalitě. Přepínač „Zobrazit i techniku v podřízených lokalitách“ ukáže vše pod lokalitou i s cestou (např. „2. patro › Serverovna › RACK1“), takže seznam odpovídá počtům.
- **Umístění do racku**: tlačítko „Umístit do racku“ přímo u racku; ve formuláři aktiva jsou racky v nabídce „Umístění v lokalitě“ pod svou místností. Rack nejde umístit do racku, který je v něm, a lokalitu nejde dát do racku.
- **Seznam aktiv** ukazuje u umístěných aktiv celou cestu (budova › místnost › rack).

## 1.114.0

Adresa a mapa lokalit (ADR-206).

- **Strukturovaná adresa**: lokalita má ulici a číslo, PSČ, obec a stát; dřívější jednořádková adresa se při úpravě předvyplní do ulice.
- **Poloha**: zeměpisná šířka a délka – zadáním, kliknutím do mapy nebo tlačítkem „Dohledat souřadnice“ podle adresy (OpenStreetMap Nominatim).
- **Mapa**: v detailu lokality je mapa s polohou a odkaz „Otevřít v Mapy.cz“; tlačítko „Mapa lokalit“ ukáže všechny lokality s polohou na jedné mapě (kliknutím se lokalita otevře).
- **Bezpečnost**: mapové podklady i dohledání jdou přes server CONTIXu, prohlížeč dál nekomunikuje s cizími servery. V Nastavení mapy (ikona ozubeného kola v Lokalitách, správa systému) lze mapu i dohledání vypnout nebo zadat vlastní server dlaždic.

## 1.113.0

Webhook z Harboru (ADR-205).

- **Okamžité načtení po skenu**: v CRA → Oznámení výrobců → Harbor lze zapnout webhook. CONTIX vygeneruje adresu a token, které se v Harboru vloží do nastavení webhooku projektu (Notify type HTTP, události „Scanning finished“ a volitelně „Artifact pushed“, Auth Header = token). Po dokončení skenu Harbor sám zavolá CONTIX a dotčené produkty (podle obrazu) se hned načtou – sken i SBOM. Pravidelné načítání zůstává jako záloha.
- Token se zobrazí jen jednou a CONTIX ukládá jen jeho otisk; tlačítkem „Nový token“ ho lze kdykoli vyměnit nebo webhook vypnout. Každé přijetí se zapíše do auditního záznamu.

## 1.112.0

Požadovaná kvalifikace pracovníků dodavatele (ADR-204).

- **Požadavek u dodavatele**: v záložce Smlouvy a dotazníky lze u dodavatele zadat požadovanou kvalifikaci, např. „CCNA alespoň u 2 pracovníků“ nebo „ISO 27001 Lead Auditor“. CONTIX ji průběžně vyhodnocuje proti Certifikátům pracovníků (zapsaným ručně i z dotazníku dodavatele) a ukazuje, kdo požadavek splňuje a dokdy.
- **Upozornění**: nesplněný požadavek, nebo blížící se den, kdy přestane být splněn (končí platnost certifikátů), je v povinnostech, upozorněních a kalendáři lhůt s odkazem na dodavatele.

## 1.111.0

Revize a termíny prvků fyzické bezpečnosti lokalit (ADR-203).

- **Revize u lokality**: u prvků, které lokalita má (EPS, hašení, UPS, EZS, kamery, klimatizace, záložní zdroj…), lze zapsat datum poslední revize / kontroly provozuschopnosti a interval (doporučený ročně, záložní zdroj půlročně). V detailu lokality je u prvku vidět termín další revize, oranžově před termínem a červeně po termínu.
- **Upozornění**: termíny revizí jsou v povinnostech, upozorněních a kalendáři lhůt (30 dní předem) s odkazem přímo na lokalitu.
- **Nálezy a monitor**: revize po termínu je nález v Nálezech (vysoká u EPS, hašení nebo UPS v serverovně či datovém centru) a započítá se do monitoru „Fyzická bezpečnost lokalit“. Po zapsání nové revize se nález sám uzavře.
- **Oprava**: v přehledu povinností týmu chyběla platnost certifikátů osob.

## 1.110.1

Opravy.

- **Přesun dodavatele do jiné společnosti** nově přesune i certifikáty pracovníků dodavatele (dříve zůstaly ve zdrojové společnosti).
- **Stabilní pořadí** inventářů ze sběrače u aktiva (dříve náhodné); testy nových funkcí 1.110 nyní ověřují i oddělení dat podle společnosti.

## 1.110.0

SBOM automaticky z Harboru a certifikáty pracovníků v dotazníku dodavatele (ADR-202).

- **CRA – SBOM z Harboru**: tlačítko „Načíst z Harboru“ (i automatické načítání) nově stáhne i SBOM obrazu, pokud ho Harbor vygeneroval (Harbor 2.11+, „Generate SBOM“ nebo automaticky při push), a doplní komponenty produktu včetně párování se zranitelnostmi. Ručně nahraný SBOM se bez potvrzení nepřepíše – u produktu je odkaz „Nahradit SBOMem z Harboru“. Stav SBOM je vidět u produktu.
- **Dotazník dodavatele – certifikáty pracovníků**: dodavatel v dotazníku vyplní certifikáty a školení svých pracovníků (jméno, certifikát, vydavatel, číslo, platnost) a přiloží doklad. Po odevzdání se zapíší do Certifikátů pracovníků u dodavatele a hlídá se jejich platnost; v detailu dotazníku i v tiskové zprávě je jejich přehled.
- **Oprava**: převod textového umístění aktiv bere zápis místa vždy od nejstaršího aktiva (dříve náhodně).

## 1.109.0

Fyzická bezpečnost lokalit v nálezech a v plnění opatření.

- **Nálezy**: lokalita, které chybí doporučené prvky fyzické bezpečnosti (datové centrum, serverovna, technická místnost, budova), má nález v Nálezech (zdroj Monitoring a zóny) – závažnost vysoká u serverovny / datového centra bez přístupového systému nebo EPS. Po doplnění prvků se nález sám uzavře; lze k němu zapsat výjimku.
- **Průběžné monitorování opatření**: nový monitor „Fyzická bezpečnost lokalit“ – připojte ho k opatření fyzické bezpečnosti (vyhláška 409/410, ISO 27001 A.7) a jeho běhy slouží jako průběžný důkaz a test účinnosti; výjimky jsou lokality s chybějícími prvky.

## 1.108.0

Lokality – dotažení (navazuje na ADR-198).

- **Detail budovy a dalších netechnických aktiv** (informace, služby, procesy, lidé, dodavatelé): místo prázdných technických údajů (IP, MAC, OS) karta Umístění – cesta v lokalitách, druh, adresa a souhrn fyzické bezpečnosti.
- **Rychlá náprava v Kontrole vazeb**: kritickou techniku bez umístění lze rovnou umístit do lokality, u aktiva na více místech ponechat jedno, nesmyslnou vazbu „umístěno v“ odebrat jedním kliknutím.
- **Převod textového umístění**: aktiva s umístěním zapsaným textem („Budova A › 2. patro › Serverovna“) se převedou na lokality – chybějící se založí podle cesty (budova, patro, místnost), existující se znovu použijí a aktiva se do nich umístí.

## 1.107.2

- **Objekt / prostory ve formuláři aktiva**: místo technických údajů (IP, MAC, OS) se ukáže karta Lokalita – druh (budova, patro, serverovna…), nadřazená lokalita a adresa. Technické údaje se neukazují ani u informačních aktiv, služeb, procesů, lidí a dodavatelů.
- **Umístění techniky přímo ve formuláři**: u serveru, síťového prvku apod. lze vybrat lokalitu (budovu, místnost) ze stromu Lokalit; volný text umístění zůstává jako upřesnění.

## 1.107.1

- Anglické znění nových chybových hlášek (lokality, certifikáty osob, Harbor).
- Přehled vazeb mezi evidencemi zná nové vazby: zóna a půdorys v lokalitě, certifikáty pracovníků dodavatele (oprava kontrolního testu v CI).

## 1.107.0

Harbor a opravy zranitelností komponent v CRA (ADR-201).

- **Oprava u každého nálezu produktu**: nejnižší verze s opravou (z rozsahů OSV nebo ze skenu Harboru), příkaz pro aktualizaci podle ekosystému (npm, pip, Maven, Go, Cargo, NuGet, Composer, Bundler, apt, apk, dnf) s tlačítkem Kopírovat a odkazy na opravu a oznámení (FIX / ADVISORY záznamu OSV, odkazy skeneru, vždy i záznam na osv.dev). Do příkazu se dostanou jen bezpečné znaky.
- **Harbor**: v detailu produktu lze zadat obraz („projekt/repozitář:tag“). CONTIX načte výsledek skenu obrazu (Trivy v Harboru) – nálezy s opravenou verzí a odkazy – ručně tlačítkem nebo automaticky (výchozí jednou denně). Nastavení v CRA → Oznámení výrobců: adresa Harboru a robotický účet jen pro čtení (heslo se ukládá šifrovaně).
- **Opravené nálezy se uzavřou samy**: co v novém skenu obrazu (nebo po novém SBOM) už není, je „zmizelé“ a CONTIX navrhne stav VEX **Opraveno**; u známé opravy navrhne **Zasaženo** s popisem akce („Aktualizovat X na verzi Y“). Návrhy lze přijmout jednotlivě nebo všechny najednou a pak exportovat OpenVEX / CycloneDX VEX.
- Oprava občas selhávajícího testu odkazu na kalendář (náhodný token).

## 1.106.0

Utlumení historických zranitelností (ADR-200).

- **Karta Historické zranitelnosti** (Zranitelnosti): kritéria „aktivum se nehlásí déle než N dní“ (vypnutý virtuál, vyřazený počítač) a „nález starší než N dní“, volitelně jen do určité závažnosti a jen z Wazuhu. Náhled ukáže, kolik otevřených zranitelností kritériím odpovídá; jedním tlačítkem se utlumí všechny – se zdůvodněním a volitelnou lhůtou. Aktivně zneužívané (KEV) se ve výchozím stavu neutlumí nikdy.
- **Pravidla utlumení**: kritéria lze uložit jako pravidlo, které se použije po každé synchronizaci Wazuhu – nové historické nálezy utlumí a když se aktivum znovu ozve, jeho nálezy zase otevře. Vypnutí nebo smazání pravidla vrátí jeho nálezy mezi otevřené.
- Nový stav zranitelnosti **Utlumená (historická)**: nepočítá se do semaforu, přehledů ani priorit; po uplynutí lhůty se znovu otevře, když ji zdroj stále hlásí; když ji zdroj přestane hlásit, je vyřešená.
- Ruční utlumení vybraných nálezů v tabulce zranitelností (hromadná akce „Utlumit“) a filtr seznamu podle stáří nálezu a nečinnosti aktiva.

## 1.105.0

Certifikáty a osvědčení osob (ADR-199).

- **Nová záložka Školení → Certifikáty a osvědčení**: externí certifikace (CCNA, CISSP, ISO 27001 Lead Auditor), osvědčení ze školení, oprávnění a licence. Držitelem je uživatel CONTIXu, osoba z personální evidence (zaměstnanec, externista) nebo externí pracovník dodavatele bez účtu.
- **Soubor certifikátu** (PDF, PNG, JPG do 10 MB) se ukládá k záznamu a stahuje se jen jako příloha.
- **Platnost**: filtr platné / brzy vyprší (do 60 dnů) / po platnosti / bez omezení; před koncem platnosti přijde upozornění (nová povinnost „Platnost certifikátu osoby“ v přehledu povinností, e-mailu i Teams). Držitel s účtem ji vidí i v Moje práce.
- **Započtení kurzu**: osvědčení uživatele může splnit kurz z plánu školení – zapíše se do přehledu absolvování (§ 10 odst. 5 vyhl. 409/2025); se změnou nebo smazáním certifikátu se záznam upraví či smaže.
- **Detail dodavatele** ukazuje certifikáty jeho pracovníků.

## 1.104.0

Lokality – budovy, patra, místnosti a datová centra (ADR-198).

- **Nová obrazovka Aktiva → Lokality**: strom Areál › Budova › Patro › Místnost / Serverovna / Datové centrum. Lokalita je aktivum (typ „prostory“), takže má vlastníka, kritičnost, rizika a vazby jako každé jiné aktivum.
- **Umístění techniky**: servery, racky, síťové prvky i podřízené lokality se umisťují do lokality (vazba „umístěno v“); technika v racku se počítá do místnosti racku. Detail aktiva ukazuje celou cestu umístění. Aktivum leží vždy na jednom místě – nové umístění nahradí dosavadní.
- **Fyzická bezpečnost lokality**: přístupový systém, EZS, kamery, EPS, hašení, klimatizace, UPS, generátor, detekce zaplavení, evidence návštěv (ano / částečně / ne), adresa a datum poslední kontroly. U serveroven, datových center, technických místností a budov se ukazují mezery proti doporučenému minimu.
- **Zóny v lokalitě**: bezpečnostní zóna může patřit do lokality; mapu zón lze filtrovat podle budovy. Půdorysy (Mapy) lze přiřadit k lokalitě.
- **Kontrola vazeb**: vazba „umístěno v“ na aktivum, které není lokalitou ani rackem, umístění na více místech, cyklus lokalit, nelogické vnoření (budova v místnosti) a kritická technika bez umístění. Nové vazby „umístěno v“ jinam než do lokality nebo racku se už nepřijmou.
- Oprava: vazba „umístěno v“ se už nepočítá jako síťový tok přes hranici zón (nezakládá nález „vazba přes hranici zón“).

## 1.103.1

Opravy podle připomínek z provozu.

- **Wazuh nespojuje různé počítače do jednoho aktiva**: dva agenti se sdílenou virtuální MAC adresou (FortiClient, Cisco AnyConnect, VMware, lokálně spravované adaptéry) nebo se stejným sériovým číslem (klonované virtuály) se slévali do jednoho aktiva – aktivum pak střídavě ukazovalo jméno a operační systém jiného počítače a druhý počítač v evidenci chyběl. Takové MAC adresy a link-local IP (169.254.x.x, fe80::) se k párování nepoužívají a sériové číslo ani MAC nespojí zařízení s různým jménem. Už chybně spojená aktiva se při další synchronizaci rozdělí sama: druhý agent dostane vlastní aktivum a jeho adresy se z původního odeberou.
- **Síťový sken nezakládá duplicity**: zařízení nalezené jen podle IP adresy (bez MAC a jména, typicky za routerem) se spáruje s existujícím aktivem se stejnou adresou, např. s aktivem z Wazuhu. Dřív založené duplicity („10.32.0.10“ apod.) smažte nebo slučte v Kvalitě dat – další sken je už nezaloží.
- **Opatření holdingu a podřízené organizace se nezdvojují**: když má podřízená organizace vlastní opatření se stejným kódem jako nadřazená (např. N-03), v plnění požadavků se ukáže jen její vlastní; opatření nadřazené organizace bez vlastní obdoby jsou označená „skupina“.
- **Rozbalovací výběr se neořízne**: seznam (osoby, aktiva…) se otevírá nad stránkou, takže ho nezakryje rámeček karty (např. Kvalita dat → Aktiva s nálezy bez technického garanta); když pod polem není místo, otevře se nahoru.
- Rada k opravě zranitelností Windows: `winget` jen na Windows 10/11 a Serveru 2025, na Windows Serveru 2016–2022 instalátor výrobce.

## 1.103.0

Přemýšlení AI modelu podle druhu úlohy (ADR-197).

- **Přemýšlení zvlášť pro rychlé odpovědi a pro analýzy** (Administrace → AI asistent): u modelů s uvažováním (qwen3, qwen3.5, deepseek-r1) lze přemýšlení vypnout tam, kde uživatel na odpověď čeká (dotaz v přirozeném jazyce, Zeptej se dokumentace, odpovědi nad záznamy, otázka SOC poradci), a ponechat zapnuté u analýz a návrhů, kde zlepšuje kvalitu (návrhy k rizikům, aktivům a dokumentům, plán nápravy, rozbor zranitelnosti, triáž a rozbor alertů, shrnutí bezpečnostních testů, vytěžení PDF). Výchozí volba „Podle obecného nastavení“ zachová dosavadní chování.
- Test příznaku spustitelnosti skriptů čte režim souborů přímo z indexu gitu – obraz CI program `git` nemá.

## 1.102.2

- **Vypnutí přemýšlení AI modelu** (Administrace → AI asistent → *Přemýšlení modelu*): u modelů s uvažováním (qwen3, qwen3.5, deepseek-r1) lze přemýšlení vypnout a dostat rychlé odpovědi – stejně jako `ollama run … --think=false`. Ollama dostane parametr `think`, OpenAI-kompatibilní servery (Ollama /v1, llama.cpp, vLLM) standardní `reasoning_effort: "none"`. Odmítne-li server parametr, dotaz se zopakuje bez něj. Výchozí volba posílá dotazy jako dosud. Podnět z pilotního provozu.
- Test příznaku spustitelnosti skriptů kontroluje režim uložený v gitu (runner CI může kód vytáhnout bez příznaku na disku).

## 1.102.1

Opravy podle připomínek z provozu.

- **Opravené zranitelnosti z Wazuhu se spolehlivě uzavírají**: když čtení z Wazuh Indexeru u velké instalace spadlo uprostřed (vypršení stránkování, časový limit), neuzavřelo se nic a běh přitom vypadal jako dokončený. Zranitelnosti se teď čtou seřazené podle agenta – při přerušení se uzavřou opravené u všech agentů, kteří se stihli celí načíst, a log řekne, kde čtení skončilo. Neúplné čtení (méně záznamů, než Indexer ohlásil) naopak nic neuzavře omylem. Stránkování Indexeru má delší platnost (5 min).
- **Nálezy identit ukazují jméno**: nálezy počítačů a účtů (např. „Systém bez podpory výrobce“) měly v registru nálezů, úkolech, výjimkách a reportu místo názvu vnitřní kód (`computer:…`). Nově přihlašovací jméno účtu nebo název počítače; hledání v registru najde i podle názvu. Už založené úkoly se při aktualizaci přejmenují.
- **Širší rozbalovací výběr** (osoby, garanti, zástupci): seznam se roztáhne podle obsahu až na 32 rem, jméno má přednost a zkracuje se jen pomocný text (funkce, e-mail), celý je v bublině.

## 1.102.0

Rychlejší Přehled a trvalá kontrola čitelnosti (ADR-196).

- **Přehled jedním dotazem pro technické karty**: bezpečnostní testy, monitoring a zóny, certifikáty TLS, SOC, konfigurace serverů a provoz se načítají jedním požadavkem místo sedmi a prohlížeč nestahuje celé seznamy (certifikáty, mapa zón, politiky SCA) – jen čísla pro karty. Oprávnění a moduly platí stejně jako u samostatných obrazovek.
- **Trvalá kontrola čitelnosti** v automatických testech: každé vydání projde všechny hlavní obrazovky ve světlém i tmavém režimu (i se systémem v tmavém režimu) a hlídá kontrast textu, textů v grafech a tlačítek při najetí myší, vodorovné přetečení a zúžené záhlaví. Chyby typu „bílá na bílé“ z verzí 1.98.1–1.98.2 se tak už nevrátí bez povšimnutí.

## 1.101.0

Odběr kalendáře lhůt a vylepšení bezpečnostních zón (ADR-195).

- **Odebírat v kalendáři** (Kalendář lhůt): osobní adresa odběru pro Outlook nebo Google Kalendář – lhůty se v kalendáři aktualizují samy. Adresa slouží jen ke čtení lhůt, vždy s aktuálními oprávněními uživatele, jde omezit na jednu společnost a na zákonné lhůty a kdykoli zrušit. Ukládá se jen otisk tokenu.
- **Navrhnout rozsahy** (Bezpečnostní zóny): návrh rozsahů ze síťových segmentů skenů a z podsítí IP adres aktiv, které zatím nejsou v žádné zóně, s předvybranou zónou podle typů aktiv (pracovní stanice → Uživatelé, servery → Servery, síťové a bezpečnostní prvky → Správa, IoT/OT → OT, dostupné z internetu → DMZ). Rozsahy se ručně nemusí opisovat.
- **Řízený přechod**: u rizikové vazby přes hranici zón jde zapsat firewall, proxy nebo jump server (z evidence) či popis pravidla – nález se uzavře a vazba je v mapě zelená. Nový seznam vazeb přes hranice zón pod mapou.
- **IPv6 v zónách**: rozsahy i zařazení aktiv podle IPv6 adres (nejpřesnější rozsah vyhrává napříč IPv4 i IPv6).

## 1.100.0

Prioritizace zranitelností – opravy místo tisíců nálezů (ADR-194).

- **Přehled – karta Zranitelnosti** ukazuje počet **prioritních k opravě** (P1 + P2) místo všech otevřených nálezů, rozpad podle priority, aktivně zneužívané (KEV), po termínu opravy, kolik % prioritních vyřeší 10 aktualizací a nejúčinnější aktualizaci.
- **Plán oprav podle balíčků**: nad tabulkou souhrn „prvních 10 aktualizací odstraní X % prioritních“, u každého balíčku počet odstraněných prioritních s kumulativním podílem, **cílová verze** ze skeneru (Trivy, Grype …) a nejbližší **termín opravy** podle lhůt priority.
- **Naplánovat opravu**: z řádku plánu vznikne úkol „Aktualizovat balíček …“ s dotčenými aktivy, cílovou verzí, nejprioritnějšími CVE a termínem.
- **Povinnost „Oprava zranitelností“** na aktivu nově jmenuje aktualizaci, která na něm odstraní nejvíc prioritních zranitelností.

## 1.99.0

Technická bezpečnost na Přehledu (ADR-193).

- **Bezpečnostní testy i v souhrnu skupiny**: karta bezpečnostních testů se dosud v pohledu „Celá skupina“ nezobrazovala; nyní sčítá všechny společnosti v rozsahu.
- **Nové karty v sekci Technická bezpečnost**:
  - *Monitoring a zóny* – otevřené nálezy z monitoringu (odpojení či zastaralí agenti Wazuhu) a kontrol zón, rizikové vazby přes hranice zón, zařazení aktiv do zón;
  - *Certifikáty a TLS* – prošlé, brzy vypršující a nálezy konfigurace TLS;
  - *SOC – bezpečnostní alerty* – otevřené alerty podle závažnosti, bez analytika, eskalace a doba do převzetí;
  - *Konfigurace serverů (CIS)* – podíl splněných kontrol konfigurace z Wazuh SCA;
  - *Provoz a zálohy* (správce) – provozní kontroly, problémy a poslední úspěšná záloha.
- Karta „Co mám udělat tento týden“ a Kalendář lhůt: data bez nesmyslného času (např. „1. 1. 2026“ místo „01.01.26 1:00“).

## 1.98.2

Opravy rozvržení a tmavého režimu.

- **Záhlaví stránek s mnoha tlačítky** (např. Aktiva): při velkém počtu akcí se popis stránky zúžil na úzký sloupec po jednom slově. Nadpis a popis mají teď základní šířku a tlačítka se zalomí pod ně.
- **Tmavý režim podle CONTIXu, ne podle systému**: některé obrazovky (projekty, přístupy a IdM, mapy a půdorysy, CRA, profil) měly vlastní tmavé barvy, které se zapínaly podle nastavení systému (macOS/Windows v tmavém režimu). Ve světlém režimu CONTIXu pak dělaly tmavé ostrůvky a v tmavém světlé pruhy při najetí myší. Odstraněno – tmavý režim řídí jen volba v CONTIXu.
- **Hlavní tlačítka v tmavém režimu**: při najetí myší zesvětlela do bledé barvy s bílým textem (např. „Přečíst a potvrdit“). Nyní jen mírně zesvětlí plnou barvu.
- Kontrola všech obrazovek (světlý i tmavý režim, šířka 1280 a 1700 px): bez dalších nalezených problémů s kontrastem či přetečením.

## 1.98.1

Opravy zobrazení grafu vazeb aktiv.

- **Tmavý režim grafu vazeb aktiv**: uzly měly bílou výplň s bílým textem a vrstvy světlé pásy s rozmazanými popisky. Výplň uzlů, pásy vrstev a zvýraznění dopadu výpadku se teď řídí barvami režimu (světlý i tmavý). Totéž pro štítky aktiv na mapě bezpečnostních zón.
- **Graf na celou obrazovku**: nové tlačítko vpravo nahoře zobrazí graf přes celou obrazovku (zpět tlačítkem nebo klávesou Esc). Dosavadní tlačítko se šipkami jen vrací pohled na celý graf – nově má popisek „Celý graf“.

## 1.98.0

Tento týden a kalendář zákonných lhůt (ADR-192).

- **Co mám udělat tento týden** – nová karta na Přehledu: zákonné lhůty na příštích 7 dní a vše po termínu, kritické nálezy a vysoké nálezy s termínem do týdne a pro správce nedokončené povinné kroky nastavení. Každá položka vede rovnou na místo, kde se řeší.
- **Kalendář lhůt** (menu pod Moje práce): termíny z celé evidence po měsících s právním základem – hlášení a ohlášení NÚKIB, zavedení opatření do 1 roku od rozhodnutí o registraci, přezkumy ISMS, rizik a dokumentů, audity, testy kontinuity, přezkumy přístupů, smlouvy a zprávy dodavatelů, GDPR, AI Act, CRA a **test obnovy zálohy** (do 92 dní od posledního úspěšného). Filtr *Jen zákonné lhůty*, právní základ a období 3–24 měsíců.
- **Export do Outlooku / Google Kalendáře**: tlačítko *Stáhnout do kalendáře (.ics)*; zákonné lhůty mají připomínku 7 dní předem, opakovaný import termíny přepíše, nezdvojí.

## 1.97.0

Bezpečnostní zóny a vrstvená mapa (ADR-191).

- **Bezpečnostní zóny** (Aktiva → Bezpečnostní zóny): jedním tlačítkem vznikne výchozí sada Internet, DMZ, Hosté, Uživatelé, Servery, Správa a OT s úrovní důvěry 0–4. Zóny jde přejmenovat, smazat a přidávat **vlastní** (např. Kamery, Interní DMS) s vlastní úrovní důvěry – základ je hotový, další vrstvy si doplníte podle své sítě.
- **Zařazení aktiv podle IP**: do zóny zapíšete rozsahy IP a aktiva se zařadí sama (nejpřesnější rozsah vyhrává); přepočet po uložení zóny, tlačítkem i plánovačem. V detailu aktiva jde zónu nastavit ručně a zase vrátit na automatiku.
- **Vrstvená mapa zón**: zóny od nedůvěryhodné po kritickou, u aktiv sběr dat a dostupnost z internetu, šipky vazeb přes hranice zón obarvené podle rizika (skok o víc úrovní nebo do správy či OT = červená).
- **Kontroly segmentace jako nálezy** (zdroj registru nálezů se nově jmenuje *Monitoring a zóny*): aktivum v DMZ / z internetu bez sběru dat, pracovní stanice v zóně serverů či správy, riziková vazba přes hranici zón, zóna bez sledovaného aktiva. Po nápravě se nález sám uzavře.

## 1.96.0

Nálezy monitoringu a report počítačů z AD (ADR-190).

- **Nálezy z odpojených agentů Wazuhu**: v registru nálezů je nový zdroj **Monitoring (Wazuh)** – agent bez spojení déle než 7 dní (u serveru vysoká závažnost) a agent se starší verzí než manager. Nález má aktivum, garanta, lhůtu podle závažnosti a jde z něj založit úkol nebo zapsat výjimku s termínem. Jakmile se agent znovu připojí nebo aktualizuje, nález se sám uzavře (i s úkolem). Přepočítává se po synchronizaci Wazuhu a pravidelně plánovačem.
- **Report „Počítače a servery z AD“** (Word / tisk do PDF, v záložce Počítače i v Reportech identit a v měsíčním rozesílání garantovi): stav podle rolí, systémy bez podpory výrobce s kolonkou rozhodnutí, aktivní servery bez sběru dat, neaktivní počítače podle OU, počítače bez LAPS nebo s neomezenou delegací.
- AI plán oprav dostává u nálezů monitoringu jen pseudonym serveru (bez jména a IP).

## 1.95.0

Provozní pojistky (ADR-189).

- **Zálohovat a otestovat obnovu** jedním tlačítkem v Administrace → Provoz: služba záloh požadavek převezme do minuty, vytvoří zálohu a obnoví ji do dočasné databáze; výsledek se objeví v seznamu záloh a kontrola „Test obnovy“ zezelená. Bez příkazů na serveru.
- **Instalátor sondy kontroluje síť**: ověří DNS server, překlad jména CONTIXu, spojení na jeho port a internet. Když sonda nemá DNS nebo nezná jméno CONTIXu, zeptá se na ně (nebo `--dns IP`, `--contix-ip IP`) a zapíše je; chybějící nástroje vypíše i s příkazem k instalaci.
- **Pojistka**: automatický test hlídá, že skripty v `infra/scripts` mají příznak spustitelnosti (chyba „command not found“ z 1.92.1 se nemůže opakovat).

## 1.94.0

Podněty z pilotního provozu (ADR-188).

- **Průvodce nastavením – Organizace**: už nehlásí chybějící údaje, když jsou vyplněné. Kontroluje profil aktivní společnosti (dříve četl staré globální nastavení), regulované služby vyžaduje jen v režimu zákona a uzná je i ze zapsaného posouzení; odkaz vede na Nastavení nebo Společnosti podle toho, kde se údaje vyplňují.
- **Ohlášení regulované služby – oprava záznamu**: tlačítko *Opravit záznam o ohlášení* změní datum a číslo podání; se zaškrtnutím *Ohlášení obsahovalo aktuální údaje* se současné údaje vezmou jako ohlášené a nevznikne ohlášení změny (např. když jste ohlašovali už dříve a údaje doplnili až teď). *Zrušit záznam o ohlášení* vrátí stav na „k ohlášení“. U prvního záznamu je nápověda, že přibližné datum jde později opravit.
- **Rozhodnutí NÚKIB o registraci**: v kartě ohlášení zapíšete datum doručení a číslo jednací a přiložíte PDF rozhodnutí. CONTIX ukáže termín **zavedení bezpečnostních opatření (1 rok od doručení)** se zbývajícími dny a odpovědné funkční místo dostane povinnost v Moje práce.
- **Test obnovy zálohy**: `restore.sh --test` bez názvu souboru otestuje nejnovější zálohu. Hlášení v Administrace → Provoz i dokumentace uvádějí celý příkaz: `cd /opt/contix && sudo docker compose --profile full run --rm backup restore.sh --test`.
- **Instalace na Debian 13**: návod instalace Dockeru bere repozitář podle distribuce (dříve vždy Ubuntu, na Debianu nefunkční).

## 1.93.1

- Oprava: `infra/scripts/update.sh` v 1.92.1 ztratil příznak spustitelnosti, takže `sudo ./infra/scripts/update.sh` hlásil „command not found“. Příznak je zpět; pro jistotu lze vždy spustit i `sudo bash ./infra/scripts/update.sh`.

## 1.93.0

Mapa propojení – připojená zařízení Wazuhu (ADR-187).

- Kliknutím na uzel Wazuhu v mapě propojení se v panelu ukážou **připojená zařízení a jejich stav**: aktivní, bez spojení déle než 7 dní, odpojená, čekající na připojení, se starší verzí než manager a odebraná z Wazuhu; pod tím problémoví agenti s IP, dobou bez spojení, verzí a kritickými zranitelnostmi.
- **Všechna zařízení** v okně: filtry podle stavu, hledání (jméno, IP, skupina, systém), poslední spojení, verze, systém, skupiny Wazuhu, odkaz na aktivum a počet zranitelností; export CSV / XLSX.
- Uzel Wazuhu nově varuje, když jsou agenti bez spojení déle než 7 dní, a informuje o odpojených a zastaralých agentech; v údajích je počet aktivních a odpojených agentů.
- Stav je z poslední synchronizace Wazuhu (bez dalšího zatížení Wazuh API).

## 1.92.1

- Oprava: `update.sh` spuštěný přímo ze složky `infra/scripts` (`./update.sh`) po úspěšné aktualizaci nenašel kontrolu `verify.sh` („No such file or directory“). Kontrola se teď volá z kořene instalace bez ohledu na to, odkud se skript spustil.

## 1.92.0

Identity a přístupy – přehlednější dlaždice nálezů (doplněk ADR-186).

- Dlaždice nálezů podle pravidla jsou rozdělené do skupin **Účty a hesla**, **Privilegovaný přístup** a **Počítače a servery**; u skupiny je počet nálezů a základ (z kolika povolených účtů / privilegovaných účtů / počítačů).
- Každé pravidlo má barevný proužek podle nejvyšší závažnosti svých nálezů, podíl v procentech s ukazatelem a řadí se od nejzávažnějšího a nejčastějšího. Kliknutím se filtr nastaví nebo zruší jako dosud.

## 1.91.0

Identity a přístupy – počty aktivních a neaktivních objektů v adresáři (ADR-186).

- **Objekty v adresáři** v Přehledu: účty (aktivní, neaktivní, nikdy nepřihlášené, zakázané; uživatelé / servisní / hosté / privilegované a kolik z nich je aktivních), počítače (aktivní, neaktivní, zakázané; řadiče, servery, stanice) a skupiny (celkem, privilegované) s podílem v procentech. Kliknutím se otevře příslušný seznam s filtrem.
- **Záložka Účty**: dlaždice aktivní / neaktivní / nikdy nepřihlášené / zakázané a nový filtr *Aktivita*.
- **Záložka Počítače**: dlaždice a výběr *Aktivní*.
- Aktivní = povolený a přihlášený v limitu ze zásad zdroje (stejný jako u nálezů, výchozí 90 dní). U Entra ID bez údaje o přihlášení (chybí licence) se účet vykazuje jako „přihlášení neznámé“, ne jako nikdy nepřihlášený.

## 1.90.0

Identity a přístupy – počítače a servery z Active Directory (ADR-185).

- **Záložka Počítače**: zdroj AD nově čte (jen pro čtení) i počítače – roli (řadič domény, server, stanice), operační systém a jeho podporu výrobcem, poslední přihlášení, LAPS, delegaci a OU. Souhrnné dlaždice (neaktivní, bez podpory, bez aktiva, servery bez sběru dat, podíl LAPS), filtry a export CSV / XLSX. Načítání lze u zdroje vypnout.
- **Vazba na aktiva**: počítač se sám spáruje s aktivem podle jména nebo DNS (jen jednoznačná shoda, údaje aktiva se nepřepisují, doplní se prázdné FQDN a systém); aktivum dostane zdroj „Active Directory“. Vybrané počítače bez aktiva lze **hromadně založit jako aktiva**.
- **Nové nálezy**: neaktivní počítač, systém bez podpory výrobce, neomezená delegace Kerberos, počítač bez LAPS, LAPS v doméně nenasazen, počítač ve výchozím kontejneru Computers a **server bez sběru dat** (bez agenta CONTIX, sběrače i Wazuhu). Nálezy ukazují počítač a odkaz na aktivum, filtrují se podle počítače a jdou do reportů, exportů i registru nálezů jako ostatní.
- **Mapa propojení**: karta pokrytí ukazuje aktivní servery z AD a kolik z nich nemá aktivum v CONTIXu.
- Nastavení zdroje AD: *Načítat počítače a servery* a *Počítač neaktivní po dnech*.

## 1.89.0

Identity a přístupy – práce s nálezy a reporty (ADR-184).

- **Počty u filtru**: volby *Pravidlo* a *Závažnost* ukazují počet nálezů (s ostatními filtry); nad tabulkou je řádek **dlaždic podle pravidla** – kliknutím se filtr nastaví nebo zruší.
- **Export CSV a XLSX podle aktuálního filtru** (stav, závažnost, pravidlo, zdroj, hledání) přímo nad tabulkou nálezů; CSV dřív bralo jen stav a zdroj.
- **Cílené reporty Word / PDF** z filtru: *Neaktivní a nikdy nepřihlášené účty* (seskupení podle útvaru nebo OU, privilegované nahoře, sloupec pro rozhodnutí vedoucího a podpis), *Privilegované účty* (skupiny, stáří hesla, SPN, delegace, MFA, otevřené nálezy) a *Souhrn pro vedení* (stav, počty podle pravidel, vývoj za 6 měsíců, největší rizika). PDF tiskem stránky, s převodní službou i přímo.
- **Měsíční rozesílání** vybraných reportů garantovi modulu (funkční místo z panelu *Jak postupovat*) od zvoleného dne v měsíci, Word nebo PDF v příloze; tlačítko *Odeslat teď*.
- **Hromadné akce v Nálezech**: výběr otevřených nálezů → hromadná výjimka se společným odůvodněním a termínem, nebo úkoly (uzavřou se samy po vyřešení nálezu).

## 1.88.0

Vazby a slepá místa (ADR-183) – zjištění teď dojdou tam, kde mají něco změnit.

- **Signály u opatření a požadavků (SoA)**: nesplněný nebo neproběhlý monitor, otevřená neshoda z auditu, kritický / vysoký nález testu, incident za 90 dní, neúčinný poslední test a prošlé důkazy se ukazují v seznamu opatření, v detailu opatření a u požadavku v SoA. Požadavek ve stavu splněno / částečně se závažným signálem je označen „k přehodnocení“. Míru shody CONTIX sám nemění – rozhoduje člověk.
- **Nepřímé podněty k přehodnocení rizika**: riziko nad primárním aktivem nebo procesem dostane podnět i z podpůrných aktiv (incident, zranitelnost, nález serveru, nález testu, SOC, změna) – v seznamu podnětů označené „nepřímo“. Nový podnět: zranitelnost vlastního produktu (CRA) navázaná na riziko.
- **Software ze serverů s agentem CONTIX a sběračem** se zapisuje k aktivu (při změně balíčků) – infoservis a vyhledávání podle softwaru servery vidí i bez Wazuhu.
- **Upozornění na zdroje dat**: nový druh upozornění – agent, koncentrátor, sběrač, Wazuh, konektor nebo nespárovaný server ve stavu chyba / varování na mapě propojení jde do souhrnu bezpečnostního týmu a Teams.
- **Servery bez aktiva**: v seznamu serverů tlačítko *Spárovat / založit aktiva* pro všechny nespárované najednou (jednoznačná shoda se spáruje, jinak se aktivum založí).
- **Identity v registru nálezů**: nálezy účtů a porušení oddělení povinností (SoD) jsou v registru nálezů, v metrikách nápravy a lze z nich založit úkol.
- **Úkoly ze zranitelností**: z registru nálezů lze založit úkol k zranitelnosti (garant aktiva, termín podle lhůt oprav). Úkoly ze zranitelností, nálezů identit a SoD se uzavřou samy, když zdroj přestane být otevřený. Krok plánu nápravy s jedním nálezem zakládá úkol navázaný na nález.
- **Souhrn pro garanty aktiv** obsahuje i kritické a vysoké zranitelnosti a neshody auditů k aktivu.
- **Úkoly projektů v Moje akce** (aktivní projekty).
- **Rozsah auditu**: audit se navazuje na procesy, opatření a aktiva; záložka *Pokrytí* ukazuje, co nebylo v rozsahu dokončeného auditu za 1–5 let. Audity jsou ve zpětných vazbách aktiva, procesu a opatření.
- **Kvalita dat**: nová kontrola *Aktiva s nižší kritičností než proces, který podporují* (priorita nálezů se řídí kritičností aktiva).
- **Úklid odkazů na smazané záznamy**: štítky, výjimky kompenzované opatřením, vazby infoservisu a tikety se po smazání záznamu odstraní, úkol ztratí jen zdroj; počty u štítků už smazané záznamy nezahrnují.

## 1.87.0

- **Hardening jako důkaz k opatřením** (ADR-182, fáze A): každá kontrola hardeningu je namapovaná na požadavky vyhlášky 409 a 410, ISO/IEC 27001:2022 (příloha A) a CIS Controls v8 – např. synchronizace času k § 22 odst. 6 vyhlášky 409, zamykání účtů k § 19 odst. 1 písm. b), slabé šifry SSH ke kryptografickým požadavkům.
- **Nové monitory opatření**: *Hardening serverů – skóre* (průměrné skóre serverů s agentem CONTIX, výjimky = servery pod prahem) a *Hardening serverů – vybrané kontroly* (podíl splněných kontrol na všech serverech; bez výběru se použijí kontroly podle požadavků opatření). Volitelně jen produkční servery a jen hlášení z posledních N dní. Každý běh je záznam pro test provozní účinnosti (SOC 2 Type II).
- **Detail opatření → Zajištění**: karta *Hardening serverů k opatření* – které kontroly patří k požadavkům opatření, kolik serverů je splňuje a které ne (s odkazem na server).

## 1.86.1

- **Mapa propojení**: barva agenta a serveru ukazuje jen stav spojení. Nízké skóre hardeningu a vysoké nálezy jsou v panelu detailu jako informace a skóre je u uzlu barevně (červeně pod 65 %, oranžově pod 85 %, jinak zeleně). Dlouhý název serveru se už nepřekrývá se skóre.

## 1.86.0

- **Mapa propojení po zónách** (ADR-181): každá zóna sítě je vlastní pruh s koncentrátorem a jeho agenty, zvlášť sběrače se servery, vpravo bezpečnostní monitoring (Wazuh, sondy, síťový sken), evidence a identity (NetBox, JIRA, AD / Entra ID) a služby (AI, CISA KEV / EPSS, e-Sbírka, e-mail / Teams, převod dokumentů, zálohy). U spojení protokol a port a počet zpráv za 24 hodin, u uzlů stav, odznak (skóre hardeningu, počet agentů) a první důvod problému.
- **Panel detailu**: klik na uzel ukáže, proč má daný stav (ticho, zastaralá verze, čekající nebo nespárovaný agent, fronta, končící certifikát CA zóny, selhaná synchronizace…), údaje, spojení a odkazy na server, hardening, aktivum nebo konektor. Přepínač *Jen problémy*, *Celá obrazovka*, sbalování zón s mnoha servery, ovládání klávesnicí.
- **Pokrytí serverů**: kolik aktivních serverů posílá data přes agenta, sběrač nebo Wazuh, které nemají žádný sběr a které hlásí agent i sběrač současně.
- **Přehled**: nová dlaždice *Stav sběru dat* (zmenšená mapa zón, souhrn, problémy, pokrytí) a samostatná stránka *Discovery → Mapa propojení* pro správu, discovery i SOC.
- **Kontrola vazeb**: servery se ke sběrači přiřazují podle ID připojení (dříve podle názvu – dva sběrače se stejným jménem se pletly), agenti ke koncentrátoru podle ID, zóny bez ohledu na velikost písmen; servery hlášené přes neexistující připojení se hlásí jako problém. Stav i vazby počítá server jednou funkcí (`buildIntegrationMap`), stejně pro všechna zobrazení.

## 1.85.0

- **Hardening serveru** (ADR-180): v detailu serveru nová záložka *Hardening* se skóre a kontrolami podle CIS Benchmark a doporučení NÚKIB – SSH (včetně šifer, MAC a výměny klíčů), parametry jádra a sítě (sysctl), volby připojení /tmp, /var/tmp a /dev/shm, práva citlivých souborů, politika hesel a zamykání účtů, sudo bez hesla, účty bez hesla, AppArmor / SELinux, auditd a centrální záznamy, synchronizace času, rizikové služby, agent detekce, moduly jádra (USB úložiště, nepoužívané protokoly a souborové systémy), heslo zavaděče, aktualizace a Docker. U každé kontroly očekávaný stav, zjištěná hodnota, proč to vadí a jak to opravit. Nesplněné kontroly vysoké a střední závažnosti jsou zároveň nálezy serveru (úkoly, přijetí rizika). Vyhodnocení je v CONTIXu – agent posílá jen hodnoty.
- **Kontejnery v detailu**: kontejnerový engine (verze, rootless / userns, API po síti, práva soketu, skupina docker, icc, live-restore), u každého kontejneru stav, health, uživatel, oprávnění jádra, síť / PID / IPC hostitele, seccomp / AppArmor, no-new-privileges, kořen jen pro čtení, zařízení, limity, připojené svazky a bezpečnostní nálezy; image s velikostí a použitím.
- **Nové nálezy serveru**: kontejner se soketem Dockeru, se sítí nebo procesy hostitele, s nebezpečnými oprávněními jádra, bez seccomp / AppArmor, se zapisovatelnou systémovou složkou hostitele; API Dockeru po síti bez TLS; uživatelé ve skupině docker.
- **Agent 0.3** posílá kontejnery, image a engine (Docker i Podman, jen čtení přes lokální soket), aktualizace a restart, nastavení SSH serveru a fakta pro hardening. Sběrač 1.2 posílá podrobnosti o kontejnerech.

## 1.84.0

- **Agenti a koncentrátory** (ADR-177): registrace koncentrátoru jednorázovým kódem, schvalování agentů, podepsané zprávy a dávkový příjem. Údaje agenta (systém, porty, služby, balíčky, přihlašovací účty, SSH klíče, firewall, plánované úlohy) se promítnou do inventáře serveru; při jednoznačné shodě se server spáruje s aktivem sám, jinak nabídne *Založit aktivum* nebo *Spárovat*. Nezpracované zprávy schválených agentů se dozpracují po startu API a každých 10 minut.
- **Mapa propojení** v Konektorech: co s čím komunikuje (CONTIX, Wazuh, sběrače, koncentrátory, agenti, skenery) včetně stavu spojení.
- **Detail aktiva** přeuspořádán: přehled ve dvou sloupcích, kompaktní karta inventáře serveru se seskupenými nálezy, zranitelnosti na vlastní záložce.
- **Jednotný vzhled** (ADR-179): výchozí motiv Noc v tónech přihlašovací obrazovky – v tmavém režimu soumračně levandulový podklad s tmavě modrými kartami, lištou a panelem, ve světlém jemně levandulový podklad s bílými kartami; přihlášení vypadá stejně v obou režimech. Jedna podoba KPI dlaždic na všech stránkách, název stránky v drobečkové navigaci místo „Detail“.
- **Detaily záznamů se otevírají jako přehled**, úpravy tlačítkem *Upravit* (*Uložit* / *Zrušit úpravy*): rizika, opatření, dodavatelé a GDPR mají přehled s dlaždicemi, ostatní detaily (incidenty, audity, plány kontinuity, BIA, změny ISMS, dokumenty, školení, CRA, AI Act, SOC 2, procesní karta) zobrazí formulář jen ke čtení. Průběžná práce (hlášení, zjištění, verze dokumentů, testy, úkoly) funguje bez přepnutí.

## 1.83.0

- **Příručka vedoucího útvaru a garanta** (ADR-176): nová role v nápovědě a v příručce ke stažení – za co odpovídá vedoucí, vlastník a technický garant, Moje práce, týdenní souhrn, lhůty a eskalace nálezů, přehled útvaru, chybějící údaje a hromadné úpravy, změny lidí, práce z telefonu. Role se nabídne každému, kdo vidí aktiva, procesy nebo úkoly.
- Nápověda doplněna o novinky 1.78–1.82 (import útvarů a štítků, hromadné úpravy procesů, dodavatelů a úkolů, útvar dodavatele).
- **Předvolba Mistral AI** v Administrace → AI: adresa OpenAI-kompatibilního rozhraní, model `mistral-small-latest` a vektory `mistral-embed` jedním kliknutím (cloudová služba – texty odcházejí ke zpracovateli).

## 1.82.0

- **Přístupnost (WCAG 2.1 AA)** (ADR-175): kontrola 80 obrazovek nástrojem axe na mobilu i počítači, ve světlém i tmavém režimu – opraveno vše nalezené. Tlumený text má dostatečný kontrast (dříve 2,6 : 1), výběrové filtry v lištách mají přístupný název (i budoucí – automaticky z první volby), posuvné tabulky jdou ovládat klávesnicí, graf vazeb a ukazatel stavu aktiva mají správné role, aktivní podsekce a odkazy čitelné i v tmavém režimu.
- **Mobil**: ověřeno, že žádná z kontrolovaných obrazovek na šířce telefonu (390 px) nevytváří vodorovný posun stránky; tabulky se posouvají uvnitř karty.
- Nový test hlídá obojí (posun stránky na mobilu a ovládací prvky bez názvu) na hlavních obrazovkách.

## 1.81.0

- **Ukázková data z Administrace** (ADR-174): v Administrace → Společnosti tlačítko *Založit ukázku* (fiktivní „Vzorová strojírna a.s. (ukázka)“ přes stejná API jako z aplikace) a *Odstranit ukázku* – smaže ukázkovou společnost se všemi jejími záznamy, ostatní společnosti se nedotkne. Odstranit lze jen společnost označenou jako ukázka.
- **Bohatší ukázka**: aktiva, dodavatelé a dokumenty mají odpovědné útvary, štítky a umístění – přehled útvaru, filtry a vazby jsou při předvádění hned vidět.

## 1.80.0

- **Odpovědný útvar dodavatele a dokumentu** (ADR-173): u dodavatele útvar, který vztah řídí; u dokumentu útvar, kterému patří (nový dokument bez volby převezme útvar gestora, stávající dokumenty se doplnily stejně). Útvar se vybírá ze struktury organizace a musí patřit do stejné společnosti.
- **Filtry a přehled útvaru**: seznamy dodavatelů a dokumentů se filtrují podle útvaru včetně podřízených; přehled útvaru v Organizaci ukazuje i počet aktivních dodavatelů a platných dokumentů s odkazem do filtrovaného seznamu.
- Útvar dodavatele lze nastavit i hromadně v seznamu a importem (sloupec *Útvar*).

## 1.79.0

- **Hromadné úpravy procesů a dodavatelů** (ADR-172): v seznamu procesů (zobrazení Seznam) zaškrtnout procesy a najednou nastavit vlastníka (funkční místo), útvar, kritičnost, typ procesu nebo přidat / odebrat štítky; u dodavatelů významnost, data mimo ČR, stav spolupráce, interval a datum posledního přezkumu a štítky. Stav procesu se dál mění jen schválením verze.
- **Úkoly**: hromadná lišta nově nastaví i prioritu a odpovědnou osobu (aktivní uživatel).

## 1.78.0

- **Import útvarů a štítků** (ADR-171): import aktiv rozpozná sloupec *Útvar* / *Odpovědný útvar* a přiřadí útvar ze struktury organizace (podle názvu nebo kódu, bez ohledu na diakritiku a velikost písmen); neznámý útvar se založí jednou a náhled na to upozorní. Dosavadní textový sloupec je nově *Správce (text)*, staré šablony se dál načtou.
- **Štítky v importu rizik, procesů, opatření a dodavatelů**: sloupec *Štítky* (oddělené čárkou) se zapíše do společného katalogu; při opakovaném importu vyplněný sloupec štítky záznamu nahradí.

## 1.77.0

- **Přihlášení v duchu loga** (ADR-170): logo nad kartou na střed, karta s tmavým zaobleným rámečkem jako značka „cx“, inkoustové tlačítko a zaměření polí bez ohledu na barevný motiv, jemný vodoznak značky; totéž u ověření MFA a změny hesla, světlý i tmavý režim a mobil.

## 1.76.0

- **Útvar jako centrum** (ADR-169): u útvaru v Organizaci počty aktiv, procesů, otevřených rizik, opatření a úkolů (s počtem po termínu) včetně podřízených útvarů – odkazy do seznamů filtrovaných podle útvaru; filtr *Útvar* v seznamech procesů, rizik a opatření.
- **Volné texty na výběry**: tým hodnoticího cyklu z funkčních míst (a nově vidět v detailu), dodavatel AI systému z evidence dodavatelů (doplní i vazbu), systémy kroku procesu nabízejí aktiva, umístění aktiva nabízí dosavadní lokality a místa z map.
- **Rychlé založení z výběru**: chybějící útvar, dodavatele nebo aktivum založíte přímo z rozbalovacího seznamu (napsat název → *Založit*).
- **Kontrola dat po aktualizaci**: v Kvalitě dat aktiva s útvarem jen jako text (hromadné přiřazení útvaru) a se štítky mimo katalog (sjednocení jedním tlačítkem); souhrn i v kontrole po aktualizaci serveru.

## 1.75.0

- **Vazby u všech hlavních evidencí** (ADR-168): detail procesu ukazuje podprocesy a smlouvy dodavatelů, které funkci pokrývají; riziko zranitelnosti produktů (CRA), útočné cesty a scénář, ze kterého vzniklo; opatření úkoly ze změn předpisů a automatické testy; dodavatel umístění dat a projekty i podle nákladů.
- **Hlídání vazeb testem**: každá tabulka s vazbou na aktivum, proces, riziko, opatření nebo dodavatele má určené místo zobrazení – nová vazba bez zobrazení neprojde testy.
- **Hromadné úpravy v seznamech** aktiv, rizik a opatření: zaškrtnout záznamy a najednou nastavit útvar, vlastníka, garanta, kritičnost, životní cyklus, prostředí, stav opatření nebo přidat / odebrat štítky; záznamy z jiné společnosti nebo bez oprávnění se přeskočí s důvodem, každá změna jde do auditu.

## 1.74.0

- **Kontrola vazeb** (ADR-167): **odpovědný útvar aktiva** se vybírá z organizační struktury (dřívější text se přiřadí, pokud název útvaru jednoznačně sedí), seznam aktiv se filtruje podle útvaru včetně podřízených a v Organizaci je u útvaru odkaz na jeho aktiva.
- **Štítky aktiv ze společného katalogu**: výběr ve formuláři (existující nebo nový), úprava přímo v detailu, štítky v seznamu aktiv s filtrem; nové štítky z formuláře i importu se objeví na stránce Štítky, různé pravopisy se sjednotí.
- **Výběry s vyhledáváním** ve všech formulářích s vazbami: útvary (strom s cestou), funkční místa (podle útvarů, s držiteli), osoby, opatření, rizika, procesy, dodavatelé a aktiva (rozbalení bez psaní, skupiny podle typu, hostname / IP); ovládání klávesnicí.
- **Detail aktiva** ukazuje i certifikáty (TLS), oprávnění ze žádostí o přístup a otevřené návrhy rizik ze scénářů.

## 1.73.0

- **Průvodce prvním nastavením** (ADR-166): na nové instalaci ho Přehled nabídne správci – pět kroků s ukazatelem postupu: organizace (název, IČO a sídlo z ARES), klíčoví uživatelé s rolí (SSO / AD bez hesla, jinak dočasné heslo), organizační struktura s vedoucími funkcemi, síťové rozsahy a první import aktiv ze šablony. Kroky lze přeskočit, stav se počítá z dat; kontrolní seznam a předávací protokol zůstávají.

## 1.72.0

- **Výkon při velkém objemu** (ADR-165): vypnutý JIT v PostgreSQL (přehledy s mnoha poddotazy byly kvůli překladu pomalé) – při 20 000 aktivech a 160 000 zranitelnostech průvodci 3× rychlejší, průvodce rizik 7×, eskalace 10×; seznam nálezů se načítá po 300 podle priority (*Zobrazit další*); zátěžový test s větším objemem.
- **Ověřený test obnovy**: služba záloh jednou týdně (`BACKUP_RESTORE_TEST`) obnoví čerstvou zálohu do dočasné databáze a ověří obsah (klíčové evidence nejsou prázdné, migrace sedí); doba a počty jdou do záznamu – doklad v Administrace → Provoz.
- **Bezpečnostní průchod**: omezení velikosti požadavku na API, esbuild na opravenou verzi (audit závislostí bez nálezů), test oprávnění rout přidaných ve verzích 1.65–1.71.

## 1.71.0

- **Úkoly z plánu oprav** (ADR-164): u kroku plánu tlačítko *Založit úkol* (nebo *Úkoly ze všech kroků*) – jeden úkol za krok se seznamem nálezů, řešitel = garant aktiva, termín podle náročnosti, priorita podle nejzávažnějšího nálezu. Karta ukazuje **plnění** (splněné kroky, vyřešené nálezy).
- **Lhůty a eskalace nálezů**: nález testu nebo serveru bez úkolu má lhůtu podle závažnosti od zjištění; nález po termínu déle než týden **eskaluje na vedoucího garanta** (každý další týden o úroveň výš) – karta *Eskalováno na vás* na stránce Nálezy a oddíl v pondělním souhrnu. Sloupec **Eskalováno** v nápravě nálezů, ve Zprávě pro vedení a nový trend.
- **Kvalita dat průběžně**: skóre a počet slabin v měsíčních **trendech** a vývoj na stránce Kvalita dat; v pondělním souhrnu každý dostane **své chybějící údaje** (aktiva bez hodnocení CIA, aktiva s nálezy bez technického garanta, jeho úkoly bez řešitele).

## 1.70.0

- **Kvalita dat** (nová stránka v menu Řízení, ADR-163): souhrnné kontroly slabin v evidenci – aktiva bez vlastníka, aktiva s nálezy bez technického garanta, primární aktiva bez CIA, rizika bez vlastníka / hodnocení, opatření bez odpovědné funkce / testu, procesy bez vlastníka, nálezy a servery bez aktiva, úkoly bez řešitele, významní dodavatelé bez smlouvy; **hromadné nastavení** osoby nebo funkčního místa vybraným položkám (s auditem).
- **Priorita oprav nálezů**: seznam Nálezy seřazený podle priority (závažnost, internet, kritičnost aktiva, po termínu); karta **Plán oprav** – lokální AI seskupí nálezy podle společné opravy a navrhne pořadí kroků (bez názvů serverů, aktiv a IP adres; jen doporučení).
- **Kontrola před vydáním**: aktualizace závislostí s bezpečnostními opravami (Hono 4.13.17, fast-xml-parser 5.12); z kódu, testů a dokumentace odstraněny interní adresy a názvy serverů (příklady z 192.0.2.0/24); výkonnostní test rozšířen o nálezy, nápravu, zprávu pro vedení a kvalitu dat; AGENTS.md doplněn o pravidla nálezů a kvality dat.

## 1.69.0

- **Náprava nálezů** (ADR-162): po zdrojích (testy, servery, zranitelnosti, audity) a závažnosti otevřené nálezy, po termínu, opravené za období, **průměrná doba opravy** a **podíl oprav v termínu** – karta na stránce Nálezy, oddíl a ukazatel ve **Zprávě pro vedení** (tisk i Word) a nové **trendy** (kritické a vysoké nálezy, opravy v termínu, doba opravy).
- **Moje nálezy a můj tým**: filtr odpovědnosti na stránce Nálezy – nálezy na aktivech, kde je uživatel garant / zástupce / vlastník, s jeho úkolem nebo funkcí; tým = podřízené útvary, které vede.
- **Týdenní souhrn garantům aktiv**: v pondělí e-mail *Nálezy na vašich aktivech* (počty podle aktiv, úkoly po termínu, odkaz na moje nálezy).
- **Přesun rozsahu bezpečnostních testů** do jiné společnosti skupiny včetně plánů pravidelných testů (schválení se ruší – pověření platí pro zdrojovou společnost).
- **Logo ve výstupech**: tiskové výstupy a Word bez vlastního vzhledu společnosti mají v záhlaví malé logo CONTIX; ikony pro mobil a připnutí na plochu (manifest).
- Oprava: seznam neevidovaných zařízení se po rychlém skenu segmentu nenačetl znovu.

## 1.68.0

- **Logo CONTIX v brandu DynamicData** (ADR-161): zaoblený rámeček a geometrické písmo z loga DynamicData, značka „cx“ a slovní značka *contix* dvoubarevně (con / tix jako dynamic / data). V menu, mobilní liště, na přihlášení a jako ikona prohlížeče; světlý i tmavý panel a tmavý režim. Zdrojové SVG v `docs/brand/`.
- **Nové uspořádání menu** podle práce s GRC: nahoře Přehled, Moje práce, Akce a úkoly a Zeptat se AI; skupiny *Řízení* (ISMS, cesta k souladu, zpráva pro vedení, skupina, projekty), *Evidence* (organizace, procesy, aktiva, mapy, dodavatelé, štítky), *Rizika a nálezy* (rizika, nálezy, zranitelnosti, bezpečnostní testy, výjimky), *Shoda a audit*, *Bezpečnostní provoz* (incidenty, SOC, identity, přístupy, discovery, kontinuita), *Regulace* (informační servis NÚKIB, legislativa, GDPR, AI Act, CRA), *Dokumentace* a *Nástroje a správa*.

## 1.67.1

- **Vzhled výstupů**: tlačítko Uložit počká na načtení vybraného loga – na pomalejším počítači se jinak uložilo bez loga (oprava i stabilita e2e testu v CI).

## 1.67.0

- **Nálezy jako důkaz účinnosti opatření** (ADR-160): otevřený kritický nález testu nebo zásadní zjištění auditu navázané na opatření = opatření se nezapočítá do návrhu zbytkového rizika, plán zvládání navrhne obnovit účinnost a pokrytí předpisu ukáže mezeru *Závažný nález k opatření*; vysoký nález nebo menší zjištění = nejvýš částečně účinné. Počet nálezů v seznamu opatření a u účinnosti v detailu.
- **CVE z bezpečnostních testů ve Zranitelnostech**: nález testu s CVE na aktivu se zrcadlí jako zranitelnost aktiva (zdroj *sectest*) se stavem nálezu; stejná CVE z jiného zdroje = automatická duplicita (a zpět na otevřenou, když se původní záznam vyřeší). Lhůty oprav, P1/KEV a semafor tak platí i pro CVE z testů.
- **Test TLS → inventář certifikátů**: testované TLS cíle se zapíší do kontroly certifikátů (s aktivem), takže se platnost hlídá průběžně.
- **Detail serveru ze sběrače**: stav nálezů (úkol, přijaté riziko, ověřená oprava); filtr nálezů podle serveru.

## 1.66.0

- **Nálezy v celém ekosystému** (ADR-159): rychlé hledání (Ctrl+K) najde nález testu podle názvu / IP a server ze sběrače podle hostname; nové nástroje pro dotazy v přirozeném jazyce a MCP *Nálezy bezpečnostních testů* a *Nálezy konfigurace serverů*; nálezy testů ve vektorovém indexu (hledání podle významu).
- **Trendy**: kritické a vysoké nálezy testů, vysoké nálezy serverů, úkoly z nálezů po termínu; výjimky v trendu zahrnují i přijaté nálezy testů, serverů a potlačení SOC.
- **Postup krok za krokem**: nový průvodce *Bezpečnostní testy* (schválený rozsah, testy za 90 dní, pravidelné testy, garanti aktiv s nálezy, úkoly k závažným nálezům, lhůty) a krok *Nálezy konfigurace serverů* u aktiv.
- **Balíček pro auditora** obsahuje zprávu z bezpečnostních testů (HTML a Word) za období balíčku.

## 1.65.0

- **Jednotný přehled nálezů** (stránka *Nálezy*, ADR-158): bezpečnostní testy, konfigurace serverů ze sběrače, zranitelnosti a zjištění auditů na jedné stupnici závažnosti a stavů, s odpovědnou osobou, úkolem, termínem a přijatým rizikem; filtry podle zdroje, stavu a závažnosti, souhrn otevřených nálezů. Na detailu aktiva záložka **Nálezy a úkoly**.
- **Nálezy serveru s životním cyklem** (migrace 0120): nález ze sběrače se ukládá, chybí-li v dalším hlášení, je opravený a jeho úkol se uzavře; znovu nalezený se otevře. Vysoké nálezy dostanou úkol technickému garantovi automaticky, ostatní ručně (i hromadně). Přijetí rizika se zdůvodněním a platností → Výjimky; falešný nález.
- **Semafor aktiva** zahrnuje otevřené nálezy testů (kritický = červená, vysoký = oranžová) a vysoké nálezy serveru; nové nálezy serveru na aktivech rizika jsou podnětem k přehodnocení rizika.
- **Předání odpovědností uživatele**: v kartě uživatele (Administrace → Uživatelé) přehled aktiv (business vlastník, garant, zástupce), úkolů a funkčních míst; při deaktivaci upozornění a předání jiné osobě – úkoly z nálezů se přepočítají.
- **Přesun aktiva do jiné společnosti** přesune i nálezy testů, inventáře a nálezy serveru a jejich úkoly.
- **Ohlášení NÚKIB**: režim vždy z regulatorního profilu společnosti s upozorněním na nesoulad s posledním posouzením; odpovědné funkční místo je v evidenci funkčních míst (lze předat).

## 1.64.0

- **Přijaté nálezy bezpečnostních testů ve Výjimkách a přijatých rizicích**: přijetí rizika u nálezu vyžaduje zdůvodnění a volitelně platnost; ukládá se kdo a kdy přijal (migrace 0119). Nález je ve Výjimkách (filtr, stav platnosti, kompenzační opatření, upozornění před vypršením) a po termínu ho další test znovu otevře. Úkol na odstranění se při přijetí zruší.

## 1.63.0

- **Zpráva z bezpečnostních testů** (PDF / Word, s logem společnosti): shrnutí, rozsah a podklad testů, přehled a popis nálezů s doporučením, stav nápravy (úkoly, odpovědné osoby) a ověřené opravy – za sadu nebo za období.
- **Ověření opravy opakovaným testem**: splněný úkol k nálezu zařadí opakovaný test sondou na cíl a port nálezu; nález zmizí → úkol splněn a nález opraven, nález trvá → úkol zpět odpovědné osobě s poznámkou.
- **Pravidelné testy**: plán sady (denně, týdně, 2 týdny, měsíčně, čtvrtletně), spuštění plánovačem i ručně, u sady nové a opravené nálezy proti minulému stavu, úkoly k novým nálezům automaticky.
- **Ohlášení regulované služby NÚKIB** (§ 6 zákona): údaje k ohlášení, podklad PDF / Word, záznam podaného ohlášení, změny k ohlášení (údaje, služby, režim) se lhůtou 30 dní a povinnost v Moje práce (ohlášení do 60 dní od posouzení).
- **Nálezy testů v rizicích a shodě**: vazba nálezu na opatření (ručně nebo z AI rozboru), nálezy na detailu opatření; nové závažné nálezy na aktivech nebo opatřeních rizika jsou podnětem k přehodnocení rizika (zranitelnost).

## 1.62.0

- **Úkoly z nálezů Kali na odpovědné osoby**: úkol dostane přímo technický garant aktiva (jinak business vlastník) jako osoba – i bez funkčního místa (nový sloupec `tasks.assignee_user_id`); zástupce garanta úkol vidí a může ho plnit; funkční místo osoby (nebo vlastníka) zůstává kvůli eskalaci. Nález ukazuje garanta, zástupce a business vlastníka z karty aktiva; po změně odpovědných osob nebo přiřazení nálezu k aktivu se otevřené úkoly přesunou; opakované „Založit úkoly“ doplní osobu i ke starším úkolům. Automatické úkoly v sadě testů jsou zapnuté ve výchozím stavu.
- **Formuláře**: jednotný vzhled výběrů (stejná výška jako pole i v Safari, vlastní šipka, zkrácení dlouhých voleb), popisky polí na jednom řádku (pole v řádku lícují), oddíly ve formuláři aktiva (Odpovědnost, Klasifikace, Provoz a označení), kritičnost a CIA v jednom řádku.

## 1.61.0

- **Určení regulace podle vyhlášky 408/2025** (ADR-156): údaje z Registru ekonomických subjektů ČSÚ přes ARES (činnosti CZ-NACE, institucionální sektor, kategorie zaměstnanců), návrh služeb z přílohy vyhlášky, velikost podniku podle doporučení 2003/361/ES (zaměstnanci, obrat, bilanční suma, kurz ČNB), potvrzení podmínek významnosti u všech 102 služeb a výpočet režimu (vyšší / nižší / neregulovaná, přednost vyšších povinností). Historie posouzení se snímkem RES; u vlastní společnosti volitelný zápis režimu a seznamu služeb do regulatorního profilu, u dodavatele zjištění, zda je sám regulovaný.

## 1.60.0

- **Rozšířené testy pro Kali Linux** (ADR-153, ADR-155): UDP služby (SNMP, TFTP, IPMI, SSDP, Memcached), citlivé soubory na webu (/.git, /.env, zálohy, phpinfo, server-status, Spring Actuator, administrace – jen GET), RDP a NLA, anonymní FTP, poštovní server (open relay, STARTTLS), databáze bez hesla (MySQL / MariaDB, MS SQL, MongoDB, Redis, Elasticsearch), SNMP s komunitou public, NFS exporty, VNC bez hesla, přenos DNS zóny (AXFR). Nové předvolby *Služby a databáze* a *Kompletní server*; navazující testy podle nalezených služeb. Sonda 1.1 (nový instalátor) – UDP sken jen se schopností CAP_NET_RAW, bez roota.
- **Úrovně vlastnictví aktiv**: business vlastník, **technický garant** a jeho **zástupce**; garant a zástupce upravují aktivum jako vlastník, opravy zranitelností jdou garantovi (jinak vlastníkovi). Sloupec v importu, filtr aktiv podle odpovědné osoby.
- **Úkoly na odstranění nálezů z Kali**: jednotlivě, hromadně nebo automaticky po sadě testů – na funkci technického garanta (zástupce, business vlastníka), termín podle závažnosti (7 / 14 / 30 / 90 dní). Opakovaný test, který nález nenajde, úkol sám uzavře; přijetí / falešně pozitivní úkol zruší. Odkaz z úkolu na nález.
- **Zjištění z auditu k aktivu** – bez odpovědné funkce připadne business vlastníkovi aktiva (jinak vlastníkovi opatření).
- **Eskalace v hierarchii**: povinnost 7 dní po termínu vidí vedoucí útvaru, každý další týden vedoucí o úroveň výš (fronta Moje práce i e-mail, štítek s úrovní a počtem dní). Počítá se z organizační struktury.

## 1.59.0

- **Logo a vzhled výstupů** (ADR-154, Administrace → Společnosti → Vzhled výstupů): logo, barva nadpisů a čar, text zápatí a název v záhlaví; náhled stránky; dceřiná společnost dědí od nadřazené. Platí pro všechny tiskové výstupy / PDF i Word (zpráva pro vedení, SoA, zprávy o rizicích, plán zvládání, přezkoumání ISMS, hlášení incidentů, oznámení dodavatelům a další).
- **Word – zpráva pro vedení**: souhrn stavů jako jednoduchá podbarvená tabulka (dřív rozpadlá), podbarvení řádků ukazatelů, vývoj ukazatelů jako kompaktní tabulka s malým grafem, hodnotou na začátku a teď, změnou a rozsahem (místo grafu přes celou šířku na každý ukazatel).
- Převod do Wordu umí podbarvení buněk a řádků; záhlaví tabulek v barvě společnosti.

## 1.58.1

- **Jednotný a lehčí vzhled stavu**: místo těžkých semaforů jemná barevná tečka a podbarvený štítek – stejně na Přehledu i ve Zprávě pro vedení (komponenta `StatusDot` / `StatusPill`).
- Zpráva pro vedení: ukazatele rozdělené na *Vyžaduje pozornost* (plně) a *V pořádku* (kompaktně, ztlumeně ve dvou sloupcích); souhrn tří stavů jako jemně podbarvené dlaždice; tisk a Word stejně (řádky v pořádku bez podbarvení a šedě).
- Nuly ztlumeně i na kartách Přehledu.
- Ukazatel *Aktiva v červeném stavu*: v podrobnostech i počet červených, celkem a hranice (pozor od 1, rozhodnutí od 5).

## 1.58.0

- **Zpráva pro vedení – semafory**: v záhlaví semafor celkového stavu, skóre a tři „světla“ s počty (vyžaduje rozhodnutí / pozor / v pořádku); karty k rozhodnutí s barevným okrajem a štítkem; **všechny ukazatele jako jedna přehledná tabulka se semaforem**, seřazená od nejhoršího (místo opakovaných karet); shoda s rámci s pruhem splněno / částečně / nesplněno / neposouzeno.
- Tisk / PDF a Word: souhrn tří světel, ukazatele od nejhoršího s podbarvením řádku a semaforem.
- Nový ukazatel **Kritické a vysoké nálezy bezpečnostních testů** (kritický nález = vyžaduje rozhodnutí, vysoký / střední = pozor; testy a opravy v období).

## 1.57.0

- **Přehled**: oblasti rozdělené na *Technická bezpečnost* a *Řízení a shoda* s počtem oblastí, které vyžadují pozornost; nevyplněné oblasti v jedné kompaktní kartě s odkazy.
- Nové karty **Bezpečnostní testy** (otevřené nálezy podle závažnosti, testy za 30 dní, opravené nálezy, sondy online) a **Servery ze sběrače** (servery s nálezy, čekající bezpečnostní aktualizace, servery, které se nehlásí).
- Vzhled karet: barevný proužek a štítek stavu, ikona v barvě stavu, zvýrazněné problémové hodnoty; míra shody jako prstenec s rozpadem splněno / částečně / nesplněno / neposouzeno. Stav „Po termínu“ přejmenován na „Vyžaduje řešení“.
- **Bezpečnostní testy**: dlaždice nahoře (nálezy podle závažnosti, testy za 30 dní, sondy); API `GET /api/security-tests/summary`.

## 1.56.1

- **Víc testů najednou** (sady): výběr testů nebo předvolba (Linux server, Webová aplikace, Windows a řadič domény, Průzkum sítě), cíle i z aktiv (IP adresy aktiva); webové testy si z IP / názvu udělají https://…; stránka sady s průběhem, nálezy a shrnutím.
- **Navazující testy**: po průzkumu portů sonda sama spustí SSH audit, TLS, hlavičky webu, SMB, anonymní sdílení a LDAP podle nalezených služeb – jen v rozsahu a bez duplicit.
- **Automatická AI** (volitelná u sady): po každém testu rozbor závažných nálezů (až 10), shrnutí testu; po dokončení sady shrnutí celé sady s doporučenými testy a tlačítkem **Spustit navržené testy** (i u rozboru nálezu).
- **Přiřazení nálezu k aktivu** ručně (i všech nálezů stejného cíle); adresa se aktivu doplní, takže další testy se spárují samy; ruční přiřazení nepřepíše další běh.

## 1.56.0

- **Bezpečnostní testy** (ADR-153, nový modul, menu Nástroje → Bezpečnostní testy): katalog testů – otevřené porty a verze služeb (nmap), TLS (testssl.sh), SSH (ssh-audit), bezpečnostní hlavičky webu, webový server (nikto), SMB podepisování a SMBv1, anonymní sdílené složky a LDAP podepisování (netexec).
- **Rozsah testů se schválením**: cíle (IP, CIDR, servery, *.doména, URL), výjimky, platnost a podklad; testovat lze jen ve schváleném a platném rozsahu, každá změna ruší schválení. Nová oprávnění *Číst / Spouštět bezpečnostní testy* a *Schvalovat rozsah*.
- **Sonda na Kali Linuxu** (Administrace → Konektory → Sondy bezpečnostních testů): instalátor jedním souborem, služba systemd pod uživatelem bez práv roota; sonda dostává jen ID testu, cíle a porty – příkaz si sestaví z vlastního katalogu.
- **Ruční import** výstupů nástrojů (nmap XML, testssl / ssh-audit / nikto JSON, netexec), nálezy s historií (opakovaný test opravené nálezy uzavře), přijetí rizika, falešně pozitivní, nálezy u aktiva.
- **AI (lokální model)**: vysvětlení nálezu s postupem nápravy a ověřením, navazující testy, vazba na opatření organizace, shrnutí běhu pro zprávu – bez názvů a IP serverů.

## 1.55.0

- **Detail serveru ze sběrače** (ADR-152, Discovery → Servery ze sběrače → název serveru): přehled v dlaždicích a záložky Nálezy (rozklik s vysvětlením a postupem nápravy), Účty a klíče (rozklik účtu s jeho klíči a posledním přihlášením), Kontejnery a image (použité / nepoužité), Porty a služby (porty na všech rozhraních, filtr služeb), Systém a SSH, Historie změn.
- **Sběrač 1.1**: efektivní nastavení SSH serveru (`sshd -T`), čekající a bezpečnostní aktualizace (apt / dnf), automatické aktualizace, potřeba restartu, doba běhu, poslední přihlášení; nové nálezy – root přes SSH heslem, přihlášení heslem, prázdná hesla, bezpečnostní aktualizace, restart, služba s chybou.
- **Historie změn**: při každém hlášení CONTIX uloží, co se od minula změnilo (nové účty, sudo, klíče, porty, kontejnery, firewall, nastavení SSH, nové a vyřešené nálezy).

## 1.54.0

- **Instalátor sběrače** (ADR-151, Administrace → Konektory → Sběrač ze serverů → Instalátor): jeden soubor `install-contix-collect.sh` pro všechny servery připojení – nainstaluje skript, adresu, token, certifikát CA, podle potřeby záznam do `/etc/hosts` a plán spouštění, hned pošle první inventář a smaže se. `--uninstall` sběrač odebere.
- Kořenový certifikát interní CA na `/.well-known/contix-ca.pem` (režim TLS `internal`) – instalátor ho načte sám.
- Token sběrače se nově ukládá šifrovaně (kvůli instalátoru); u připojení z doby před 1.54 vygenerujte nový token.

## 1.53.0

- **NetBox** (ADR-150, Administrace → Konektory): zařízení a virtuální stroje jako aktiva (výrobce, model, sériové číslo, lokalita, IP, platforma, štítky), tenant → společnost, synchronizace podle intervalu nebo z Discovery.
- **JIRA**: u úkolu tlačítko Založit v JIRA (Cloud i Data Center); stav issue se čte zpět a „hotovo“ úkol v CONTIXu uzavře.

## 1.52.0

- **Společné štítky** (ADR-149): jeden katalog pro aktiva, rizika, dodavatele, procesy, opatření a umístění dat; štítky nad detailem záznamu a stránka Štítky se všemi označenými záznamy.
- **Umístění dat** (Dodavatelé → Umístění dat): hosting, cloud a SaaS se zemí, druhy dat, zárukou předání a smlouvou o zpracování; pravidla podle země – EU/EHP, odpovídající ochrana, USA (DPF / SCC), třetí země bez záruk, čl. 28 GDPR, země se zvýšeným rizikem, DORA.

## 1.51.0

- **Sběrač ze serverů** (ADR-148, Administrace → Konektory): skript `contix-collect.py` (Python 3, jen čte) posílá z linuxových serverů účty, otisky SSH klíčů, Docker kontejnery a image, služby, porty a stav firewallu.
- **Shoda serveru u aktiva**: další účet s UID 0, slabé a neoznačené klíče, klíče roota, privilegované kontejnery, chybějící firewall, výchozí ACCEPT a pravidla, která se po restartu ztratí.
- Přehled serverů v Discovery; návod v docs/04_operations/collector.md.

## 1.50.0

- **Smluvní požadavky zákazníka** (ADR-147): nový typ rámce v knihovně rámců se zákazníkem, službou, číslem smlouvy a platností; požadavky se mapují na opatření a ukazují pokrytí jako předpis.
- **Doklady firmy jako důkazy**: nové typy Certifikát, Zpráva z penetračního testu a Bug bounty – s platností a upozorněním před koncem.

## 1.49.0

- **Víc Wazuhů** (ADR-146, Administrace → Konektory → Přidat Wazuh): každý Wazuh manager je samostatné připojení s názvem, rozsahem (jedna společnost, nebo celá skupina s přiřazením skupin agentů ke společnostem) a vlastním nastavením alertů a Active Response.
- Stejné ID agenta ve dvou Wazuzích už nekoliduje – aktivum si pamatuje připojení; párování s existujícími aktivy jen uvnitř přiřazené společnosti.
- Zranitelnosti, shoda konfigurace (SCA), alerty, hledání hrozeb, IOC a threat intel ze všech připojení; blokace IP do Wazuhu, ze kterého alert přišel.
- Discovery: synchronizace jednoho připojení nebo všech; Provoz ukazuje výsledek alertů za každé připojení.
- Stávající nastavení Wazuhu se při aktualizaci samo převede na první připojení.

## 1.48.0

- **Test obnovy v Provozu** (ADR-145): `restore.sh --test` zapíše výsledek, Administrace → Provoz upozorní, když test chybí, selhal nebo je starší než 92 dní.
- **CONTIX jako produkt (CRA)**: SBOM CONTIXu ve formátu CycloneDX 1.6 ke stažení v Provozu (i jako artefakt CI), `/.well-known/security.txt` s kontaktem pro hlášení zranitelností (`SECURITY_CONTACT`).
- **Kontrola závislostí v CI**: pipeline se zastaví při vysoké nebo kritické zranitelnosti (`bun audit`).
- **Přehled skupiny do Excelu**: ukazatele společností a Cesta k souladu po oblastech.
- **Import útvarů a funkčních míst** z Excelu / CSV: chybějící útvary se založí, držitelé podle e-mailu.
- Kontrolní seznam pilotního nasazení (docs/04_operations/pilot.md).

## 1.47.0

- **Průvodci SOC 2 a Trust Center** (ADR-144): panel „Jak postupovat“ na stránkách Zprávy SOC 2 (zakázka, popis systému, opatření ke kritériím, testy, výjimky, zpráva) a Dotazníky zákazníků / Trust Center (knihovna odpovědí, termíny, rozpracované dotazníky, zveřejnění, žádosti o přístup).
- **Koncept politiky s osnovou**: startovací balíček vytvoří verzi 0.1 s kapitolami podle hlavního předpisu společnosti (účel a rozsah, závazek vedení, cíle, role, rizika, zásady, výjimky, přezkum).
- **Export a import nastavení průvodců** (nabídka Další na Cestě k souladu): garanti podle názvu funkčního místa a profil hrozeb, pro přenos mezi instalacemi nebo pilotní zákazníky.
- Úvodní prohlídka manažera má krok Cesta k souladu; nápověda doplněna.
- Aktualizace závislostí (bezpečnostní opravy seroval, zod, nodemailer).

## 1.46.1

- Startovací balíček je dostupný vždy v nabídce **Další** na stránce Cesta k souladu (dosud jen ve fázi Základy).

## 1.46.0

- **Balíček pro auditora z Přípravy na audit** (ADR-143): ZIP se zprávou o připravenosti (HTML + Word), prohlášením o aplikovatelnosti, testy, důkazy, platnými dokumenty po oddílech předpisu a kontrolními součty.
- **Přesnější připravenost**: požadavky bez opatření a bez ručního posouzení jsou „neposouzené“, ne „nesplněné“.
- **Startovací balíček** na Cestě k souladu (fáze Základy): složky dokumentace, katalog opatření podle vyhlášky, koncept bezpečnostní politiky a vzorové cíle ISMS – jen co chybí.
- **Souhrnný e-mail**: další krok průvodce jen při změně kroku nebo počtu, jinak nejvýš jednou týdně.
- **Odkazy na předpisy u GDPR, AI Act a CRA** (např. GDPR čl. 30, AI Act čl. 4, CRA čl. 14).
- Výkon průvodců ověřen zátěžovým testem (5 000 aktiv, 40 000 zranitelností, 800 rizik): Cesta k souladu ~0,3 s, panel modulu ~0,1 s.

## 1.45.0

- **Příprava na audit** (ADR-142, Cesta k souladu → Příprava na audit): po oddílech vyhlášky 409 / 410, NIS2, ISO 27001 nebo DORA připravenost (shoda požadavků), opatření, dokumenty, mezery a kroky průvodců k dokončení; výstup do Wordu a k tisku.
- **Odkazy na předpis u kroků** průvodců (např. § 8, čl. 21 NIS2, A.5.9) podle hlavního rámce společnosti.
- **Doporučené pořadí zavádění** na Cestě k souladu: základy → analýza → opatření → provoz → ověření, s odkazem na Průvodce nastavením.
- **Kontrola kvality záznamů**: rizika bez úplného scénáře, neúplné plány kontinuity, dodavatelé s nedostatky § 9, dokumenty s nedostatky.
- **Průvodci Organizace a procesy a Výjimky**; přehled skupiny se počítá nejvýš jednou za 2 minuty.
- **Barva horní lišty**: volba v Můj profil → Vzhled; správce ji může nastavit celé společnosti (Administrace → Společnosti), např. pro rozlišení prostředí.

## 1.44.0

- **Garant postupu a Moje práce** (ADR-141): u každého průvodce lze určit funkční místo; jeho držitelé dostávají další krok (např. „Řízení rizik: Ochota riskovat“) do Moje práce a souhrnného e-mailu.
- **Vývoj Cesty k souladu v čase**: nový ukazatel „Cesta k souladu (%)“ v měsíčních snímcích a ve Zprávě pro vedení (graf i Word).
- **Průvodci SOC a Žádosti o přístup**: zdroje alertů, triáž do 24 h, hledání hrozeb, pokrytí detekcí; osoby, katalog oprávnění, vlastníci, business role, vyřizování žádostí, odchody, recertifikace.

## 1.43.0

- **Další průvodci „Jak postupovat“** (ADR-140): Aktiva, Zranitelnosti, Politiky a dokumentace, Povědomí a školení, Identity a přístupy, Významné změny a DORA (jen u finančního subjektu).
- **Přesnější kroky**: zvládání jen u rizik nad akceptovatelnou úrovní, přehodnocení rizik podle intervalu politiky, přezkum dokumentů, dodavatelů, záznamů o zpracování a testy plánů podle jejich vlastních intervalů, zmeškané lhůty hlášení incidentů, osoby po termínu školení, chybějící seznámení s dokumenty, zranitelnosti po lhůtě oprav.
- **Cesta k souladu za skupinu**: tabulka postupu každé společnosti po oblastech s přepnutím na společnost.

## 1.42.0

- **Postup krok za krokem v modulech** (ADR-139): panel „Jak postupovat“ na stránce Řízení ISMS, Rizik, Opatření, Auditů, Kontinuity (BIA), Incidentů, Dodavatelů, GDPR, AI Act, CRA a Legislativy – kroky v doporučeném pořadí, stav z dat (např. „2 rizika bez vlastníka“, „1 významný dodavatel bez smlouvy“) a tlačítko „Další krok“.
- **Cesta k souladu** (nová položka menu): stav všech oblastí na jednom místě – procento hotových kroků, další krok a co zbývá vyřídit.

## 1.41.0

- **Modelování hrozeb – postup krok za krokem** (ADR-138): panel „Jak postupovat“ s pěti kroky (odvětví → připravenost dat → útočné cesty → kalibrace → threat modely), stavem, počty k vyřízení a tlačítkem „Další krok“.
- **Připravenost dat**: co chybí pro přesné výsledky (korunní klenoty, aktiva z internetu, vazby, segmenty, zranitelnosti, identity, EDR, BIA, testovaná opatření) s odkazem, kde to doplnit.
- **Nápověda „Jak na to“** v každé záložce (lze skrýt) a vysvětlení pojmů.
- **Fronta rozhodnutí**: útočné cesty a odchylky kalibrace seřazené podle priority se značkou „Začněte tímto“, filtr k rozhodnutí / rozhodnuté a počty v záložkách.

## 1.40.0

- **Modelování hrozeb podle reality prostředí** (ADR-137, Rizika → Modelování hrozeb).
- **Útočné cesty**: z vazeb aktiv, segmentů, zranitelností KEV, EDR a identit nejschůdnější cesta z internetu nebo z phishingu ke korunním klenotům, kroky ATT&CK se zdůvodněním, úzká hrdla s doporučením, riziko z cesty jedním klikem.
- **Kalibrace z dat**: návrh dopadu a pravděpodobnosti rizik z BIA (MTPD), osobních údajů, incidentů, alertů, expozice a doložené účinnosti opatření; odchylky zvýrazněné, použití se zdůvodněním v historii.
- **Hrozby pro odvětví**: aktéři (ransomware, státní skupiny, hacktivisté) podle odvětví, zmínek NÚKIB / CERT, MISP a technik v SOC; posun úrovně hrozby scénářů z dat.
- **Threat model STRIDE**: průvodce pro aplikaci, aktivum, proces nebo projekt (předvyplnění z grafu aktiv) – prvky a toky se zónami důvěry, hrozby STRIDE, bezpečnostní požadavky, rizika a zpráva ve Wordu.

## 1.39.0

- **Volitelný formát grafů** (ADR-136): u karet Vývoj ukazatelů typ čára / plocha / sloupce / tabulka, období 6 / 12 / 24 měsíců, měřítko hodnoty nebo změna od začátku, výběr a pořadí ukazatelů – pamatuje si prohlížeč.
- **Export grafu** jako PNG, SVG (do prezentací) nebo CSV (Excel).
- **Grafy ve zprávě pro vedení** podle nastavení karty: v tisku vektorový graf, ve Wordu obrázek grafu u každého ukazatele s rozpětím min–max.

## 1.38.0

- **Klíčové údaje pod nadpisem** detailu rizika, aktiva, incidentu a projektu (vlastník, stav, termíny, kritičnost, rozpočet) – ADR-135.
- **Řídicí panel ve zprávě pro vedení**: celkový stav 0–100, souhrnná věta, karty „K rozhodnutí“ a schválení čekající na vás s akcemi v řádku.
- Oprava: pevné záhlaví detailu rizika a opatření se schovávalo pod horní lištu.

## 1.37.0

- **Moje práce jako fronta** (ADR-134): položky podle naléhavosti (po termínu → dnes → brzy), filtry s počty, schválení / zamítnutí žádosti o přístup a změny projektu a „Hotovo“ u úkolů přímo v řádku, ovládání klávesnicí (J / K, Enter, A).
- **Přehled – „Dnes pro vás“**: pět nejnaléhavějších osobních položek s akcemi nahoře na úvodní stránce.

## 1.36.0

- **Nový vzhled – kostra** (ADR-133): horní lišta s výběrem společnosti, hledáním (Ctrl K), počtem úkolů a nabídkou uživatele; o pruh méně nad obsahem.
- **Oblíbené** v menu (hvězdička u položky) a počet žádostí ke schválení u Žádostí o přístup.
- **Záhlaví stránek**: jedna hlavní akce, ostatní v nabídce „Další“; části modulu jako řádek odkazů (Rizika: registr, roční hodnocení, scénáře, ochota riskovat, kvantitativně, plán zvládání, katalog).
- Záložky se nezalamují, kompaktní drobečková navigace, ukazatele bez šumu „první měsíc“.

## 1.35.0

- **Projekty – portfolio** (ADR-132): karty projektů se semaforem stavu, postupem bran, úkoly, riziky, dalším milníkem a čerpáním; ukazatele (kritický stav, po termínu, překročený rozpočet, brány a změny ke schválení) a filtry.
- **Detail projektu v záložkách** s přehledem (stav, ukazatele, tým, co vyžaduje pozornost).
- **Tým a úkoly**: tým s RACI, tabule úkolů (K řešení / Probíhá / Blokováno / Hotovo) s přetahováním; řešitel vidí úkol v Moje práce a mění jeho stav.
- **Milníky** v harmonogramu, **rizika a problémy** projektu s mapou rizik.
- **Hlášení stavu (RAG)** předvyplněné návrhem z dat; **žádosti o změnu** termínu / rozpočtu / rozsahu se schválením sponzorem a automatickou úpravou projektu.
- **Stavová a závěrečná zpráva** do Wordu / k tisku (cs, en) a **poučení** (lessons learned).

## 1.34.0

- **Přehledné IDM** (ADR-131): nová záložka **Přehled** v Žádostech o přístup – co čeká na mě, tok žádostí (schválení → zápis do AD → vyřízeno) a rizika (členství bez schválení, odešlí v AD, SoD, recertifikace po termínu, chybějící přidělení z rolí, konce platnosti), vše proklikatelné.
- **Business role**: balíček oprávnění přiřazený podle útvaru a funkce z personalistiky; chybějící přidělení jedním kliknutím jako žádosti.
- **Matice osoby × oprávnění** s barevnými stavy (přiděleno, chybí v AD, v AD bez schválení, žádost běží, role očekává) a akcemi z buňky.
- **Detail osoby 360°**: role, oprávnění s důvodem a stavem v AD, účet a skupiny v AD, žádosti, podřízení, historie; rychlé odebrání a prodloužení.
- **Průvodce nástup / přesun / odchod**: návrh z rolí, při přesunu odebrání oprávnění ze starých rolí, odchod k datu.
- **Toxické kombinace (SoD) už při žádosti**: varování žadateli i schvalovatelům, žádost s konfliktem vždy schvaluje správce se zdůvodněním.

## 1.33.0

- **Skupiny z AD do katalogu oprávnění** (ADR-130): synchronizace zdroje identit nově načítá skupiny AD (DN, popis, privilegovaná / chráněná, počet členů); v katalogu výběr podle OU, hromadné založení oprávnění a volitelně převzetí stávajících členů.
- **Nové skupiny v AD**: oprávnění „skupina ještě neexistuje“ s názvem a OU ze seznamu; CONTIX ji vytvoří skriptem (`New-ADGroup`) nebo zápisem před přidáním členů.
- Snazší a bezpečnější nastavení zápisu do AD: povolená OU výběrem ze seznamu OU, odmítnutí neúplného DN a vestavěného účtu správce; při psaní DN skupiny se nabízejí skupiny z AD.

## 1.32.0

- **Projekty – harmonogram** (ADR-129): plánovaný začátek a konec fází, Gantt fází se značkou schválení brány a čarou dneška; společný harmonogram všech projektů v přehledu.
- **Rozpočet a náklady**: rozpočet v Kč, náklady s fází a dodavatelem (dobropis zápornou částkou), čerpání s varováním od 90 % a překročením nad 100 %.
- **Vlastní šablony** organizace (fáze a požadované dokumenty, kopie vestavěné šablony, vyřazení místo smazání).
- **Vazby projektu** na aktiva, rizika, dodavatele a procesy; projekt se zobrazí ve zpětných vazbách těchto záznamů.

## 1.31.0

- **Projekty** (nový modul, ADR-128): projekt ze šablony (IT projekt, bezpečnostní projekt, pořízení) s fázemi a branami; v každé fázi požadované dokumenty včetně bezpečnostních požadavků (security by design, § 13 vyhl. 409/2025).
- Dokumenty: nahrání souboru nebo odkaz = předložení; schvaluje jiný uživatel než předkladatel, vrácení i „netýká se“ s důvodem.
- Brány: schvaluje sponzor (stačí čtení projektů), jen bez chybějících povinných dokumentů; další fáze začne automaticky; Moje práce (sponzor – brána ke schválení, manažer – termín fáze); úkoly navázané na projekt.
- Oprávnění `projects:read` / `projects:write` doplněna systémovým rolím.

## 1.30.0

- **CRA – dokumenty výrobce** (ADR-127): EU prohlášení o shodě (příloha V), zjednodušené prohlášení (příloha VI), informace a pokyny pro uživatele – bezpečnostní informace o produktu (příloha II) a přehled technické dokumentace (příloha VII s plněním požadavků přílohy I); česky i anglicky, tisk do PDF nebo Word, chybějící povinné údaje zvýrazněné jako koncept.
- Údaje pro dokumenty u produktu (adresa výrobce, identifikace, podepisující osoba, pokyny pro instalaci, aktualizace a vyřazení, adresa prohlášení, SBOM…).

## 1.29.0

- **Nastavení skupin v AD** (Žádosti o přístup, ADR-126): režimy vypnuto / jen skript PowerShell / přímo v AD odděleným zapisovacím účtem; náhled změn s kontrolou (povolená OU, nikdy privilegované skupiny podle názvu, SID a adminCount, účet osoby), zápis jen po výběru a potvrzení, denní limit, záznam každého zápisu.
- Ověření podle AD: schválené žádosti, které už v AD platí, se po synchronizaci zdroje identit vyřídí samy (i pro režim skript).
- Návod k instalaci 8c: zapisovací účet s delegací jen „Write Members“ na OU.

## 1.28.0

- **Soulad s AD** (Žádosti o přístup, ADR-125): členství ve skupinách AD / Entra ID z posledního načtení zdroje identit porovnané s evidovanými přiděleními – člen bez schválení, odešlá osoba ve skupině, účet bez osoby, přidělení chybějící ve skupině, osoba bez účtu. Převzetí stávajícího členství do evidence a žádost o odebrání; do AD se nezapisuje.
- Menu: na stránce Mapy a půdorysy už není zvýrazněná i položka Aktiva.

## 1.27.0

- **Automatický import osob z personalistiky** (PERM a jiné, ADR-124): export CSV / XLSX v adresáři `import/` na serveru se načte při změně; volitelně se chybějící osoby označí jako odešlé (s pojistkou proti neúplnému exportu). Nová kapitola 8b návodu k instalaci; `docker-compose.yml` připojuje `./import` do API jen pro čtení.
- Import pozná záhlaví pod titulkem sestavy, celé jméno v jednom sloupci (tituly vynechá), středisko a jeho název; sloupce s citlivými údaji (rodné číslo, adresa, mzda, účet…) nikdy nenačte a upozorní na ně.
- **Recertifikace oprávnění**: pravidelný přezkum přidělení vlastníkem oprávnění nebo nadřízeným, „Odebrat“ rovnou založí žádost o odebrání; položky v Moje práce, protokol CSV pro auditora.

## 1.26.0

- **Žádosti o přístup** (nový modul, ADR-123): žádost o přidělení nebo odebrání oprávnění za sebe nebo přímé podřízené, schválení vedoucím a vlastníkem oprávnění, vyřízení správcem přístupů, evidence přidělených oprávnění; čtyři oči (žadatel ani dotčená osoba neschvalují, nikdo nevyřizuje sám sobě).
- Katalog oprávnění: skupiny AD, aplikace, role a fyzické přístupy s vlastníkem, pravidly schválení, nejdelší platností a příznakem privilegovaného přístupu.
- Evidence osob a **import z personalistiky** (CSV / XLSX, např. export z PERM) s náhledem změn, párováním podle osobního čísla nebo e-mailu a nadřízenými.
- Denní kontrola: přidělení po platnosti a oprávnění odešlých osob → žádosti o odebrání.
- Čekající schválení v Moje práce a v souhrnném e-mailu; nová oprávnění `access:request` a `access:manage` doplněna systémovým rolím.

## 1.25.0

- **Mapy a půdorysy** (Aktiva → Mapy a půdorysy, ADR-122): nahrání půdorysu nebo mapy areálu v PDF, DWG, DXF nebo jako obrázek, seskupení podle areálu, budovy a podlaží, zoom, stažení původního souboru.
- Umísťování aktiv kliknutím a tažením; barva bodu podle stavu – červená (incident, závažný alert SOC, zranitelnost KEV, kritický stav), oranžová (alert, kritické / vysoké zranitelnosti, nepřijatelné riziko), zelená (v pořádku), šedá (bez dat); důvody a odkaz na aktivum, filtr barev, obnova každou minutu.
- Karta „Na mapě“ v detailu aktiva; nové typy aktiv **Datová zásuvka** a **Rack / rozvaděč**.
- Převodní služba: nový endpoint `/image` (PDF → PNG, DXF přes LibreOffice Draw, DWG přes LibreDWG, je-li k dispozici); obraz převodní služby nově obsahuje `libreoffice-draw-nogui` – po aktualizaci se znovu sestaví.

## 1.24.6

- README: postup instalace Dockeru (oficiální skript get.docker.com, ruční instalace v návodu), požadavky na server a příprava adresáře `/opt/contix` před `git clone`; instalace zůstává na větvi `main` (aktualizace přes `update.sh`).

## 1.24.5

- `publish.sh`, `bundle.sh`, `lib.sh`: proměnné před znakem „…“ ve složených závorkách – výchozí bash 3.2 na macOS jinak hlásil „unbound variable“.

## 1.24.4

- Veřejný repozitář: `github.com/dynamicdata-cz/contix` – adresa v README, návodu k instalaci, dokumentaci CI, `publish.sh` a `server.env.example`.
- Odkaz na zdrojový kód (AGPL) v `/api/health` a v menu je výchozí `https://github.com/dynamicdata-cz/contix`; `CONTIX_SOURCE_URL` ho přepíše (např. u upravené verze).

## 1.24.3

- Administrace: boční menu se skupinami a ikonami (Uživatelé a přístup, Organizace, Integrace, Provoz), obsah vpravo; na úzké obrazovce rozbalovací výběr stránky.

## 1.24.2

- Administrace: odkazy seskupené podle oblasti (Uživatelé a přístup, Organizace, Integrace, Provoz) a zalomené do řádků – bez vodorovného posuvníku, i na menších obrazovkách.

## 1.24.1

- Pravidla projektu přejmenována z `CLAUDE.md` na `AGENTS.md` (otevřená konvence pro AI asistenty, nezávislá na dodavateli); odkazy v README, CONTRIBUTING, SECURITY a dokumentaci upraveny.

## 1.24.0

Vývoj rizik v čase a přehled skupiny (ADR-121).

- Nové měsíční ukazatele trendů: střední a nízká rizika, pokrytí katalogu hrozeb, neposouzené hrozby, slabé schopnosti, rizika nad ochotou, překročené KRI, slepá místa detekce.
- Karta **Vývoj rizik v čase** na stránce Ochota riskovat a KRI.
- **Přehled skupiny společností** z posledních měsíčních snímků (jen společnosti s oprávněním číst rizika).

## 1.23.0

Ochota riskovat a klíčové ukazatele rizik (ADR-120).

- Nová stránka **Ochota riskovat a KRI** (Rizika → tlačítko): nejvyšší přijatelná úroveň rizika pro důvěrnost, integritu, dostupnost a dodavatele s vyjádřením vedení, schválení (kdo a kdy), označení změny po schválení.
- Přehled rizik nad ochotou riskovat (kategorie z CIA hrozeb a vazby na dodavatele), upozornění u rizik bez zvládání.
- Sedm KRI z dat (MFA, EDR, KEV z internetu, zranitelnosti po termínu, neotestovaná obnova, neposouzené hrozby, podněty po termínu) s nastavitelnými prahy; datum překročení, denní přepočet v plánovači.
- Nový podnět k přehodnocení **Překročený ukazatel KRI** u rizik s přijatým scénářem, jehož schopnost ukazatel sleduje.
- Ochota a KRI ve zprávě o hodnocení rizik (část 8) a ve zprávě o přezkoumání ISMS.

## 1.22.0

Pokrytí technik MITRE ATT&CK detekcí (ADR-119).

- Nová záložka **Detekce ATT&CK** u scénářů z dat: techniky ze šablon se stavem zachyceno (alerty SOC za 90 dní), plánované hledání hrozeb, deklarované pravidlo SIEM / EDR, slepé místo; deklarace se zdrojem, poznámkou, autorem a auditem.
- Slepá místa ovlivní scénáře: když se detekce měří a většina technik scénáře je slepá, úroveň zranitelnosti návrhu +1 se zdůvodněním.
- Zpráva o hodnocení rizik: část 7.7 s pokrytím technik a výčtem slepých míst.

## 1.21.0

Rozšířená knihovna scénářů z dat (ADR-118).

- Šest nových šablon: zneužití oprávnění zevnitř, výpadek služby dostupné z internetu, chybná konfigurace cloudu a Microsoft 365, kompromitace softwarové komponenty / dodavatele softwaru, napadení OT a průmyslových systémů, ztráta nebo krádež zařízení (celkem 14).
- Nové signály z dat: podpůrná aktiva s vysokou dostupností bez redundance, nesplněný monitor Microsoft Secure Score, kritické / vysoké zranitelnosti v aplikacích a komponentách, zranitelná nebo vystavená OT / IoT zařízení.
- Šablony s podmínkou rozsahu (typ aktiva, dostupnost z internetu) – návrh vznikne jen tam, kde dává smysl.

## 1.20.0

Plán zvládání a zbytkové riziko z dat (ADR-117).

- Návrh zbytkového rizika bere v úvahu důkazy: opatření s neúčinným posledním testem nebo nesplněným průběžným monitorem se nezapočte, poslední test „účinné s výjimkami“ sníží účinnost na částečnou; zdůvodnění je v návrhu.
- Nový podnět k přehodnocení rizika **Nesplněný monitor opatření** (silný u opatření vedeného jako účinné; zvyšuje návrh úrovně zranitelnosti).
- **Návrhy akcí plánu z dat** na záložce Zvládání: zavést navázané opatření, obnovit účinnost opatření, posílit / doložit slabé schopnosti z přijatých scénářů – výběr, odpovědné místo a termín, akce vzniknou až po potvrzení, bez duplicit.
- Pokrytí katalogu hrozeb: u neposouzené hrozby tlačítko **Úkol** (úkol navázaný na aktivum).

## 1.19.0

Analýza rizik z dat ve zprávě o hodnocení rizik (ADR-116).

- Zpráva o hodnocení rizik má novou část **7. Analýza rizik z dat**: profil bezpečnostních schopností (stav, zdroj – změřeno / deklarováno, pokrytí, produkt a platnost deklarace), pokrytí katalogu hrozeb po primárních aktivech s výčtem neposouzených hrozeb, hrozby vyloučené jako nerelevantní se zdůvodněním a autorem, rozhodnuté scénáře z dat, přehodnocení rizik v hodnoceném období s podněty a otevřené podněty s termínem.
- Stav se zmrazí ve snímku verze (náhled, tisk, Word); část se přidá jen u společností s primárními aktivy nebo scénáři z dat.
- Ukazatele verzí: pokrytí katalogu hrozeb (%) a neposouzené hrozby s rozdílem proti předchozí verzi.

## 1.18.0

Pokrytí katalogu hrozeb a průběžné přehodnocení scénářů z dat (ADR-115).

- Nová záložka **Pokrytí katalogu hrozeb** u rizikových scénářů: primární aktivum × aktivní hrozba z katalogu se stavem pokryto rizikem (i přes podpůrná aktiva a další hrozby scénáře), návrh z dat, nerelevantní se zdůvodněním, neposouzeno; souhrn podílu posouzených kombinací.
- Zdůvodnění „nerelevantní hrozby“ s autorem a datem, zápis do auditního záznamu; při přesunu aktiva do jiné společnosti jde s aktivem.
- Nový podnět k přehodnocení rizika **Změna dat scénáře**: u přijatých a navázaných návrhů, když se doložené skutečnosti změní po posledním hodnocení rizika (silný, když návrh vychází výš). Potvrzení nebo změna hodnocení podnět uzavře.
- Plánovač jednou denně obnoví návrhy scénářů u společností, které je používají (jen návrhy, nikdy rizika).

## 1.17.0

Rizikové scénáře z dat (ADR-114).

- Profil bezpečnostních schopností měřený z dat CONTIXu: EDR (agent Wazuh), MFA a privilegované přístupy (AD / Entra ID), segmentace, správa zranitelností (KEV z internetu, po termínu, EOL), hardening (SCA), zálohy a obnova (BIA a testy plánů), dodavatelé – stav, pokrytí, odkaz na zdroj a související požadavky ISO / NIS2 / CIS / vyhlášky.
- Deklarace schopností s produktem, poznámkou, důkazem a platností tam, kde data chybí; upozornění na rozpor s daty.
- Knihovna 8 šablon scénářů s hrozbami a zranitelnostmi z katalogu vyhlášky a technikami ATT&CK; návrhy pro primární aktiva jen tam, kde data dokládají slabinu – dopad, hrozba a zranitelnost se zdůvodněním a doklady, stávající opatření.
- Rozhodnutí: přijmout jako riziko, navázat na existující, zamítnout se zdůvodněním (při nové skutečnosti se návrh znovu otevře).
- Ukázková data obsahují deklarace schopností a návrhy scénářů.

## 1.16.0

CRA pro dovozce a distributory (ADR-113).

- Kontrola dokladů výrobce u produktů s rolí dovozce / distributor: označení CE, EU prohlášení o shodě, informace a pokyny podle přílohy II, údaje dovozce, u dovozce technická dokumentace a posouzení shody – stav, poznámka, odkaz, přiložené soubory, kdo a kdy ověřil.
- Nové mezery: neověřené doklady, chybějící datum konce podpory výrobce, chybějící zdroj informací o zranitelnostech; konec podpory se hlídá i u dovozce / distributora.
- Oznámení výrobců ve formátu CSAF 2.0 (záložka Oznámení výrobců): párování na produkty podle CPE nebo výrobce, názvu a verze (i rozsahy verzí), nálezy se stavem a nápravou podle výrobce; vlastní posouzení VEX se novou revizí nepřepíše.
- CPE 2.3 u produktu a volitelné dohledání zranitelností v NVD (výchozí vypnuto, odchází jen CPE).
- Přesun produktu do jiné společnosti přenese i nálezy zranitelností.

## 1.15.4

- E2E: bez opakování testů (navazují na sebe), test síťového skenu se bez nmap přeskočí.

## 1.15.3

- E2E: výsledek externí kontroly se v testu posílá přes Playwright (v kontejneru CI poslouchá náhled jen na IPv6), test aktiva odolný proti opakování v CI.

## 1.15.2

- CI: adresář pro výsledky testů (JUnit) se vytvoří před spuštěním testů.

## 1.15.1

- CI: kontrola tajemství v repozitáři se bez gitu v obrazu (oven/bun) přeskočí místo pádu testů.

## 1.15.0

Otevřené vydání – CONTIX pod licencí AGPL-3.0 (ADR-112).

- Licence AGPL-3.0, verze, licence a odkaz na zdrojový kód v menu aplikace (`CONTIX_SOURCE_URL`).
- Ukázková data `bun run demo:seed` – fiktivní společnost s organizací, aktivy, procesy, riziky, opatřeními, dodavateli a úkoly.
- Zveřejnění vydání do veřejného repozitáře `infra/scripts/publish.sh` s kontrolou tajemství a interních údajů.
- Dokumentace pro veřejný repozitář: README, SECURITY, CONTRIBUTING, šablony hlášení, GitHub Actions.

## 1.14.1 (2026-10-25)

- CI stability - no source request spacing in tests, longer per-test timeout in GitLab CI

## 1.14 (2026-10-23)

- Wazuh rule tuning agent phase 1 - data-driven proposals, indexer simulation, four-eyes approval, rules export

## 1.13.2 (2026-10-23)

- legal text sources - no false changes on source switch, source shown, admin choice, ops warning

## 1.13.1 (2026-10-23)

- e-Sbirka open data - designations as literals or in named graphs, keyless web JSON fallback

## 1.13 (2026-10-23)

- automated evidence - GRC data monitors, external checks with token, task on failure

## 1.12.3 (2026-10-23)

- e-Sbirka open data - discover renamed fragment properties, work without order property

## 1.12.2 (2026-10-23)

- legislation sync - fix open data regression, fall back to older version until new text arrives, diagnostics

## 1.12.1 (2026-10-23)

- e-Sbirka fragments - tolerant response parsing, 1-based paging, base URL fallback, diagnostics

## 1.12 (2026-10-23)

- CONTIX security - dependency updates, SBOM from lock files, CSP and security headers

## 1.11 (2026-10-23)

- more links and exceptions - compensating controls, AI system risks and controls, SOC 2 CSOC from supplier reports

## 1.10 (2026-10-23)

- one work queue - My work tabs, bulk task changes, position page with handover

## 1.09 (2026-10-23)

- performance and lists - route-level code splitting, lazy English pack, sorting and saved views for risks, controls and suppliers

## 1.08 (2026-10-23)

- visual refresh - dark mode, refined UI primitives, KPI strip with sparklines, record detail sticky header and tabs

## 1.07 (2026-10-23)

- AI knowledge base - new vector kinds, knowledge articles, index management, HNSW and prefix full-text search

## 1.06 (2026-10-23)

- UI comfort - Ctrl+K quick search, list filters and tabs in URL, confirm dialog and toasts, modal focus/Escape, unsaved-changes guard, mobile menu

## 1.05 (2026-10-23)

- record links - clickable linked records, backlinks card (where is this record used), CRA product links and risk from finding, audit finding to control

## 1.04.1 (2026-10-23)

- OSV download runs in background (202 + status polling, lease), no empty network errors

## 1.04 (2026-10-23)

- customer security questionnaires (import, answer library, AI proposals with sources, approval, XLSX export) and Trust Center (public page, NDA access requests, tokenized stamped PDFs)

## 1.03 (2026-10-23)

- supplier assurance reports (SOC 2/SOC 1/ISO 27001) – CUEC mapping to own controls, exceptions to supplier risks, AI extraction, gaps, validity obligations

## 1.02 (2026-10-23)

- vuln import from CI/CD (API token, failOn gate), metrics, Qualys and Dependency-Track parsers, read-only DefectDojo connector, regrouped navigation

## 1.01 (2026-10-23)

- continuous control monitoring (monitors, immutable runs, period tests for SOC 2 Type II, Secure Score)

## 1.00 (2026-10-22)

- scanner imports (Nessus, OpenVAS, Burp, ZAP, Nuclei, Trivy, Grype, SARIF, CSV), reimport lifecycle, dedup, triage states, exposure priority, AI scan triage

## 0.99 (2026-10-22)

- AI automatizace (screening AI Act, triáž VEX, triáž incidentů), vektory a vazby modulů

## 0.98 (2026-10-22)

- CRA component vulnerabilities – offline OSV database (download per ecosystem or upload), local SBOM matching by purl and version, KEV / EPSS flags, VEX statements and OpenVEX / CycloneDX VEX export, Art. 14 notification from KEV findings (ADR-093)

## 0.97 (2026-10-22)

- Cyber Resilience Act – products with digital elements (role, Annex III/IV category, conformity assessment options, support period, CVD contact), Annex I and role-based requirements, SBOM import (CycloneDX / SPDX JSON), Art. 14 notifications with 24 h / 72 h / final report deadlines and SRP text, obligations (ADR-092)

## 0.96 (2026-10-22)

- SOC 2 engagement – Type I / Type II scope, criteria matrix (controls, tests in scope, samples, exceptions), auditor workpapers, standard PBC requests, system description with CUECs and subservice organisations, readiness check, Word report (sections I–V), TSC ↔ Decree 409 / ISO 27001 mapping (ADR-091)

## 0.95 (2026-10-22)

- AI Act module – AI system register, prohibited practices screening, risk classification (Annex I/III, Art. 6(3), Art. 50), deployer and provider obligations, approval of use, FRIA, AI directive template with employee summary and AI literacy course (ADR-090)

## 0.94 (2026-10-22)

- info service – DE/EN/SK item recognition, default kind per feed, web page sources without RSS (CSIRT.CZ), bulk NÚKIB PDF reports (ADR-089)

## 0.93 (2026-10-22)

- impact review of regulator warnings – status, owner, due date, affected assets with suggestions, follow-up risk / task / event; feed publisher and country (ADR-088)

## 0.92.5 (2026-10-22)

- info service – clearer error when a feed address returns a web page instead of RSS

## 0.92.4 (2026-10-22)

- NÚKIB month entry – month picker first, one "Propose figures for <month>" button (news item or website lookup), optional PDF upload

## 0.92.3 (2026-10-22)

- AI proposal for any month – NÚKIB monthly report looked up by file naming on nukib.gov.cz

## 0.92.2 (2026-10-22)

- NÚKIB month entry – month and year pickers (Safari), report and month stay in sync, form resets on month change

## 0.92.1 (2026-10-22)

- NÚKIB monthly report proposal – canonical severity and class names, no remainder into "Ostatní", swapped-severity check

## 0.92 (2026-10-22)

- current NÚKIB incident statistics – manual monthly figures and AI proposal from the monthly PDF report (ADR-087)

## 0.91.2 (2026-10-22)

- incident open data – stale data notice, distinct label for grouped categories

## 0.91.1 (2026-10-22)

- NÚKIB information service moved to the top menu next to Overview

## 0.91 (2026-10-21)

- NÚKIB information service – RSS news and warnings, incident open data, National MISP status (ADR-087)

## 0.90 (2026-10-21)

- outputs and reports by company framework, DORA incident report, tracked frameworks first (ADR-086)

## 0.89 (2026-10-21)

- shared group assets, risk scenarios with multiple threats and vulnerabilities (ADR-085)

## 0.88 (2026-10-21)

- DORA financial entity flag, DORA incident reporting, framework badge in module headers (ADR-084)

## 0.87 (2026-10-21)

- heatmap for matrix risk methodologies (5x5, imported with axes), clearer group mapping placeholder (ADR-083)

## 0.86 (2026-10-21)

- country packs SK, PL, DE, AT – entity categories, NIS2 main framework, national reporting references (ADR-082)

## 0.85 (2026-10-21)

- profile-driven incident reporting (CZ act / NIS2 Art. 23), legal references only in CZ pack, profile labels in outputs (ADR-081)

## 0.84 (2026-10-21)

- regulatory profile per company – country pack (CZ, generic), main framework from library, audit checklists from any framework, risk methodology from profile (ADR-080)

## 0.83 (2026-10-21)

- framework library – jurisdiction/type metadata, custom frameworks with CSV/XLSX/YAML/JSON/XML/OSCAL import and export, bidirectional mappings (ADR-079)

## 0.82 (2026-10-21)

- sign-in with Active Directory accounts (LDAPS) and SSO providers in administration (ADR-078)

## 0.81 (2026-10-21)

- CIS Controls v8.1 with implementation groups, framework selection in company dialog (ADR-077)

## 0.71.0 (2026-10-17)

- cvičení a tabletop scénáře – šablony, průběh se vstupy, vyhodnocení, test plánů, úkoly, záznam (ADR-066)

## 0.70.0 (2026-10-17)

- analýza odolnosti – RTO/RPO z BIA po grafu, jediné body selhání, kritičnost, mezery v plánech (ADR-065)

## 0.69.0 (2026-10-17)

- shoda konfigurace z Wazuh SCA – politiky, kontroly s rámci, skóre, automatický test opatření (ADR-064)

## 0.68.0 (2026-10-17)

- graf vazeb aktiv – vrstvy, technické závislosti, překryvy, detail uzlu a analýza dopadu výpadku (ADR-063)

## 0.67.0 (2026-10-17)

- napojení Microsoft Sentinel a Elastic Security – webhook i stahování, kurzor, šifrované tajemství (ADR-062)

## 0.66.0 (2026-10-17)

- pohled SOC na hostitele – aktivita v čase, alerty, zranitelnosti, IOC, incidenty, rizika, úkoly (ADR-061)

## 0.65.0 (2026-10-17)

- playbooky SOC s úkoly pro tým – playbooky organizace, úkoly z kroků, splnění = hotový krok (ADR-060)

## 0.64.0 (2026-10-16)

- plánované hledání hrozeb – knihovna dotazů, zkušební běh, alerty nad prahem, plánovač (ADR-059)

## 0.63.0 (2026-10-16)

- přehodnocení rizik z podnětů – incidenty, audity, změny, SOC, zranitelnosti, rozhodnutí vlastníka a historie (ADR-058)

## 0.62.0 (2026-10-16)

- veřejné zdroje hrozeb – abuse.ch a vlastní seznamy, shoda s alerty a hledání ve Wazuhu (ADR-057)

## 0.61.0 (2026-10-16)

- incident × SOC – podklady, doplnění ze SOC a záznam o zvládání incidentu (ADR-056)

## 0.60.0 (2026-10-16)

- reakce s potvrzením – okamžitá upozornění a zásahy SOC se schválením (ADR-055)

## 0.59.0 (2026-10-16)

- indikátory kompromitace (IOC), zpětné hledání a feed k blokaci (ADR-054)

## 0.58.0 (2026-10-16)

- výkonnost SOC a shoda AI triáže s analytiky (ADR-053)

## 0.57.0 (2026-10-16)

- zdroje alertů SOC (webhook s tokenem) a hlášení phishingu (ADR-052)

## 0.56.0 (2026-10-16)

- AI předběžná triáž alertů SOC (ADR-051)

## 0.1–0.55

Základ platformy: aktiva a discovery, zranitelnosti, organizace a procesy, rizika podle vyhlášky, opatření a shoda, dokumentace (DMS), incidenty, audity, kontinuita, dodavatelé, skupina společností, AI asistent na lokálním modelu, SOC. Viz [roadmapa](docs/00_overview/roadmap.md).
