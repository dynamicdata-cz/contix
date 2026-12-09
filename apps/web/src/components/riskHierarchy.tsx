/* Hierarchie rizik (v1.166, ADR-253): štítky úrovně řízení a systémů řízení, cesta k předkům,
 * souhrnný pruh úrovní ve větvi a strom od strategických rizik dolů se souhrnem zdola nahoru. */
import { Term } from "@/components/term";
import { RiskLevelBadge, RISK_COLOR } from "@/components/risk";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { POLICY_LABELS, RISK_LEVELS, type LevelCounts, type RiskLevel, type RiskRefDto, type RiskSystem, type RiskTier, type RiskTreeNode, type RiskKriStatus } from "@contix/shared";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, ChevronDown, ChevronRight, CornerDownRight } from "lucide-react";
import { createContext, useContext, useState, type ReactNode } from "react";

/* ---------- Simulace „co kdyby“ (v1.168): v režimu simulace se uzly neotevírají, ale vyberou ke změně ---------- */
export type SimDiff = Map<string, { level: [RiskLevel | null, RiskLevel | null]; worst: [RiskLevel | null, RiskLevel | null] }>;
export const SimContext = createContext<{ diff: SimDiff; onPick: (n: RiskTreeNode) => void } | null>(null);

/* ---------- Stav ukazatelů rizika (KRI, v1.170) podle id rizika ---------- */
export const KriContext = createContext<Record<string, RiskKriStatus>>({});
const KRI_CHIP: Partial<Record<RiskKriStatus, string>> = { warn: "bg-amber-100 text-amber-900", alert: "bg-red-100 text-red-800", stale: "bg-slate-200 text-slate-700" };

/** Štítek KRI u rizika – jen varování, překročení a neaktuální měření. */
export function KriChip({ id }: { id: string }) {
  const t = useT();
  const s = useContext(KriContext)[id];
  if (!s || !KRI_CHIP[s]) return null;
  return (
    <span className={cn("inline-flex items-center rounded px-1.5 py-px text-[11px] font-medium", KRI_CHIP[s])} title={t("rsk.kri.chipHint")} data-testid="risk-kri-chip">
      KRI: {t(`rsk.kri.st.${s}`)}
    </span>
  );
}

/** Odkaz na detail rizika, v simulaci tlačítko pro výběr rizika. */
function NodeLink({ n, className, children, testId, title }: { n: RiskTreeNode; className?: string; children: ReactNode; testId?: string; title?: string }) {
  const sim = useContext(SimContext);
  const changed = sim?.diff.get(n.id);
  const cls = cn(className, changed && "ring-2 ring-amber-400 ring-offset-1");
  return sim ? (
    <button type="button" onClick={() => sim.onPick(n)} className={cls} data-testid={testId} title={title}>
      {children}
    </button>
  ) : (
    <Link to="/risks/$riskId" params={{ riskId: n.id }} className={cls} data-testid={testId} title={title}>
      {children}
    </Link>
  );
}

/** Změna nejhorší úrovně větve v simulaci: „vysoké → střední“. */
function SimChange({ n }: { n: RiskTreeNode }) {
  const t = useT();
  const ch = useContext(SimContext)?.diff.get(n.id);
  if (!ch || ch.worst[0] === ch.worst[1]) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-px text-[11px] text-amber-800" data-testid="sim-change">
      {t("rsk.sim.was")} {t(`rsk.lvlShort.${ch.worst[0] ?? "unassessed"}`)} → <b>{t(`rsk.lvlShort.${ch.worst[1] ?? "unassessed"}`)}</b>
    </span>
  );
}

/** Upozornění: hodnoceno níž, než ukazuje větev (návrh z větve). */
export function UnderratedChip({ worst }: { worst: RiskLevel | null }) {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-px text-[11px] font-medium text-amber-900" title={`${t("rsk.under.hint")} ${t("gl.branchSuggestion.d")}`} data-testid="risk-underrated">
      <AlertTriangle size={11} aria-hidden /> {t("rsk.under.chip", { level: t(`rsk.lvlShort.${worst ?? "unassessed"}`) })}
    </span>
  );
}

