# ADR-272: Trend a rozesílání zprávy pro vedení

Stav: **přijato** (v1.185.0). Navazuje na ADR-267 (zpráva pro vedení), ADR-271 a ADR-184 (měsíční reporty identit).

## Kontext

Jednostránková zpráva ukazovala jen aktuální stav a musel ji někdo ručně stáhnout a poslat. Vedení zajímá hlavně
vývoj („je to lepší než minule?“) a zprávu chce dostávat samo.

## Rozhodnutí

1. Historie: při každém vytvoření zprávy (stažení, odeslání) se uloží měsíční záznam – klíčová čísla a nejhorší
   úroveň větve u strategických rizik (`app_settings`, klíč `risks.reportHistory.<společnost>`, jeden záznam za
   měsíc, 24 měsíců). Trend = porovnání s posledním předchozím měsícem.
2. Rozesílání: plán v `app_settings` (`risks.reportSchedule.<společnost>`) – zapnuto, den 1–28, příjemci (e-maily,
   bez duplicit, max. 20), jazyk. Plánovač upozornění jednou denně odešle zprávu v měsíci nejvýš jednou (od dne
   v plánu); příloha Word, s převodní službou i PDF; tělo s klíčovými čísly a změnou.
3. Sestavení zprávy je sdílené (`strategicReportBuild`) pro stažení i odeslání; řádky registru rizik
   (`riskListRows`, `riskListItem`) jsou funkce modulu, ne uzávěr routeru.

## Důsledky

- Bez migrace. Příjemci nemusí být uživatelé CONTIXu – jde o rozhodnutí správce rizik (audit `risk.report_schedule_saved`).
