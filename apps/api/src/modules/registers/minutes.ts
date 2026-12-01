import { REGISTER_SPEC, type MeetingAction, type RegisterEntryDto, type Translate } from "@contix/shared";
import { html as h } from "../documents/render";

/* Záznam o průběhu jednání Výboru (§ 4 odst. 3 písm. d) vyhl. 409) – tisk a Word (v1.120, ADR-211). */

const para = (v: unknown) => (typeof v === "string" && v.trim() ? h.nl(v) : "—");

export function minutesHtml(e: RegisterEntryDto, t: Translate, org: string): { title: string; body: string } {
  const spec = REGISTER_SPEC.committee_meeting;
  const kindLabel = spec.fields.find((f) => f.key === "kind")!.optionLabels!;
  const d = e.data;
  const actions = Array.isArray(d.actions) ? (d.actions as MeetingAction[]) : [];
  const title = t("reg.min.title");
  const facts: [string, string][] = [
    [t("reg.min.org"), h.esc(org)],
    [t("reg.min.meeting"), h.esc(`${e.code ? `${e.code} ` : ""}${e.title}`)],
    [t("reg.min.date"), e.eventDate ? h.day(e.eventDate) : "—"],
    [t("reg.min.kind"), d.kind ? h.esc(t.lbl(kindLabel[String(d.kind)] ?? String(d.kind))) : "—"],
    [t("reg.min.owner"), h.esc(e.ownerPositionName ?? "—")],
    [t("reg.min.next"), e.dueDate ? h.day(e.dueDate) : "—"],
  ];
  const sec = (k: string, v: unknown) => `<h2>${h.esc(t(k as never))}</h2><p>${para(v)}</p>`;
  const rows = actions.length
    ? actions.map((a, i) => `<tr><td>${i + 1}</td><td>${h.esc(a.title)}</td><td>${h.esc(a.owner ?? "—")}</td><td>${a.due ? h.day(a.due) : "—"}</td><td>${a.done ? h.esc(t("reg.yes")) : h.esc(t("reg.no"))}</td></tr>`).join("")
    : `<tr><td colspan="5">—</td></tr>`;
  const body = `<h1>${h.esc(title)}</h1>
<table>${facts.map(([k, v]) => `<tr><th>${h.esc(k)}</th><td>${v}</td></tr>`).join("")}</table>
${sec("reg.min.attendees", d.attendees)}${sec("reg.min.agenda", d.agenda)}${sec("reg.min.materials", d.materials)}${sec("reg.min.minutes", d.minutes)}${sec("reg.min.decisions", d.decisions)}
<h2>${h.esc(t("reg.min.actions"))}</h2>
<table><thead><tr><th>#</th><th>${h.esc(t("reg.actionTitle"))}</th><th>${h.esc(t("reg.actionOwner"))}</th><th>${h.esc(t("reg.actionDue"))}</th><th>${h.esc(t("reg.actionDone"))}</th></tr></thead><tbody>${rows}</tbody></table>
<p class="small muted">${h.esc(t("reg.min.legal"))}</p>
<h2>${h.esc(t("reg.min.sign"))}</h2><p>${h.esc(t("reg.min.signLine"))}</p>`;
  return { title, body };
}
