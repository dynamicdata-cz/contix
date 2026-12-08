/* Hierarchie rizik (v1.166, ADR-253): štítky úrovně řízení a systémů řízení, cesta k předkům,
 * souhrnný pruh úrovní ve větvi a strom od strategických rizik dolů se souhrnem zdola nahoru. */
import { RiskLevelBadge, RISK_COLOR } from "@/components/risk";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { POLICY_LABELS, RISK_LEVELS, type LevelCounts, type RiskRefDto, type RiskSystem, type RiskTier, type RiskTreeNode } from "@contix/shared";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, CornerDownRight } from "lucide-react";
import { useState } from "react";

const TIER_STYLE: Record<RiskTier, string> = {
  strategic: "bg-violet-600 text-white",
  area: "bg-sky-100 text-sky-800 ring-1 ring-inset ring-sky-200",
  operational: "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200",
};

export function TierBadge({ tier }: { tier: RiskTier }) {
  const t = useT();
  return <span className={cn("inline-flex items-center whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide", TIER_STYLE[tier])}>{t(`rsk.tier.${tier}`)}</span>;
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
          <Link to="/risks/$riskId" params={{ riskId: n.id }} className={cn("min-w-0 [overflow-wrap:anywhere] hover:text-brand-700 hover:underline", n.tier === "strategic" ? "text-base font-semibold" : "text-sm font-medium")}>
            {n.code && <span className="mr-1 font-mono text-xs text-slate-500">{n.code}</span>}
            {n.name}
          </Link>
          <SystemChips systems={n.systems} />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            {t("rsk.h.own")} <RiskLevelBadge level={n.level} />
          </span>
          {hasKids && (
            <>
              <span className="inline-flex items-center gap-1.5" data-testid="risk-node-worst">
                {t("rsk.h.branchWorst")} <RiskLevelBadge level={r.worst} />
              </span>
              <span>{t("rsk.h.below", { n: r.descendants })}</span>
              <RollupBar counts={r.counts} />
            </>
          )}
          {r.untreated > 0 && (
            <span className="rounded bg-red-50 px-1.5 py-px font-medium text-red-700" title={t("rsk.h.untreatedHint")}>
              {t("rsk.h.untreated", { n: r.untreated })}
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
