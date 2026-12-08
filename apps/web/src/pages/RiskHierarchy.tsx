/* Hierarchie rizik (v1.166, ADR-253): strom od strategických rizik dolů, souhrn zdola nahoru. */
import { useRiskNav } from "@/components/riskNav";
import { FrameworkBadge } from "@/components/frameworkBadge";
import { RiskSchema, RiskTree, systemShort } from "@/components/riskHierarchy";
import { Card, EmptyState, ErrorBox, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useUrlParam } from "@/lib/urlState";
import { cn } from "@/lib/utils";
import { POLICY_LABELS, RISK_SYSTEMS, RISK_TIERS, type RiskSystem } from "@contix/shared";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

export function RiskHierarchyPage() {
  const t = useT();
  const riskNav = useRiskNav();
  const [system, setSystem] = useUrlParam<RiskSystem | "">("system", "");
  const [view, setView] = useUrlParam<"schema" | "list">("view", "schema");
  const q = useQuery({ queryKey: ["risks", "hierarchy", system], queryFn: () => api.risks.hierarchy(system || undefined) });
  const d = q.data;
  return (
    <>
      <PageHeader nav={riskNav} badge={<FrameworkBadge />} title={t("rsk.h.title")} subtitle={t("rsk.h.subtitle")} />
      <ErrorBox error={q.error} />
      <div className="mb-4 grid gap-3 sm:grid-cols-4" data-testid="risk-hierarchy-tiers">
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
      <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 text-xs" role="group" aria-label={t("rsk.h.view")} data-testid="risk-hierarchy-view">
        {(["schema", "list"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn("px-3 py-1", view === v ? "bg-brand-600 text-white" : "bg-white text-slate-700 hover:bg-slate-50")}>
            {t(`rsk.h.view.${v}`)}
          </button>
        ))}
      </div>
      </div>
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
        d && (view === "schema" ? <RiskSchema roots={d.roots} /> : <RiskTree key={system} roots={d.roots} />)
      )}
      <p className="mt-4 text-xs text-slate-500">{t("rsk.h.note")}</p>
    </>
  );
}