const TIER_STYLE: Record<RiskTier, string> = {
  strategic: "bg-violet-600 text-white",
  area: "bg-sky-100 text-sky-800 ring-1 ring-inset ring-sky-200",
  operational: "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200",
};

export function TierBadge({ tier }: { tier: RiskTier }) {
  const t = useT();
  return (
    <span className={cn("inline-flex cursor-help items-center whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide", TIER_STYLE[tier])} title={t.dyn(`gl.${tier}.d`, "")}>
      {t(`rsk.tier.${tier}`)}
    </span>
  );
}

/** Zkratka systému řízení z názvu (ISO 9001…), jinak krátký název. */
export function systemShort(s: RiskSystem) {
  const m = POLICY_LABELS.system[s].match(/\((ISO [0-9]+|GDPR)\)/);
  return m ? m[1]! : s === "isms" ? "ISMS / KB" : POLICY_LABELS.system[s];
}

export function SystemChips({ systems }: { systems: RiskSystem[] }) {
  const t = useT();
  if (!systems.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {systems.map((s) => (
        <span key={s} className="rounded border border-slate-200 bg-white px-1.5 py-px text-[11px] text-slate-600" title={t.lbl(POLICY_LABELS.system[s])}>
          {systemShort(s)}
        </span>
      ))}
    </span>
  );
}

/** Cesta od nejvyššího předka: Strategické › Oblastní › (toto riziko). */
export function HierarchyPath({ ancestors }: { ancestors: RiskRefDto[] }) {
  if (!ancestors.length) return null;
  return (
    <nav className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500" data-testid="risk-path">
      {ancestors.map((a) => (
        <span key={a.id} className="inline-flex items-center gap-1.5">
          <TierBadge tier={a.tier} />
          <Link to="/risks/$riskId" params={{ riskId: a.id }} className="text-brand-700 hover:underline">
            {a.code ? `${a.code} ` : ""}
            {a.name}
          </Link>
          <ChevronRight size={12} className="text-slate-400" />
        </span>
      ))}
    </nav>
  );
}

const ORDER = [...RISK_LEVELS].reverse() as (keyof LevelCounts)[];

/** Pruh úrovní rizik ve větvi (kritické → nízké → nehodnocené), počty vždy čísly. */
export function RollupBar({ counts, className }: { counts: LevelCounts; className?: string }) {
  const t = useT();
  const keys = [...ORDER, "unassessed"] as (keyof LevelCounts)[];
  const total = keys.reduce((s, k) => s + counts[k], 0);
  if (!total) return null;
  return (
    <div className={cn("flex items-center gap-2", className)} data-testid="risk-rollup-bar">
      <div className="flex h-2.5 w-40 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={keys.filter((k) => counts[k]).map((k) => `${t(`rsk.lvlShort.${k}`)} ${counts[k]}`).join(", ")}>
        {keys.map((k) => (counts[k] ? <span key={k} style={{ width: `${(counts[k] / total) * 100}%`, background: RISK_COLOR[k] }} /> : null))}
      </div>
      <span className="flex gap-2 text-[11px] tabular-nums text-slate-600">
        {keys
          .filter((k) => counts[k])
          .map((k) => (
            <span key={k} className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-sm" style={{ background: RISK_COLOR[k] }} aria-hidden />
              {counts[k]}
            </span>
          ))}
      </span>
    </div>
  );
}

