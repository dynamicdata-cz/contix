import { compareVersions } from "./craVuln";

/* ============================================================
 * Co je nového (v1.125, ADR-216): krátké shrnutí novinek pro uživatele, zobrazí se jednou po aktualizaci.
 * Texty jsou pro uživatele (ne technický CHANGELOG); anglické překlady přes EN_LABELS (t.lbl).
 * Nová verze = nová položka na začátek WHATS_NEW (jen pokud má uživatel co vidět).
 * ============================================================ */

export interface WhatsNewEntry {
  version: string;
  items: { text: string; link?: string }[];
}

export const WHATS_NEW: WhatsNewEntry[] = [
  {
    version: "1.215.0",
    items: [{ text: "Slovensko: incidenty se posuzují podle § 24 zákona 69/2018 a prahů vyhlášky NBÚ 226/2025 (PKZS / PZS) se slovenskými lhůtami hlášení; u aktiv nová kategorie IKT / OT.", link: "/incidents" }],
  },
  {
    version: "1.214.0",
    items: [{ text: "Slovensko: vyhláška NBÚ 227/2025 se 151 bezpečnostními opatřeními je v Knihovně rámců jako balíček k instalaci jedním tlačítkem, s mapováním na vyhlášky 409/410 a ISO 27001.", link: "/controls/library" }],
  },
  {
    version: "1.203.0",
    items: [{ text: "Přijetí dokumentace skupiny: zaevidujte, kdy a kterým rozhodnutím vaše společnost dokument holdingu přijala – Moje povinnosti upozorní na nepřijaté dokumenty a nové verze.", link: "/policies" }],
  },
  {
    version: "1.202.0",
    items: [{ text: "Dokumenty skupiny na kartách: směrnici holdingu navážete přímo na proces, aktivum nebo riziko své společnosti a započítá se do pokrytí požadavků (převod § 409 → § 410).", link: "/policies" }],
  },
  {
    version: "1.201.0",
    items: [{ text: "Seznámení ve skupině: zaměstnanci společností, pro které dokument holdingu platí, ho najdou v Mých povinnostech a v portálu; Kvalita dat ukáže dokumenty, kterým chybí rozsah platnosti.", link: "/quality" }],
  },
  {
    version: "1.200.0",
    items: [{ text: "Rozsah platnosti dokumentů: holding může vydat dokumentaci pro celou skupinu nebo vybrané společnosti – ty ji najdou ve složce Sdílené dokumenty skupiny jen pro čtení.", link: "/policies" }],
  },
  {
    version: "1.199.0",
    items: [{ text: "CONTIX podporuje Wazuh 5: verze se zjistí sama a ukáže se u připojení, alerty, inventář, SCA a zranitelnosti se čtou z indexeru a agenti čekající na upgrade jsou označení.", link: "/admin/connectors" }],
  },
  {
    version: "1.198.0",
    items: [{ text: "Hardening zařízení je záložka Aktiv: servery, stanice i notebooky s agentem najdete v Aktiva → Hardening, samostatná položka menu Servery zmizela.", link: "/assets/hardening" }],
  },
  {
    version: "1.197.0",
    items: [{ text: "Čitelnost: hodnoty kontrol Windows s významem, nuly bez barvy, kompaktní filtry aktiv a souhrnná čísla nahoře na přehledu." }],
  },
  {
    version: "1.196.0",
    items: [{ text: "Navigace: mapy, zóny a lokality jsou záložky Aktiv a menu jde uspořádat podle role (nabídka uživatele → Uspořádání menu)." }],
  },
  {
    version: "1.195.0",
    items: [{ text: "Nápověda je v horní liště vedle zvonku a stejný server hlášený dvěma sběrači je v CONTIXu jen jednou." }],
  },
  {
    version: "1.194.0",
    items: [{ text: "Komentář AI k hardeningu podle role serveru: co opravit první na řadiči domény, webovém serveru nebo databázi, seskupení kontrol a úkoly z kroků na pokyn.", link: "/discovery" }],
  },
  {
    version: "1.193.0",
    items: [{ text: "Hardening serveru: u kontrol ID z metodik ANSSI BP-028 a DISA STIG (Ubuntu 22.04, RHEL 9, Windows Server 2022) a výběr profilu – skóre jen pro kontroly zvolené metodiky.", link: "/discovery" }],
  },
  {
    version: "1.192.0",
    items: [{ text: "Hardening serveru: u každé kontroly je oblast nastavení a vazba na vyhlášku 409/410 – katalog kontrol je vlastní katalog CONTIX.", link: "/discovery" }],
  },
  {
    version: "1.191.0",
    items: [{ text: "Hardening serveru: útok MITRE ATT&CK a zneužívání ve světě (CISA KEV) u každé kontroly, skóre v kontextu a pořadí oprav podle zóny, role serveru a kritičnosti.", link: "/discovery" }],
  },
  {
    version: "1.190.0",
    items: [{ text: "Kontroly hardeningu pro servery s Windows (hesla, UAC, LSA, SMB, RDP, Defender, audit) – data posílá agent pro Windows.", link: "/admin/connectors" }],
  },
  {
    version: "1.189.0",
    items: [{ text: "Pravidla výjimek u zranitelností: výjimka nebo „falešně pozitivní“ pro CVE, produkt a verzi na všech aktivech najednou – automaticky i pro nové nálezy.", link: "/vulnerabilities" }],
  },
  {
    version: "1.188.0",
    items: [{ text: "Karta aktiva: panel Stav aktiva – agent, hardening, zranitelnosti s detailem útoků z katalogu KEV a alertů SOC, incidenty, rizikovost a úplnost záznamu na jednom místě.", link: "/assets" }],
  },
  {
    version: "1.187.0",
    items: [{ text: "Nápověda k pojmům po najetí myší a slovníček pojmů řízení rizik v Postupu.", link: "/risks/guide" }],
  },
  {
    version: "1.186.0",
    items: [{ text: "Doporučené ukazatele (KRI) u rizik ze scénářů – s prahy a dnešní hodnotou, přidání jedním kliknutím.", link: "/risks" }],
  },
  {
    version: "1.185.0",
    items: [{ text: "Zpráva pro vedení s trendem oproti minulému měsíci a pravidelným rozesíláním e-mailem.", link: "/risks/hierarchy" }],
  },
  {
    version: "1.184.0",
    items: [{ text: "Simulace „co kdyby“ s předvolbami (MFA, EDR, SIEM…) a uložením – uložené simulace jsou i ve zprávě pro vedení.", link: "/risks/model" }],
  },
  {
    version: "1.183.0",
    items: [{ text: "Co s tím: konkrétní kroky ke zlepšení slabých schopností a test opatření naplánovaný přímo z bow-tie.", link: "/risks/scenarios?tab=capabilities" }],
  },
  {
    version: "1.182.0",
    items: [{ text: "Moje rizika dnes: přehodnocení, zápis ukazatelů a splnění akcí přímo z jedné stránky.", link: "/risks/today" }],
  },
  {
    version: "1.181.0",
    items: [{ text: "Postup řízení rizik: devět kroků se stavem z dat a tlačítkem přímo na místo, kde se krok dělá.", link: "/risks/guide" }],
  },
  {
    version: "1.180.0",
    items: [{ text: "Zpráva o strategických rizicích pro vedení na jednu stranu – tisk, Word nebo PDF z Hierarchie rizik.", link: "/risks/hierarchy" }],
  },
  {
    version: "1.179.0",
    items: [{ text: "Model prostředí i pro kvalitu, životní prostředí, BOZP a energii: strom rizik z vzorového katalogu a rizik systému.", link: "/risks/model" }],
  },
  {
    version: "1.178.0",
    items: [{ text: "Bow-tie: bariéry ze schopností (EDR, MFA, segmentace…) a účinnost bariér z testů opatření a testů zabezpečení.", link: "/risks" }],
  },
  {
    version: "1.177.0",
    items: [{ text: "Segmentace sítě se měří z bezpečnostních zón: zařazení aktiv, plochá síť a aktiva v nevhodné zóně (OT, stanice mezi servery).", link: "/risks/scenarios?tab=capabilities" }],
  },
  {
    version: "1.176.0",
    items: [{ text: "Co kdyby: simulace dopadu silnějších schopností (MFA, EDR, SIEM…) na strom rizik a orientační ALE, bez ukládání.", link: "/risks/model" }],
  },
  {
    version: "1.175.0",
    items: [{ text: "Připomínky měření ukazatelů rizik a nový podnět, když překročení trvá i po rozhodnutí vlastníka.", link: "/risks" }],
  },
  {
    version: "1.174.0",
    items: [{ text: "Ukazatele rizik z dat CONTIX (EDR, MFA, zranitelnosti, logy, zóny…), import CSV a zápis přes API.", link: "/risks" }],
  },
  {
    version: "1.173.0",
    items: [{ text: "Kontrola návrhu stromu rizik s AI a metodika ve zprávě o hodnocení rizik (hierarchie, podněty, KRI, bow-tie, model prostředí).", link: "/risks/model" }],
  },
  {
    version: "1.172.0",
    items: [{ text: "Model prostředí: návrh stromu rizik z firewallu, segmentace, EDR, SIEM a dalších schopností – vyberete, co založit.", link: "/risks/model" }],
  },
  {
    version: "1.171.0",
    items: [{ text: "Firewall a detekce (SIEM) jako bezpečnostní schopnosti měřené z bezpečnostních zón a sběru logů.", link: "/risks/scenarios?tab=capabilities" }],
  },
  {
    version: "1.170.0",
    items: [{ text: "Ukazatele rizika (KRI) u rizik: hodnoty, prahy a automatický podnět k přehodnocení při překročení.", link: "/risks" }],
  },
  {
    version: "1.169.0",
    items: [{ text: "Bow-tie diagram v detailu rizika: příčiny, preventivní a zmírňující bariéry a následky.", link: "/risks" }],
  },
  {
    version: "1.168.0",
    items: [{ text: "Simulace „co kdyby“ v hierarchii rizik a upozornění, když je strategické riziko hodnocené níž než jeho větev.", link: "/risks/hierarchy" }],
  },
  {
    version: "1.167.0",
    items: [{ text: "Hierarchie rizik jako schéma (organigram) a vzorové katalogy hrozeb pro ISO 9001, 14001, 45001 a 50001.", link: "/risks/hierarchy" }],
  },
  {
    version: "1.166.0",
    items: [{ text: "Hierarchie rizik: strategická → oblastní → provozní rizika ve stromu se souhrnem zdola nahoru a systémy řízení (ISO 9001, 14001, 45001, 50001…).", link: "/risks/hierarchy" }],
  },
  {
    version: "1.165.0",
    items: [{ text: "Aktiva lze filtrovat podle vlastníka a hledat podle jeho jména.", link: "/assets" }],
  },
  {
    version: "1.164.0",
    items: [{ text: "TscopiX je v mapě propojení: režim, poslední webhook nebo hlášení sondy, vektory a evidence – a upozornění, když se sonda neozývá.", link: "/admin/connectors" }],
  },
  {
    version: "1.163.0",
    items: [{ text: "Katalog hrozeb AI: tlačítkem Hrozby AI doplníte do katalogu rizika OWASP Top 10 pro aplikace s LLM 2026 a techniky MITRE ATLAS.", link: "/risks/catalog" }],
  },
  {
    version: "1.162.0",
    items: [{ text: "U technik ATT&CK v SOC (Pokrytí ATT&CK) jsou k protiopatřením i obranné techniky MITRE D3FEND s odkazem – a vaše opatření, která je naplňují.", link: "/soc/coverage" }],
  },
  {
    version: "1.161.0",
    items: [{ text: "Nový rámec OWASP ASVS 5.0 – požadavky na bezpečnost aplikací s cílovou úrovní L1–L3.", link: "/controls/soa?framework=asvs5" }],
  },
  {
    version: "1.160.0",
    items: [{ text: "Nový rámec NIST CSF 2.0 (oficiální jádro s příklady implementace) a u zranitelností název slabiny CWE s odkazem na MITRE.", link: "/controls/soa?framework=csf2" }],
  },
  {
    version: "1.159.0",
    items: [{ text: "TscopiX s control API posílá stav běhů webhookem – v CONTIXu ho uvidíte hned a invazivní krok schválíte přímo u běhu (Bezpečnostní testy → TscopiX).", link: "/security-tests?tab=tscopix" }],
  },
  {
    version: "1.158.0",
    items: [{ text: "TscopiX: katalog vektorů zná nástroje httpcheck (web), hostaudit (Linux přes SSH) a mailcheck (e-mail/DNS) a vzorové vektory pro web, webovou aplikaci, Linux a e-mail – chybějící doplníte jedním tlačítkem.", link: "/security-tests?tab=tscopix" }],
  },
  {
    version: "1.157.0",
    items: [{ text: "Katalog vektorů TscopiX: definice vektorů (kroky, nástroje, parametry, invazivní kroky) spravujete v CONTIXu a sondy si je stahují – Bezpečnostní testy → TscopiX.", link: "/security-tests?tab=tscopix" }],
  },
  {
    version: "1.156.0",
    items: [{ text: "TscopiX za firewallem: sonda bez adresy control API si úlohy z CONTIXu vyzvedává sama a invazivní kroky schvalujete přímo u běhu (Bezpečnostní testy → TscopiX).", link: "/security-tests?tab=tscopix" }],
  },
  {
    version: "1.155.0",
    items: [{ text: "Action1: spravovaná zařízení z Action1 se načtou jako aktiva a jejich zranitelnosti (CVE) do Zranitelností – Administrace → Konektory → Action1.", link: "/admin/connectors" }],
  },
  {
    version: "1.154.0",
    items: [{ text: "Nálezy z TscopiX na účtech Active Directory se ukládají k řadiči domény a propojí se s účtem v modulu Identity – v detailu účtu uvidíte i nálezy testů.", link: "/security-tests" }],
  },
  {
    version: "1.153.0",
    items: [{ text: "TscopiX: CONTIX přijímá nálezy z TscopiX jako evidenci (servisní token, engagement = rozsah testů s LOA) a spouští, sleduje a zastavuje jeho vektory – Bezpečnostní testy → TscopiX.", link: "/security-tests?tab=tscopix" }],
  },
  {
    version: "1.152.0",
    items: [{ text: "Vazby jen v rámci společnosti: riziko, opatření, dodavatel, proces ani incident už nejde omylem navázat na záznam jiné společnosti skupiny (sdílená a holdingová aktiva zůstávají povolená)." }],
  },
  {
    version: "1.151.0",
    items: [{ text: "Vazby z obou stran: na aktivu přidáte a odeberete procesy, rizika, opatření a dodavatele, na procesu rizika a dodavatele (nová záložka Vazby), na riziku a opatření aktiva.", link: "/assets" }],
  },
  {
    version: "1.150.0",
    items: [{ text: "Kompaktní seznamy: incidenty, SOC, zranitelnosti a opatření mají souhrn v jedné liště a méně častá kritéria za tlačítkem Filtry – seznam začíná výš.", link: "/incidents" }],
  },
  {
    version: "1.149.0",
    items: [{ text: "Nové barevné motivy v barvách roku 2027 (Můj profil → Vzhled): Aqua 2027 podle PANTONE 14-4812 Aqua Splash, Šalvěj, Galerie a Webster.", link: "/profile" }],
  },
  {
    version: "1.148.0",
    items: [
      { text: "Vazby bez úprav: v přehledu opatření, rizika a dodavatele přidáte požadavky, rizika, opatření, aktiva nebo procesy odkazem + Přidat.", link: "/controls" },
      { text: "SOC má záložky ve skupinách Provoz, Detekce a Výkonnost; pás taktik ATT&CK je na záložce Pokrytí ATT&CK.", link: "/soc/coverage" },
    ],
  },
  {
    version: "1.147.0",
    items: [
      { text: "Přehlednější moduly: panel Jak postupovat je sbalený do jednoho řádku s dalším krokem, rizika mají nad tabulkou jednu lištu s přehledem (teplotní mapa se rozbalí kliknutím).", link: "/risks" },
      { text: "Opatření a aktiva mají podsekce (prohlášení o aplikovatelnosti, testy, zóny, certifikáty…) jako záložky pod nadpisem, stejně jako rizika.", link: "/controls" },
    ],
  },
  {
    version: "1.146.0",
    items: [{ text: "Pokrytí ATT&CK: u techniky vidíte protiopatření MITRE a která vaše opatření je naplňují – nebo že žádné nemáte.", link: "/soc/coverage" }],
  },
  {
    version: "1.145.0",
    items: [{ text: "Pokrytí ATT&CK v SOC bere v úvahu i zapnutá pravidla Wazuhu – technika s pravidlem, které nevystřelilo, už není slepé místo.", link: "/soc/coverage" }],
  },
  {
    version: "1.144.0",
    items: [{ text: "Registr DORA: pobočky, přepočet částek kurzem ČNB a vlastní popisy stupnic v balíčku pro ČNB.", link: "/suppliers/dora" }],
  },
  {
    version: "1.143.0",
    items: [
      { text: "SOC: nová záložka Pokrytí ATT&CK ukáže, které techniky útoků zachytila detekce, které hlídá hunt a kde jsou slepá místa.", link: "/soc/coverage" },
      { text: "Zpráva pro vedení uvádí u incidentů medián doby do zjištění a do vyřešení.", link: "/management" },
    ],
  },
  {
    version: "1.142.0",
    items: [{ text: "DORA: registr informací vytvoří balíček xBRL-CSV pro podání do SDAT ČNB – s kontrolou povinných údajů, číselníků a vazeb mezi šablonami.", link: "/suppliers/dora" }],
  },
  {
    version: "1.141.0",
    items: [{ text: "DORA: incidenty se klasifikují podle nařízení 2024/1772, lhůta prvotního oznámení běží 4 h od klasifikace a CONTIX hlídá opakující se incidenty.", link: "/incidents" }],
  },
  {
    version: "1.140.0",
    items: [{ text: "Napojení na Wombat: CONTIX si u dodavatele denně stahuje důkazy o jeho přístupech a připojí je ke kontrolám vyhl. 410 a ISO 27001.", link: "/suppliers" }],
  },
  {
    version: "1.139.0",
    items: [{ text: "Záložky v SOC, Identitách, Povědomí a Trust Center mají vlastní adresu – odkaz na ně jde uložit a poslat. Staré odkazy fungují dál.", link: "/soc/cases" }],
  },
  {
    version: "1.138.1",
    items: [{ text: "CONTIX hlídá lhůtu 30 dnů od doručení rozhodnutí o registraci pro nahlášení kontaktních a doplňujících údajů NÚKIB (§ 11 odst. 1).", link: "/admin/companies" }],
  },
  {
    version: "1.138.0",
    items: [{ text: "Stanovený rozsah podle § 12 zákona: u primárních aktiv vyznačíte rozsah a důvod vyjmutí, přehled vytisknete pro kontrolu NÚKIB.", link: "/assets/scope" }],
  },
  {
    version: "1.137.0",
    items: [{ text: "Z poučení incidentu jedním kliknutím založíte úkoly – i k ověření opatření a přehodnocení rizik; AI navrhne další.", link: "/incidents" }],
  },
  {
    version: "1.136.0",
    items: [{ text: "Denní předávka směny SOC: e-mail s přehledem za 24 h, otevřenými případy a doporučenými kroky, se shrnutím od AI.", link: "/soc/response" }],
  },
  {
    version: "1.135.0",
    items: [{ text: "SOC nabízí seskupení souvisejících alertů (stejný hostitel, uživatel, IOC nebo IP) a jedním kliknutím z nich založí případ.", link: "/soc/cases" }],
  },
  {
    version: "1.134.0",
    items: [{ text: "AI asistent u incidentu navrhne, zda je incident významný, a doplní texty hlášení pro NÚKIB – vždy jen jako návrh ke schválení.", link: "/incidents" }],
  },
  {
    version: "1.133.0",
    items: [{ text: "CONTIX hlídá zranitelnosti vlastních komponent: po každé aktualizaci si obnoví svůj SBOM a nové zranitelnosti ohlásí jako alert v SOC.", link: "/cra?tab=osv" }],
  },
  {
    version: "1.132.0",
    items: [{ text: "Nová zranitelnost v komponentě produktu (kontrola SBOM) vytvoří alert v SOC; u aktivně zneužívané se rovnou založí hlášení podle CRA.", link: "/soc" }],
  },
  {
    version: "1.131.0",
    items: [{ text: "Konzultantský přehled ukazuje vývoj klienta za 12 měsíců a pošle e-mail, když souhrn nepřijde nebo přibydou povinnosti po termínu.", link: "/admin/consultant" }],
  },
  {
    version: "1.130.0",
    items: [{ text: "U produktu CRA lze nastavit adresu SBOM: CONTIX si SBOM (např. z Wombatu nebo ze systému výrobce) stáhne sám jednou denně a při změně přepočítá zranitelnosti.", link: "/cra" }],
  },
  {
    version: "1.129.0",
    items: [{ text: "Body zápisu z jednání Výboru jsou úkoly ve frontě práce; splnění úkolu se propíše do zápisu a naopak.", link: "/isms" }],
  },
  {
    version: "1.128.0",
    items: [{ text: "Z hodnocení zralosti lze jedním kliknutím založit úkoly pro oddíly, kde stávající úroveň nedosahuje cíle.", link: "/isms/maturity" }],
  },
  {
    version: "1.126.0",
    items: [{ text: "Zpráva pro vedení nově obsahuje zralost, stav povinných evidencí, témata povědomí, jednání Výboru a cíle na další období.", link: "/management" }],
  },
  {
    version: "1.125.0",
    items: [{ text: "Po aktualizaci se jednou zobrazí, co je v CONTIXu nového. Celý přehled najdete v nabídce uživatele → Co je nového." }],
  },
  {
    version: "1.124.0",
    items: [{ text: "Konzultantský přehled: souhrn stavu zákaznických instancí na jednom místě (Administrace → Konzultant).", link: "/admin/consultant" }],
  },
  {
    version: "1.123.0",
    items: [{ text: "Hodnocení zralosti po oddílech vyhlášky nebo normy: stávající a cílová úroveň, radar a vývoj v čase.", link: "/isms/maturity" }],
  },
  {
    version: "1.122.0",
    items: [{ text: "Detail aktiva ukazuje i kryptografické klíče a vzdálené přístupy, které se ho týkají." }],
  },
  {
    version: "1.121.0",
    items: [
      { text: "Graf aktiv má vlastní pás Prostory (budova › místnost › rack) a hranu „Umístěno v“.", link: "/assets/graph" },
      { text: "Lokality → Nový rack: rack se založí a rovnou umístí do místnosti.", link: "/assets/locations" },
    ],
  },
  {
    version: "1.120.0",
    items: [{ text: "Výbor pro řízení KB: zápis z jednání do Wordu a předvyplněný program jednání.", link: "/isms" }],
  },
  {
    version: "1.119.0",
    items: [{ text: "Mapa evidencí: všechny povinné evidence, počet záznamů, poslední změna a stav na jedné stránce.", link: "/isms/evidence-map" }],
  },
  {
    version: "1.118.0",
    items: [{ text: "Povědomí a školení → Témata podle vyhlášky: které z 25 témat pokrývají vaše kurzy.", link: "/awareness" }],
  },
  {
    version: "1.117.0",
    items: [{ text: "Hromadný import dokumentace umí přidat novou verzi existujícího dokumentu a vyřadit dokumenty nahrazené novou sadou.", link: "/policies" }],
  },
];

/**
 * Novinky, které uživatel ještě neviděl: verze > seen a ≤ current.
 * `seen = null` (uživatel z doby před touto funkcí) → jen nejnovější položka.
 */
export function whatsNewSince(seen: string | null, current: string, list: WhatsNewEntry[] = WHATS_NEW): WhatsNewEntry[] {
  const upTo = list.filter((e) => compareVersions(e.version, current) <= 0);
  if (seen == null) return upTo.slice(0, 1);
  return upTo.filter((e) => compareVersions(e.version, seen) > 0);
}
