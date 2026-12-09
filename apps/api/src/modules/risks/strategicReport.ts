/* ============================================================
 * Jednostránková zpráva o strategických rizicích pro vedení (v1.180, ADR-267): strategická rizika s nejhorší
 * úrovní ve větvi, klíčová čísla (nad apetitem, bez zvládání, podněty, KRI, akce po termínu) a nejzávažnější
 * rizika nad apetitem. HTML pro tisk, DOCX, PDF přes převodní službu.
 * ============================================================ */
import { POLICY_LABELS, RISK_LABELS, buildRiskTree, type RiskKriStatus, type RiskLevel, type RiskListItem, type RiskTreeNode, type SavedSimDto, type Translate } from "@contix/shared";
import { html, printPage } from "../documents/render";

const { esc } = html;
const RANK: Record<string, number> = { low: 1, medium: 2, high: 3, critical: 4 };
const rank = (l: RiskLevel | null) => (l ? (RANK[l] ?? 0) : 0);

export interface StrategicReportData {
  organizationName: string;
  now: Date;
  items: RiskListItem[];
  kri: Map<string, RiskKriStatus>;
  overdueActions: Map<string, number>;
  /** Uložené simulace „co kdyby“ (v1.184) – ve zprávě nejvýš tři nejnovější. */
  sims?: SavedSimDto[];
  /** Stav k minulému měsíci (v1.185) – pro šipky trendu. */
  prev?: ReportHistoryEntry | null;
}

/** Měsíční stav zprávy (v1.185, ADR-272): klíčová čísla a nejhorší úroveň větve u strategických rizik. */
export interface ReportHistoryEntry {
  month: string;
  kpi: Record<string, number>;
  worst: Record<string, RiskLevel | null>;
}

export const KPI_KEYS = ["risks", "critHigh", "above", "untreated", "triggers", "kri", "overdue"] as const;

export function reportKpis(d: StrategicReportData): Record<(typeof KPI_KEYS)[number], number> {
  const open = d.items;
  return {
    risks: open.length,
    critHigh: open.filter((i) => i.level === "critical" || i.level === "high").length,
    above: open.filter((i) => i.acceptable === false).length,
    untreated: open.filter((i) => (i.level === "high" || i.level === "critical") && !i.treatment).length,
    triggers: open.reduce((s, i) => s + i.triggers, 0),
    kri: [...d.kri.values()].filter((s) => s === "alert").length,
    overdue: [...d.overdueActions.values()].reduce((s, n) => s + n, 0),
  };
}

/** Záznam do historie: jeden za měsíc (přepisuje se během měsíce), nejvýš 24 měsíců. */
export function withHistory(history: ReportHistoryEntry[], d: StrategicReportData): { history: ReportHistoryEntry[]; prev: ReportHistoryEntry | null } {
  const month = d.now.toISOString().slice(0, 7);
  const entry: ReportHistoryEntry = { month, kpi: reportKpis(d), worst: Object.fromEntries(strategicRows(d).rows.map((r) => [r.node.id, r.node.rollup.worst])) };
  const rest = history.filter((h) => h.month !== month);
  const prev = rest.filter((h) => h.month < month).sort((a, b) => b.month.localeCompare(a.month))[0] ?? null;
  return { history: [entry, ...rest].sort((a, b) => b.month.localeCompare(a.month)).slice(0, 24), prev };
}

export interface StrategicRow {
  node: RiskTreeNode;
  triggers: number;
  kriAlert: number;
  overdue: number;
  aboveAppetite: number;
}

/** Strategická rizika se souhrnem větve; seřazená podle nejhorší úrovně ve větvi. */
export function strategicRows(d: StrategicReportData): { rows: StrategicRow[]; unlinked: number } {
  const byId = new Map(d.items.map((i) => [i.id, i]));
  const roots = buildRiskTree(d.items.map((i) => ({ id: i.id, code: i.code, name: i.name, tier: i.tier, parentId: i.parentId, level: i.level, residualLevel: i.residualLevel, status: i.status, treatment: i.treatment, ownerPositionName: i.ownerPositionName, systems: i.systems, ale: i.ale })));
  const all: RiskTreeNode[] = [];
  const walk = (n: RiskTreeNode) => (all.push(n), n.children.forEach(walk));
  roots.forEach(walk);
  const branch = (n: RiskTreeNode): string[] => [n.id, ...n.children.flatMap(branch)];
  const rows = all
    .filter((n) => n.tier === "strategic")
    .map((node) => {
      const ids = branch(node);
      return {
        node,
        triggers: ids.reduce((s, id) => s + (byId.get(id)?.triggers ?? 0), 0),
        kriAlert: ids.filter((id) => d.kri.get(id) === "alert").length,
        overdue: ids.reduce((s, id) => s + (d.overdueActions.get(id) ?? 0), 0),
        aboveAppetite: ids.filter((id) => byId.get(id)?.acceptable === false).length,
      };
    })
    .sort((a, b) => rank(b.node.rollup.worst) - rank(a.node.rollup.worst) || b.node.rollup.descendants - a.node.rollup.descendants || a.node.name.localeCompare(b.node.name, "cs"));
  // rizika mimo strom strategických rizik (bez předka na strategické úrovni)
  const under = new Set(rows.flatMap((r) => branch(r.node)));
  return { rows, unlinked: d.items.filter((i) => !under.has(i.id)).length };
}

