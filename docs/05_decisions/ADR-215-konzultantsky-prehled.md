# ADR-215: Konzultantský přehled přes instance zákazníků

Stav: **přijato** (v1.124.0)

## Kontext

Konzultant (manažer KB, architekt KB nebo dodavatel služeb) vede CONTIX u více zákazníků – každý zákazník má
vlastní instanci ve své síti. Potřebuje jedním pohledem vidět, kde hoří: povinnosti po termínu, incidenty
s lhůtou hlášení, míru shody, zralost, verzi CONTIXu. Přístup do instancí zákazníků zvenku obvykle není
(a nemá být) možný.

## Rozhodnutí

1. **Směr jen ven**: instance zákazníka posílá souhrn (`POST /api/public/consultant/report`) do instance
   konzultanta. U zákazníka se nic neotevírá dovnitř; konzultant musí být dosažitelný z jeho sítě (HTTPS).
2. **Jen souhrn**: `ConsultantReport` (`shared/consultant.ts`, schéma verze 1) obsahuje za každou společnost
   jen čísla a stav – míru shody hlavního rámce, poslední hodnocení zralosti, počty povinností (i podle druhu),
   rizik, plánu zvládání, incidentů a evidencí a nejbližší termíny (jen druh a datum). Žádné názvy rizik,
   incidentů, aktiv ani osob. Správce zákazníka vidí v **náhledu** přesně odesílaná data.
3. **Token klienta** vydává konzultant (`cxc_…`, zobrazí se jednou, v DB jen SHA-256 a prefix). Nový token
   zneplatní starý; odpojený klient (`revokedAt`) dostane 401. Token u zákazníka je uložen šifrovaně
   (AES-256-GCM, `APP_SECRET`) a nikdy se nevrací do UI.
4. **Jednou denně** z plánovače (`maybePushConsultant`), jen když je odesílání zapnuté; „Odeslat teď“ ručně.
   Výsledek (čas, OK / chyba) se ukládá a zobrazuje.
5. Konzultant ukládá jen **poslední** souhrn klienta; stav (v pořádku / vyžaduje pozornost / souhrn nepřišel
   po 3 dnech / zatím bez souhrnu / odpojeno) počítá `consultantState` při čtení.
6. UI: Administrace → Konzultant (obě strany na jedné stránce; oprávnění `admin:settings`).

## Důsledky

- Rozšíření souhrnu = nové volitelné pole ve `ConsultantCompanySummary`; nekompatibilní změna = nové `schema`.
- Od v1.130 se vede denní vývoj klienta (`consultant_client_history`, součty souhrnu, 400 dní) a při přechodu
  klienta do stavu „souhrn nepřišel“ / „vyžaduje pozornost“ odejde jednou e-mail správcům (`alert_state`).
