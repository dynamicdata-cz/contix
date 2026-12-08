/* Hierarchie rizika v detailu (v1.166, ADR-253): úroveň řízení, nadřazené riziko, systémy řízení a podřízená rizika. */
import { Combobox } from "@/components/combobox";
import { RiskLevelBadge } from "@/components/risk";
import { SystemChips, TierBadge, systemShort } from "@/components/riskHierarchy";
import { ViewItem, ViewSection } from "@/components/detailView";
import { Field, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { POLICY_LABELS, RISK_SYSTEMS, RISK_TIERS, tierRank, type RiskDetail, type RiskSystem, type RiskTier } from "@contix/shared";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { Link } from "@tanstack/react-router";

export function HierarchyFields({
  riskId,
  companyId,
  tier,
  parentId,
  systems,
  onTier,
  onParent,
  onSystems,
}: {
  riskId: string | null;
  companyId: string | null;
  tier: RiskTier;
  parentId: string | null;
  systems: RiskSystem[];
  onTier: (v: RiskTier) => void;
  onParent: (v: string | null) => void;
  onSystems: (v: RiskSystem[]) => void;
}) {
  const t = useT();
  // kandidáti na nadřazené riziko: vyšší úroveň řízení, stejná společnost, ne riziko samo
  const cand = useQuery({ queryKey: ["risks", "parents"], queryFn: () => api.risks.list({ limit: 500 }), enabled: tier !== "strategic" });
  const options = (cand.data?.items ?? [])
    .filter((r) => r.id !== riskId && tierRank(r.tier) < tierRank(tier) && (!companyId || r.companyId === companyId))
    .map((r) => ({ id: r.id, label: `${r.code ? `${r.code} ` : ""}${r.name}`, group: t(`rsk.tier.${r.tier}`) }))
    .sort((a, b) => a.group.localeCompare(b.group) || a.label.localeCompare(b.label, "cs", { numeric: true }));
  return (
    <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50/60 p-3" data-testid="risk-hierarchy-fields">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("rsk.h.tier")}>
          <Select value={tier} onChange={(e) => onTier(e.target.value as RiskTier)} aria-label={t("rsk.h.tier")}>
            {RISK_TIERS.map((x) => (
              <option key={x} value={x}>
                {t(`rsk.tier.${x}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("rsk.h.parent")}>
          <Combobox
            value={parentId}
            onChange={onParent}
            options={options}
            loading={cand.isLoading}
            disabled={tier === "strategic"}
            emptyLabel={tier === "strategic" ? t("rsk.h.parentNoneStrategic") : t("rsk.h.parentNone")}
            ariaLabel={t("rsk.h.parent")}
          />
        </Field>
      </div>
      <Field label={t("rsk.h.systems")}>
        <div className="flex flex-wrap gap-1.5">
          {RISK_SYSTEMS.map((s) => {
            const on = systems.includes(s);
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                title={t.lbl(POLICY_LABELS.system[s])}
                onClick={() => onSystems(on ? systems.filter((x) => x !== s) : [...systems, s])}
                className={cn("rounded-full border px-2.5 py-0.5 text-xs", on ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-brand-300")}
              >
                {systemShort(s)}
              </button>
            );
          })}
        </div>
      </Field>
      <p className="text-xs text-slate-500">{t("rsk.h.fieldsHint")}</p>
    </div>
  );
}

export function HierarchyView({ d }: { d: RiskDetail }) {
  const t = useT();
  const parent = d.ancestors[d.ancestors.length - 1];
  return (
    <ViewSection title={t("rsk.h.section")} cols={1}>
      <ViewItem label={t("rsk.h.tier")}>
        <TierBadge tier={d.tier} />
      </ViewItem>
      <ViewItem label={t("rsk.h.parent")}>
        {parent ? (
          <Link to="/risks/$riskId" params={{ riskId: parent.id }} className="text-brand-700 hover:underline">
            {parent.code ? `${parent.code} ` : ""}
            {parent.name}
          </Link>
        ) : d.tier === "strategic" ? (
          t("rsk.h.parentNoneStrategic")
        ) : (
          <span className="text-amber-700">{t("rsk.h.parentMissing")}</span>
        )}
      </ViewItem>
      <ViewItem label={t("rsk.h.children")}>
        {d.children.length ? (
          <ul className="space-y-1" data-testid="risk-children">
            {d.children.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2">
                <Link to="/risks/$riskId" params={{ riskId: c.id }} className="min-w-0 truncate text-brand-700 hover:underline">
                  {c.code ? `${c.code} ` : ""}
                  {c.name}
                </Link>
                <RiskLevelBadge level={c.level} />
              </li>
            ))}
          </ul>
        ) : d.tier === "operational" ? (
          "—"
        ) : (
          <span className="text-slate-500">{t("rsk.h.noChildren")}</span>
        )}
        {d.tier !== "operational" && (
          <Link to="/risks/hierarchy" className="mt-1 inline-block text-xs text-brand-700 hover:underline">
            {t("rsk.h.openTree")}
          </Link>
        )}
      </ViewItem>
      {d.branch && d.branch.descendants > 0 && (
        <ViewItem label={t("rsk.under.branch")}>
          <span className={d.branch.underrated ? "text-amber-800" : "text-slate-600"} data-testid="risk-branch-summary">
            {d.branch.underrated && <AlertTriangle size={13} className="mr-1 inline align-[-2px]" aria-hidden />}
            {t(d.branch.underrated ? "rsk.under.detail" : "rsk.under.ok", { n: d.branch.descendants, level: t(`rsk.lvlShort.${d.branch.worst ?? "unassessed"}`) })}
          </span>
        </ViewItem>
      )}
      <ViewItem label={t("rsk.h.systems")}>{d.systems.length ? <SystemChips systems={d.systems} /> : null}</ViewItem>
    </ViewSection>
  );
}
