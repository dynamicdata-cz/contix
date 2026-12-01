import { FRAMEWORKS, maturityOverdue, openMeetingActions, profileOf, type ManagementExtra, type RegisterEntryDto } from "@contix/shared";
import type { Db } from "../../db/client";
import { annexCoverageFor } from "../awareness/routes";
import { evidenceMap } from "../isms/evidenceMap";
import { latestMaturity } from "../isms/maturity";
import { loadObjectives } from "../isms/routes";
import { registerEntriesOf } from "../registers/routes";

/* ============================================================
 * Roční zpráva pro vedení (v1.126, ADR-217): doplňky zprávy – zralost, evidence, povědomí, Výbor
 * a cíle na další období. Jen čtení stávajících dat; nic se nepersistuje.
 * ============================================================ */

export async function managementExtra(
  db: Db,
  companyId: string,
  s: { enabledModules: string[] } & Parameters<typeof profileOf>[0],
  from: string,
  to: string,
  now = new Date(),
): Promise<ManagementExtra> {
  const on = (m: string) => s.enabledModules.includes(m);
  const today = now.toISOString().slice(0, 10);
  const fw = profileOf(s).defaultFramework;
  const out: ManagementExtra = { maturity: null, evidence: null, awareness: null, committee: null, objectives: [] };
  const isms = on("isms");
  const [mats, ev, meetings, objectives, annex] = await Promise.all([
    isms ? latestMaturity(db, [companyId]) : [],
    isms ? evidenceMap(db, [companyId], s.enabledModules, now) : null,
    isms ? (registerEntriesOf(db, "committee_meeting", [companyId]) as Promise<RegisterEntryDto[]>) : null,
    isms ? loadObjectives(db, [companyId]) : [],
    on("awareness") ? annexCoverageFor(db, [companyId]) : null,
  ]);
  const all = mats.filter((m) => m.avgCurrent != null);
  const m = all.find((x) => x.framework === fw) ?? all[0] ?? null;
  if (m)
    out.maturity = {
      framework: FRAMEWORKS.find((f) => f.id === m.framework)?.shortName ?? m.framework,
      title: m.title,
      assessedOn: m.assessedOn,
      avgCurrent: m.avgCurrent,
      avgTarget: m.avgTarget,
      overdueTargets: maturityOverdue(m.scores, today).length,
      weakest: [...m.scores]
        .filter((x) => x.current != null && x.target != null && x.target > x.current)
        .sort((a, b) => b.target! - b.current! - (a.target! - a.current!))
        .slice(0, 3)
        .map((x) => ({ section: x.section, current: x.current!, target: x.target! })),
    };
  if (ev) {
    const act = ev.filter((x) => x.state !== "off");
    out.evidence = { total: act.length, kept: act.filter((x) => x.state === "ok").length, empty: act.filter((x) => x.state === "empty").map((x) => x.title), stale: act.filter((x) => x.state === "stale").map((x) => x.title) };
  }
  if (meetings) {
    const held = meetings.filter((x) => x.status === "held" && x.eventDate && x.eventDate >= from && x.eventDate <= to);
    const open = meetings.flatMap((x) => openMeetingActions(x));
    out.committee = {
      meetings: held.length,
      lastMeeting: meetings.filter((x) => x.status === "held" && x.eventDate).map((x) => x.eventDate!).sort().at(-1) ?? null,
      openActions: open.length,
      overdueActions: open.filter((a) => a.due && a.due < today).length,
    };
  }
  out.objectives = objectives
    .filter((o) => o.status !== "cancelled" && o.status !== "met")
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"))
    .slice(0, 15)
    .map((o) => ({ code: o.code, title: o.title, target: o.target, dueDate: o.dueDate, status: o.status, owner: o.ownerPositionName }));
  if (annex?.applies) out.awareness = { covered: annex.topics.length - annex.missing, total: annex.topics.length, missing: annex.topics.filter((x) => !x.courses.length).map((x) => x.key) };
  return out;
}