export function renderStrategicReport(d: StrategicReportData, t: Translate): { title: string; body: string } {
  const { rows, unlinked } = strategicRows(d);
  const lvl = (l: RiskLevel | null) => (l ? `<span class="lv lv-${l}">${esc(t.lbl(RISK_LABELS.level[l]))}</span>` : `<span class="muted">${esc(t("srv.srep.unassessed"))}</span>`);
  const title = t("srv.srep.title");
  const open = d.items;
  const k = reportKpis(d);
  // šipka oproti minulému měsíci: u všech čísel je víc horší (červeně), míň lepší (zeleně)
  const delta = (key: string, v: number) => {
    const p = d.prev?.kpi[key];
    if (p == null) return "";
    const x = v - p;
    return x === 0 ? `<span class="tr eq">=</span>` : `<span class="tr ${x > 0 ? "up" : "down"}">${x > 0 ? "▲" : "▼"}${Math.abs(x)}</span>`;
  };
  const kpi = KPI_KEYS.map((key) => [t(`srv.srep.kpi.${key}`), String(k[key]), delta(key, k[key])] as const);
  let body = `<style>
.srep{font-size:9pt;line-height:1.3}.srep h1{font-size:16pt;margin:0 0 2px}.srep h2{font-size:11pt;margin:14px 0 6px}
.srep table{width:100%;border-collapse:collapse}.srep th,.srep td{border:1px solid #e2e8f0;padding:3px 5px;vertical-align:top;text-align:left}
.srep .kpi{display:flex;flex-wrap:wrap;gap:6px}.srep .kpi div{flex:1 1 100px;border:1px solid #e2e8f0;border-radius:4px;padding:4px 6px}
.srep .kpi b{display:block;font-size:13pt}.srep .kpi span{line-height:1.2;display:block}.srep td.att{width:30%}.srep td.rk{width:30%}.srep .muted{color:#64748b}.srep .small{font-size:8.5pt}
.tr{font-size:9pt;font-weight:600}.tr.up{color:#b91c1c}.tr.down{color:#15803d}.tr.eq{color:#64748b}
.lv{display:inline-block;padding:0 5px;border-radius:3px;font-weight:600}.lv-critical{background:#fee2e2;color:#991b1b}.lv-high{background:#ffedd5;color:#9a3412}.lv-medium{background:#fef9c3;color:#854d0e}.lv-low{background:#dcfce7;color:#166534}
@media print{@page{size:A4;margin:10mm}.toolbar{display:none}.page{padding:0!important;margin:0!important;max-width:none!important;box-shadow:none!important}.contixbar,.brandbar{margin-bottom:6px!important;padding-bottom:4px!important}}
.srep h2{margin:10px 0 4px}.srep .kpi div{padding:3px 5px}.srep .kpi span{font-size:8pt}
</style><div class="srep">`;
  body += `<div class="muted small">${esc(d.organizationName)}</div><h1>${esc(title)}</h1><div class="muted small">${esc(t("srv.srep.asOf", { date: d.now.toISOString().slice(0, 10) }))}</div>`;
  body += `<h2>${esc(t("srv.srep.kpiTitle"))}${d.prev ? ` <span class="small muted">${esc(t("srv.srep.vs", { month: d.prev.month }))}</span>` : ""}</h2><div class="kpi">${kpi.map(([label, v, tr]) => `<div><b>${esc(v)} ${tr}</b><span class="small">${esc(label)}</span></div>`).join("")}</div>`;
  body += `<h2>${esc(t("srv.srep.strategic"))}</h2>`;
  if (rows.length) {
    body += `<table><thead><tr><th>${esc(t("srv.srep.col.risk"))}</th><th>${esc(t("srv.srep.col.level"))}</th><th>${esc(t("srv.srep.col.worst"))}</th><th>${esc(t("srv.srep.col.branch"))}</th><th>${esc(t("srv.srep.col.attention"))}</th><th>${esc(t("srv.srep.col.owner"))}</th></tr></thead><tbody>`;
    const worstTrend = (id: string, w: RiskLevel | null) => {
      if (!d.prev || !(id in d.prev.worst)) return "";
      const x = rank(w) - rank(d.prev.worst[id] ?? null);
      return x === 0 ? "" : `<span class="tr ${x > 0 ? "up" : "down"}"> ${x > 0 ? "▲" : "▼"}</span>`;
    };
    for (const r of rows) {
      const n = r.node;
      const att = [
        r.aboveAppetite ? t("srv.srep.att.above", { n: r.aboveAppetite }) : null,
        n.rollup.untreated ? t("srv.srep.att.untreated", { n: n.rollup.untreated }) : null,
        r.triggers ? t("srv.srep.att.triggers", { n: r.triggers }) : null,
        r.kriAlert ? t("srv.srep.att.kri", { n: r.kriAlert }) : null,
        r.overdue ? t("srv.srep.att.overdue", { n: r.overdue }) : null,
        n.underrated ? t("srv.srep.att.underrated") : null,
      ].filter(Boolean) as string[];
      const sys = n.rollup.systems.map((s) => t.lbl(POLICY_LABELS.system[s])).join(", ");
      body += `<tr><td class="rk"><b>${esc(n.code ? `${n.code} ` : "")}${esc(n.name)}</b>${sys ? `<div class="muted small">${esc(sys)}</div>` : ""}</td><td>${lvl(n.level)}${n.residualLevel ? `<div class="small muted">${esc(t("srv.srep.residual"))} ${lvl(n.residualLevel)}</div>` : ""}</td><td>${lvl(n.rollup.worst)}${worstTrend(n.id, n.rollup.worst)}</td><td class="small">${esc(t("srv.srep.branch", { n: n.rollup.descendants, c: n.rollup.counts.critical, h: n.rollup.counts.high }))}${n.rollup.quantified ? `<div>${esc(t("srv.srep.ale", { v: Math.round(n.rollup.ale).toLocaleString("cs-CZ") }))}</div>` : ""}</td><td class="small att">${att.length ? esc(att.join(" · ")) : `<span class="muted">${esc(t("srv.srep.att.none"))}</span>`}</td><td class="small">${esc(n.ownerPositionName ?? "–")}</td></tr>`;
    }
    body += `</tbody></table>`;
    if (unlinked) body += `<p class="small muted">${esc(t("srv.srep.unlinked", { n: unlinked }))}</p>`;
  } else body += `<p>${esc(t("srv.srep.noStrategic"))}</p>`;
  // nejzávažnější rizika nad apetitem (bez strategických)
  const top = open
    .filter((i) => i.acceptable === false && i.tier !== "strategic")
    .sort((a, b) => rank(b.level) - rank(a.level) || (b.score ?? 0) - (a.score ?? 0))
    .slice(0, 5);
  body += `<h2>${esc(t("srv.srep.top"))}</h2>`;
  body += top.length
    ? `<table><thead><tr><th>${esc(t("srv.srep.col.risk"))}</th><th>${esc(t("srv.srep.col.level"))}</th><th>${esc(t("srv.srep.col.treatment"))}</th><th>${esc(t("srv.srep.col.owner"))}</th></tr></thead><tbody>${top
        .map((i) => `<tr><td>${esc(i.code ? `${i.code} ` : "")}${esc(i.name)}</td><td>${lvl(i.level)}</td><td class="small">${esc(i.treatment ? t(`srv.srep.treat.${i.treatment}`) : t("srv.srep.treat.none"))}${i.treatmentDue ? ` · ${esc(i.treatmentDue)}` : ""}</td><td class="small">${esc(i.ownerPositionName ?? "–")}</td></tr>`)
        .join("")}</tbody></table>`
    : `<p>${esc(t("srv.srep.topNone"))}</p>`;
  const sims = (d.sims ?? []).slice(0, 3);
  if (sims.length) {
    body += `<h2>${esc(t("srv.srep.sims"))}</h2><ul class="small">${sims
      .map(
        (x) =>
          `<li><b>${esc(x.name)}</b>: ${esc(t("srv.srep.simRow", { base: x.root.base ? t.lbl(RISK_LABELS.level[x.root.base]) : t("srv.srep.unassessed"), sim: x.root.sim ? t.lbl(RISK_LABELS.level[x.root.sim]) : t("srv.srep.unassessed"), improved: x.counts.improved, resolved: x.counts.resolved, worsened: x.counts.worsened }))}${x.ale ? esc(t("srv.srep.simAle", { base: Math.round(x.ale.base).toLocaleString("cs-CZ"), sim: Math.round(x.ale.sim).toLocaleString("cs-CZ") })) : ""}</li>`,
      )
      .join("")}</ul>`;
  }
  body += `<p class="small muted">${esc(t("srv.srep.note"))}</p></div>`;
  return { title, body };
}

export function strategicReportPage(d: StrategicReportData, t: Translate) {
  const { title, body } = renderStrategicReport(d, t);
  return { title, page: printPage(title, body, t.locale) };
}