function NodeCard({ n, open, onToggle }: { n: RiskTreeNode; open: boolean; onToggle: () => void }) {
  const t = useT();
  const r = n.rollup;
  const hasKids = n.children.length > 0;
  return (
    <div
      className={cn("relative flex gap-3 rounded-lg border bg-white py-2.5 pl-4 pr-3 shadow-sm", n.tier === "strategic" ? "border-violet-200" : "border-slate-200")}
      data-testid={`risk-node-${n.code ?? n.id}`}
    >
      <span className="absolute inset-y-0 left-0 w-1.5 rounded-l-lg" style={{ background: RISK_COLOR[r.worst ?? "unassessed"] }} aria-hidden />
      <button
        type="button"
        onClick={onToggle}
        disabled={!hasKids}
        className={cn("mt-0.5 h-5 w-5 shrink-0 rounded text-slate-500", hasKids ? "hover:bg-slate-100" : "invisible")}
        aria-label={open ? t("rsk.h.collapse") : t("rsk.h.expand")}
        aria-expanded={hasKids ? open : undefined}
      >
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
      </button>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <TierBadge tier={n.tier} />
          <NodeLink n={n} className={cn("min-w-0 text-left [overflow-wrap:anywhere] hover:text-brand-700 hover:underline", n.tier === "strategic" ? "text-base font-semibold" : "text-sm font-medium")}>
            {n.code && <span className="mr-1 font-mono text-xs text-slate-500">{n.code}</span>}
            {n.name}
          </NodeLink>
          <SystemChips systems={n.systems} />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            {t("rsk.h.own")} <RiskLevelBadge level={n.level} />
          </span>
          {hasKids && (
            <>
              <span className="inline-flex items-center gap-1.5" data-testid="risk-node-worst">
                <Term k="branch">{t("rsk.h.branchWorst")}</Term> <RiskLevelBadge level={r.worst} />
              </span>
              <span>{t("rsk.h.below", { n: r.descendants })}</span>
              <RollupBar counts={r.counts} />
            </>
          )}
          {n.underrated && <UnderratedChip worst={r.childWorst} />}
          <KriChip id={n.id} />
          <SimChange n={n} />
          {r.untreated > 0 && (
            <span className="rounded bg-red-50 px-1.5 py-px font-medium text-red-700" title={t("rsk.h.untreatedHint")}>
              {t("rsk.h.untreated", { n: r.untreated })}
            </span>
          )}
          {r.quantified > 0 && (
            <span>
              {t("rsk.h.aleBranch")}: <span className="tabular-nums text-slate-700">{fmtCzk(r.ale)}</span>
            </span>
          )}
          {n.ownerPositionName && <span className="text-slate-400">{n.ownerPositionName}</span>}
        </div>
      </div>
    </div>
  );
}

function Branch({ n, expanded, toggle, child }: { n: RiskTreeNode; expanded: Set<string>; toggle: (id: string) => void; child?: boolean }) {
  const open = expanded.has(n.id);
  return (
    <li className={child ? "relative" : undefined}>
      {child && <CornerDownRight size={14} className="absolute -left-[1.4rem] top-3 text-slate-300" aria-hidden />}
      <NodeCard n={n} open={open} onToggle={() => toggle(n.id)} />
      {open && n.children.length > 0 && (
        <ul className="ml-5 mt-2 space-y-2 border-l-2 border-slate-200 pl-5">
          {n.children.map((c) => (
            <Branch key={c.id} n={c} expanded={expanded} toggle={toggle} child />
          ))}
        </ul>
      )}
    </li>
  );
}

const ids = (ns: RiskTreeNode[], maxDepth: number): string[] => ns.flatMap((n) => (n.depth < maxDepth && n.children.length ? [n.id, ...ids(n.children, maxDepth)] : []));

