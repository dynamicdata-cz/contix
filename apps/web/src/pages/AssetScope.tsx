import { assetsNav } from "@/components/moduleNav";
/** Stanovený rozsah řízení kybernetické bezpečnosti (§ 12 zákona č. 264/2025 Sb., v1.138, ADR-227). */
import { FrameworkBadge } from "@/components/frameworkBadge";
import { SCOPE_TONE, SUPPORT_SCOPE_TONE } from "@/components/assetScope";
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Kpi, PageHeader, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { fmtDate } from "@/lib/utils";
import { LABELS, SCOPE_STATES, type ScopeState } from "@contix/shared";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { FileDown, Printer } from "lucide-react";
import { useState } from "react";

export function AssetScopePage() {
  const t = useT();
  const q = useQuery({ queryKey: ["assets", "scope"], queryFn: api.assets.scope });
  const [state, setState] = useState<"" | ScopeState>("");
  const d = q.data;
  const primary = d?.primary.filter((p) => !state || p.scopeState === state) ?? [];
  return (
    <>
      <PageHeader nav={assetsNav(t)}
        badge={<FrameworkBadge />}
        title={t("scope.title")}
        subtitle={t("scope.subtitle")}
        actions={
          <div className="flex gap-2">
            <a href={api.assets.scopeUrl("html")} target="_blank" rel="noreferrer">
              <Button variant="secondary">
                <Printer size={15} /> {t("scope.print")}
              </Button>
            </a>
            <a href={api.assets.scopeUrl("docx")}>
              <Button variant="secondary">
                <FileDown size={15} /> Word
              </Button>
            </a>
          </div>
        }
      />
      <ErrorBox error={q.error} />
      {d && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="scope-kpis">
            <Kpi label={t("scope.kpi.total")} value={d.counts.totalInScope} />
            <Kpi label={t("scope.kpi.primaryIn")} value={d.counts.primaryInScope} tone="green" />
            <Kpi label={t("scope.kpi.unassessed")} value={d.counts.primaryUnassessed} tone={d.counts.primaryUnassessed ? "amber" : "slate"} />
            <Kpi label={t("scope.kpi.excluded")} value={d.counts.primaryExcluded} />
          </div>

          <Card className="mb-6" data-testid="scope-gaps">
            <CardHeader title={t("scope.gaps")} subtitle={d.lastReviewedAt ? t("scope.lastReview", { d: fmtDate(d.lastReviewedAt) }) : t("scope.neverReviewed")} />
            {d.gaps.length === 0 ? (
              <EmptyState>{t("scope.noGaps")}</EmptyState>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {d.gaps.map((g) => (
                  <li key={g.kind} className="flex items-baseline gap-3 px-4 py-2.5">
                    <Badge tone={g.kind === "excluded_no_reason" || g.kind === "unassessed" ? "amber" : "blue"}>{g.kind === "review_due" ? "!" : g.n}</Badge>
                    <span>{t(`scope.gap.${g.kind}`)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="mb-6 overflow-hidden" data-testid="scope-primary">
            <CardHeader
              title={t("scope.primary")}
              subtitle={t("scope.primarySub")}
              action={
                <Select className="w-56" value={state} onChange={(e) => setState(e.target.value as "" | ScopeState)} aria-label={t("scope.state")}>
                  <option value="">{t("scope.allStates")}</option>
                  {SCOPE_STATES.map((s) => (
                    <option key={s} value={s}>
                      {t(`scope.s.${s}`)}
                    </option>
                  ))}
                </Select>
              }
            />
            {primary.length === 0 ? (
              <EmptyState>{t("scope.noPrimary")}</EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2">{t("scope.col.asset")}</th>
                      <th className="px-3 py-2">{t("scope.state")}</th>
                      <th className="px-3 py-2">{t("scope.col.supporting")}</th>
                      <th className="px-3 py-2">{t("scope.reason")}</th>
                      <th className="px-3 py-2">{t("scope.col.reviewed")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {primary.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-2">
                          <Link to="/assets/$assetId" params={{ assetId: p.id }} className="font-medium text-brand-700 hover:underline">
                            {p.name}
                          </Link>
                          <div className="text-xs text-slate-500">{t.lbl(LABELS.assetType[p.assetType as keyof typeof LABELS.assetType] ?? p.assetType)}</div>
                        </td>
                        <td className="px-3 py-2">
                          <Badge tone={SCOPE_TONE[p.scopeState]}>{t(`scope.s.${p.scopeState}`)}</Badge>
                        </td>
                        <td className="px-3 py-2 tabular-nums">{p.scopeState === "excluded" ? "—" : p.supportingCount}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{p.scopeReason ?? "—"}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{p.scopeReviewedAt ? fmtDate(p.scopeReviewedAt) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="mb-6 overflow-hidden" data-testid="scope-supporting">
            <CardHeader title={t("scope.supporting")} subtitle={t("scope.supportingSub")} />
            {d.supporting.length === 0 ? (
              <EmptyState>{t("scope.noSupporting")}</EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2">{t("scope.col.asset")}</th>
                      <th className="px-3 py-2">{t("scope.state")}</th>
                      <th className="px-3 py-2">{t("scope.col.supports")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {d.supporting.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-2">
                          <Link to="/assets/$assetId" params={{ assetId: s.id }} className="font-medium text-brand-700 hover:underline">
                            {s.name}
                          </Link>
                        </td>
                        <td className="px-3 py-2">
                          <Badge tone={SUPPORT_SCOPE_TONE[s.state]}>{t(`scope.ss.${s.state}`)}</Badge>
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-600">{s.primaries.join(", ") || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </>
  );
}
