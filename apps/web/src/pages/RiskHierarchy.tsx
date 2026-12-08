/* Hierarchie rizik (v1.166, ADR-253): strom od strategických rizik dolů, souhrn zdola nahoru. */
import { useRiskNav } from "@/components/riskNav";
import { FrameworkBadge } from "@/components/frameworkBadge";
import { KriContext, RiskSchema, RiskTree, SimContext, systemShort } from "@/components/riskHierarchy";
import { RiskLevelBadge } from "@/components/risk";
import { Button, Card, EmptyState, ErrorBox, Modal, PageHeader } from "@/components/ui";
import { api, withCompany } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useUrlParam } from "@/lib/urlState";
import { cn } from "@/lib/utils";
import { POLICY_LABELS, RISK_LEVELS, RISK_SYSTEMS, RISK_TIERS, flattenTree, simulateTree, treeDiff, type RiskLevel, type RiskSystem, type RiskTreeNode, type WhatIfOverrides } from "@contix/shared";
import { FileText, FlaskConical } from "lucide-react";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

export function RiskHierarchyPage() {
  const t = useT();
  const riskNav = useRiskNav();
  const [system, setSystem] = useUrlParam<RiskSystem | "">("system", "");
  const [view, setView] = useUrlParam<"schema" | "list">("view", "schema");
  const q = useQuery({ queryKey: ["risks", "hierarchy", system], queryFn: () => api.risks.hierarchy(system || undefined) });
  const d = q.data;
  // simulace „co kdyby“ (v1.168) – jen v prohlížeči, nic se neukládá
  const [simOn, setSimOn] = useState(false);
  const [overrides, setOverrides] = useState<WhatIfOverrides>({});
  const [pick, setPick] = useState<RiskTreeNode | null>(null);
  const simRoots = useMemo(() => (d && simOn ? simulateTree(flattenTree(d.roots), overrides) : null), [d, simOn, overrides]);
  const diff = useMemo(() => (d && simRoots ? treeDiff(d.roots, simRoots) : new Map()), [d, simRoots]);
  const shown = simRoots ?? d?.roots ?? [];
  const byId = useMemo(() => new Map(d ? flattenTree(d.roots).map((x) => [x.id, x]) : []), [d]);
  const countUnder = (ns: RiskTreeNode[]): number => ns.reduce((s, n) => s + (n.underrated ? 1 : 0) + countUnder(n.children), 0);
  const underrated = d ? countUnder(shown) : null; // v simulaci se přepočítá
  const strategicChanges = [...diff.entries()].filter(([id, ch]) => byId.get(id)?.tier === "strategic" && ch.worst[0] !== ch.worst[1]);
  return (
    <>
      <PageHeader
        nav={riskNav}
        badge={<FrameworkBadge />}
        title={t("rsk.h.title")}
        subtitle={t("rsk.h.subtitle")}
        actions={
          <div className="flex flex-wrap gap-2" data-testid="risk-strategic-report">
            <a href={withCompany("/api/risks/strategic-report/html")} target="_blank" rel="noopener">
              <Button variant="secondary">
                <FileText size={15} className="mr-1" />
                {t("rsk.h.report")}
              </Button>
            </a>
            <a href={withCompany("/api/risks/strategic-report/docx")}>
              <Button variant="secondary">{t("rsk.h.reportWord")}</Button>
            </a>
            {d?.pdfAvailable && (
              <a href={withCompany("/api/risks/strategic-report/pdf")}>
                <Button variant="secondary">PDF</Button>
              </a>
            )}
          </div>
        }
      />
      <ErrorBox error={q.error} />
      <div className="mb-4 grid gap-3 sm:grid-cols-5" data-testid="risk-hierarchy-tiers">
        {RISK_TIERS.map((tier) => (
          <Card key={tier} className="px-4 py-3">
            <div className="text-xs text-slate-500">{t(`rsk.tier.${tier}`)}</div>
            <div className="text-2xl font-semibold tabular-nums">{d?.tiers[tier] ?? "—"}</div>
          </Card>
        ))}
        <Card className="px-4 py-3">
          <div className="text-xs text-slate-500">{t("rsk.h.unlinked")}</div>
          <div className={cn("text-2xl font-semibold tabular-nums", d?.unlinked ? "text-amber-700" : "")}>{d?.unlinked ?? "—"}</div>
        </Card>
        <Card className="px-4 py-3" data-testid="risk-hierarchy-underrated">
          <div className="text-xs text-slate-500" title={t("rsk.under.hint")}>{t("rsk.under.count")}</div>
          <div className={cn("text-2xl font-semibold tabular-nums", underrated ? "text-amber-700" : "")}>{underrated ?? "—"}</div>
        </Card>
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-1.5 text-xs" data-testid="risk-hierarchy-systems">
        <span className="mr-1 text-slate-500">{t("rsk.h.system")}</span>
        {(["", ...RISK_SYSTEMS] as const).map((s) => (
          <button
            key={s || "all"}
            type="button"
            onClick={() => setSystem(s)}
            title={s ? t.lbl(POLICY_LABELS.system[s]) : undefined}
            className={cn("rounded-full border px-2.5 py-0.5", system === s ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-brand-300")}
          >
            {s ? systemShort(s) : t("rsk.h.allSystems")}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
      <Button variant={simOn ? "primary" : "secondary"} onClick={() => (setSimOn(!simOn), setOverrides({}))} data-testid="risk-sim-toggle">
        <FlaskConical size={14} /> {simOn ? t("rsk.sim.end") : t("rsk.sim.start")}
      </Button>
      <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 text-xs" role="group" aria-label={t("rsk.h.view")} data-testid="risk-hierarchy-view">
        {(["schema", "list"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn("px-3 py-1", view === v ? "bg-brand-600 text-white" : "bg-white text-slate-700 hover:bg-slate-50")}>
            {t(`rsk.h.view.${v}`)}
          </button>
        ))}
      </div>
      </div>
      </div>
      {simOn && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="risk-sim-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b>{t("rsk.sim.title")}</b>
            {Object.keys(overrides).length > 0 && (
              <button type="button" className="text-xs underline" onClick={() => setOverrides({})}>
                {t("rsk.sim.reset")}
              </button>
            )}
          </div>
          {!Object.keys(overrides).length ? (
            <p className="mt-1 text-xs">{t("rsk.sim.intro")}</p>
          ) : (
            <ul className="mt-2 space-y-1 text-xs">
              {Object.entries(overrides).map(([id, o]) => {
                const x = byId.get(id);
                return (
                  <li key={id} className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{x?.code ? `${x.code} ` : ""}{x?.name}</span>
                    <RiskLevelBadge level={x?.level ?? null} /> → <RiskLevelBadge level={o.level} />
                    <button type="button" className="underline" onClick={() => setOverrides(({ [id]: _, ...rest }) => rest)}>
                      {t("rsk.sim.undo")}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {Object.keys(overrides).length > 0 && (
            <p className="mt-2 text-xs" data-testid="risk-sim-result">
              {strategicChanges.length ? t("rsk.sim.strategicChanged", { n: strategicChanges.length }) : t("rsk.sim.strategicSame")}
            </p>
          )}
        </div>
      )}
      {d && !d.roots.length ? (
        <Card>
          <EmptyState>
            {t("rsk.h.empty")}{" "}
            <Link to="/risks/new" className="text-brand-700 hover:underline">
              {t("rsk.h.create")}
            </Link>
          </EmptyState>
        </Card>
      ) : (
        d && (
          <SimContext.Provider value={simOn ? { diff, onPick: setPick } : null}>
            <KriContext.Provider value={d.kri ?? {}}>{view === "schema" ? <RiskSchema roots={shown} /> : <RiskTree key={system} roots={shown} />}</KriContext.Provider>
          </SimContext.Provider>
        )
      )}
      <p className="mt-4 text-xs text-slate-500">{t("rsk.h.note")}</p>
      {pick && (
        <Modal open onClose={() => setPick(null)} title={t("rsk.sim.pickTitle", { name: `${pick.code ? `${pick.code} ` : ""}${pick.name}` })}>
          <div className="space-y-3 text-sm" data-testid="risk-sim-pick">
            <p className="text-slate-600">
              {t("rsk.sim.current")} <RiskLevelBadge level={byId.get(pick.id)?.level ?? null} />
            </p>
            <div className="flex flex-wrap gap-2">
              {([...RISK_LEVELS, null] as (RiskLevel | null)[]).map((l) => (
                <Button key={l ?? "none"} variant="secondary" onClick={() => (setOverrides((o) => ({ ...o, [pick.id]: { level: l } })), setPick(null))}>
                  {l ? t(`rsk.lvlShort.${l}`) : t("rsk.lvlShort.unassessed")}
                </Button>
              ))}
            </div>
            {byId.get(pick.id)?.residualLevel && (
              <Button onClick={() => (setOverrides((o) => ({ ...o, [pick.id]: { level: byId.get(pick.id)!.residualLevel } })), setPick(null))} data-testid="risk-sim-residual">
                {t("rsk.sim.residual", { level: t(`rsk.lvlShort.${byId.get(pick.id)!.residualLevel!}`) })}
              </Button>
            )}
            <p className="text-xs text-slate-500">{t("rsk.sim.pickHint")}</p>
          </div>
        </Modal>
      )}
    </>
  );
}