/** Strom rizik: výchozí rozbalení strategických a oblastních, tlačítka rozbalit / sbalit vše. */
export function RiskTree({ roots }: { roots: RiskTreeNode[] }) {
  const t = useT();
  const [expanded, setExpanded] = useState(() => new Set(ids(roots, 2)));
  const toggle = (id: string) =>
    setExpanded((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  return (
    <div className="space-y-3">
      <div className="flex gap-3 text-xs">
        <button type="button" className="text-brand-700 hover:underline" onClick={() => setExpanded(new Set(ids(roots, 99)))}>
          {t("rsk.h.expandAll")}
        </button>
        <button type="button" className="text-brand-700 hover:underline" onClick={() => setExpanded(new Set())}>
          {t("rsk.h.collapseAll")}
        </button>
      </div>
      <ul className="space-y-3" data-testid="risk-tree">
        {roots.map((n) => (
          <Branch key={n.id} n={n} expanded={expanded} toggle={toggle} />
        ))}
      </ul>
    </div>
  );
}

/* ---------- Schéma (organigram): strategická nahoře, oblasti pod nimi, provozní rizika jako sloupec dlaždic ---------- */

const fmtCzk = (n: number) => `${Math.round(n).toLocaleString("cs-CZ")} Kč`;

/** Pruh úrovní větve bez popisků – do schématu. */
function MiniBar({ counts }: { counts: LevelCounts }) {
  const keys = [...ORDER, "unassessed"] as (keyof LevelCounts)[];
  const total = keys.reduce((s, k) => s + counts[k], 0);
  if (!total) return null;
  return (
    <div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
      {keys.map((k) => (counts[k] ? <span key={k} style={{ width: `${(counts[k] / total) * 100}%`, background: RISK_COLOR[k] }} /> : null))}
    </div>
  );
}

function SchemaBox({ n }: { n: RiskTreeNode }) {
  const t = useT();
  const sim = useContext(SimContext);
  const kri = useContext(KriContext);
  const r = n.rollup;
  const strategic = n.tier === "strategic";
  return (
    <NodeLink
      n={n}
      className={cn(
        "group relative block overflow-hidden rounded-xl border bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md",
        strategic ? "w-64 border-violet-200" : "w-56 border-slate-200",
      )}
      testId={`risk-box-${n.code ?? n.id}`}
      title={n.name}
    >
      <span className="block h-1.5" style={{ background: RISK_COLOR[r.worst ?? "unassessed"] }} aria-hidden />
      <div className="space-y-1 px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <TierBadge tier={n.tier} />
          {n.code && <span className="truncate font-mono text-[11px] text-slate-500">{n.code}</span>}
        </div>
        <div className={cn("line-clamp-2 [overflow-wrap:anywhere] group-hover:text-brand-700", strategic ? "text-sm font-semibold" : "text-[13px] font-medium")}>{n.name}</div>
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
          <RiskLevelBadge level={n.level} />
          {n.children.length > 0 && (
            <span className="inline-flex items-center gap-1" title={t("rsk.h.branchWorst")}>
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: RISK_COLOR[r.worst ?? "unassessed"] }} aria-hidden />
              {t("rsk.h.below", { n: r.descendants })}
            </span>
          )}
        </div>
        {n.children.length > 0 && <MiniBar counts={r.counts} />}
        {(r.untreated > 0 || r.quantified > 0) && (
          <div className="flex flex-wrap gap-x-2 text-[11px]">
            {r.untreated > 0 && <span className="font-medium text-red-700">{t("rsk.h.untreated", { n: r.untreated })}</span>}
            {r.quantified > 0 && <span className="text-slate-500">ALE {fmtCzk(r.ale)}</span>}
          </div>
        )}
        {(n.underrated || sim?.diff.get(n.id) || kri[n.id] === "warn" || kri[n.id] === "alert" || kri[n.id] === "stale") && (
          <div className="flex flex-wrap gap-1">
            {n.underrated && <UnderratedChip worst={r.childWorst} />}
            <KriChip id={n.id} />
            <SimChange n={n} />
          </div>
        )}
      </div>
    </NodeLink>
  );
}

