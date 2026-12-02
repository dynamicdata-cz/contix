# ADR-226: Úkoly z poučení incidentu

Stav: **přijato** (v1.137.0) – navazuje na ADR-067 (závěrečná zpráva) a ADR-223 (AI u incidentu).

## Kontext

Poučení z incidentu (§ 14 vyhl. č. 409/2025 Sb.) se zapisuje jako text do závěrečné zprávy. Nápravná opatření
z něj ale vznikají ručně a často se ztratí – chybí vazba na frontu práce, opatření a rizika.

## Rozhodnutí

1. `lessonTaskDrafts` (sdílené, bez AI): každý bod poučení (řádek, odrážka, středník, věta) → návrh úkolu k incidentu;
   každé navázané opatření → „Ověřit účinnost opatření … po incidentu“; každé navázané riziko → „Přehodnotit riziko …“ (vysoká priorita).
2. `GET /api/incidents/:id/lesson-tasks` vrací návrhy bez těch, které už jako úkol existují (podle názvu u incidentu,
   jeho opatření a rizik). `POST` založí vybrané úkoly (`incidents:write` + `actions:write`); cíl musí být navázané
   opatření / riziko, jinak se úkol přiřadí incidentu.
3. AI asistent `incident_lessons` navrhne úkoly z celého průběhu incidentu; cíle validuje proti navázaným opatřením
   a rizikům, duplicity zahodí. Přijetí zakládá úkoly stejnou funkcí.
4. Karta „Úkoly z poučení“ na detailu incidentu se zobrazí, jen když je co navrhnout.