/** Listové riziko pod oblastí – kompaktní dlaždice ve sloupci. */
function LeafTile({ n }: { n: RiskTreeNode }) {
  return (
    <NodeLink
      n={n}
      className="flex w-56 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs shadow-sm hover:border-brand-300"
      title={n.name}
      testId={`risk-box-${n.code ?? n.id}`}
    >
      <span className="h-6 w-1.5 shrink-0 rounded-full" style={{ background: RISK_COLOR[n.level ?? "unassessed"] }} aria-hidden />
      <span className="min-w-0 flex-1">
        {n.code && <span className="mr-1 font-mono text-[10px] text-slate-500">{n.code}</span>}
        <span className="line-clamp-2 [overflow-wrap:anywhere]">{n.name}</span>
      </span>
    </NodeLink>
  );
}

function SchemaNode({ n }: { n: RiskTreeNode }) {
  const leaves = n.children.length > 0 && n.children.every((c) => !c.children.length);
  return (
    <li>
      <SchemaBox n={n} />
      {n.children.length > 0 &&
        (leaves ? (
          // samá listová rizika → jeden sloupec dlaždic (šetří šířku schématu)
          <ul className="rh-leaves">
            <li>
              <div className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-slate-300/80 bg-slate-50/70 p-2">
                {n.children.map((c) => (
                  <LeafTile key={c.id} n={c} />
                ))}
              </div>
            </li>
          </ul>
        ) : (
          <ul>
            {n.children.map((c) => (
              <SchemaNode key={c.id} n={c} />
            ))}
          </ul>
        ))}
    </li>
  );
}

const SCHEMA_CSS = `
.rh-tree ul{position:relative;display:flex;justify-content:center;padding-top:22px;margin:0}
.rh-tree>ul{padding-top:0}
.rh-tree li{list-style:none;position:relative;display:flex;flex-direction:column;align-items:center;padding:22px 8px 0}
.rh-tree>ul>li{padding-top:0}
.rh-tree li::before,.rh-tree li::after{content:"";position:absolute;top:0;right:50%;width:50%;height:22px;border-top:2px solid var(--rh-line)}
.rh-tree li::after{right:auto;left:50%;border-left:2px solid var(--rh-line)}
.rh-tree li:only-child::before,.rh-tree li:only-child::after{border-top:0}
.rh-tree li:only-child::before{display:none}
.rh-tree li:first-child::before,.rh-tree li:last-child::after{border-top:0}
.rh-tree li:first-child:not(:only-child)::after{border-radius:8px 0 0 0}
.rh-tree li:last-child:not(:only-child)::before{border-right:2px solid var(--rh-line);border-radius:0 8px 0 0}
.rh-tree ul ul::before{content:"";position:absolute;top:0;left:50%;height:22px;border-left:2px solid var(--rh-line)}
.rh-tree>ul>li::before,.rh-tree>ul>li::after{display:none}
`;

/** Schéma hierarchie jako organigram: každé strategické riziko je samostatný strom, oblasti vedle sebe. */
export function RiskSchema({ roots }: { roots: RiskTreeNode[] }) {
  const t = useT();
  return (
    <>
    <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500" data-testid="risk-schema-legend">
      <span>{t("rsk.h.legend")}</span>
      {([...ORDER, "unassessed"] as (keyof LevelCounts)[]).map((k) => (
        <span key={k} className="inline-flex items-center gap-1">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: RISK_COLOR[k] }} aria-hidden />
          {t(`rsk.lvlShort.${k}`)}
        </span>
      ))}
    </div>
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-gradient-to-b from-slate-50 to-white p-6" data-testid="risk-schema" style={{ ["--rh-line" as string]: "rgb(148 163 184 / 0.7)" }}>
      <style>{SCHEMA_CSS}</style>
      <div className="flex min-w-max flex-col items-center gap-10">
        {roots.map((n) => (
          <div key={n.id} className="rh-tree">
            <ul>
              <SchemaNode n={n} />
            </ul>
          </div>
        ))}
      </div>
    </div>
    </>
  );
}
