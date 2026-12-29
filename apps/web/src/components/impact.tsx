/**
 * Dosah výpadku (v1.230, ADR-302): co se zastaví, když vypadne aktivum nebo dodavatel – zasažená aktiva,
 * procesy s RTO, časová osa překročení RTO a pokrytí plánem kontinuity.
 */
import { Badge, Card, CardHeader, ErrorBox } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { ImpactDto, ImpactSeverity } from "@contix/shared";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, Clock, ShieldCheck } from "lucide-react";

const TONE: Record<ImpactSeverity, "red" | "amber" | "slate" | "green"> = { critical: "red", high: "amber", medium: "slate", low: "green" };

/** „Po 4 hodinách“ / „Po 2 dnech“ (6. pád). */
const hours = (t: ReturnType<typeof useT>, h: number) => (h < 24 ? t("imp.hours", { n: h }) : t("imp.days", { n: Math.round((h / 24) * 10) / 10 }));
/** Krátce do tabulky: „4 h“, „3 d“. */
const short = (h: number) => (h < 24 ? `${h} h` : `${Math.round((h / 24) * 10) / 10} d`);

export function ImpactPanel({ asset, supplier }: { asset?: string; supplier?: string }) {
  const t = useT();
  const q = useQuery({ queryKey: ["impact", asset ?? null, supplier ?? null], queryFn: () => api.assets.impact(asset ? { asset } : { supplier: supplier! }), staleTime: 60_000 });
  if (q.error) return <ErrorBox error={q.error} />;
  if (!q.data) return <p className="text-sm text-slate-500">{t("common.loading")}</p>;
  return <ImpactView d={q.data} />;
}

export function ImpactView({ d }: { d: ImpactDto }) {
  const t = useT();
  const s = d.summary;
  const procName = new Map(d.processes.map((p) => [p.id, p.name]));
  const only = d.assets.length <= 1 && d.processes.length === 0;
  return (
    <div className="space-y-6" data-testid="impact">
      <Card>
        <CardHeader
          title={t("imp.title", { name: d.source.name })}
          subtitle={t(d.source.kind === "asset" ? "imp.subAsset" : "imp.subSupplier")}
          action={<Badge tone={TONE[s.severity]}>{t(`imp.sev.${s.severity}`)}</Badge>}
        />
        <div className="grid gap-4 p-5 sm:grid-cols-4">
          <Stat label={t("imp.kAssets")} value={s.assets} sub={s.criticalAssets ? t("imp.kCritical", { n: s.criticalAssets }) : undefined} />
          <Stat label={t("imp.kProcesses")} value={d.biaHidden ? "—" : s.processes} />
          <Stat label={t("imp.kMinRto")} value={s.minRtoHours != null ? short(s.minRtoHours) : "—"} />
          <Stat label={t("imp.kNoPlan")} value={d.biaHidden ? "—" : s.withoutPlan} warn={s.withoutPlan > 0} />
        </div>
        {only && <p className="px-5 pb-5 text-sm text-slate-600">{t("imp.nothing")}</p>}
        {s.reportHint && (
          <p className="mx-5 mb-5 flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {t("imp.reportHint")}
          </p>
        )}
        {d.biaHidden && <p className="px-5 pb-5 text-xs text-slate-500">{t("imp.biaHidden")}</p>}
      </Card>

      {d.timeline.length > 0 && (
        <Card>
          <CardHeader title={t("imp.timeline")} subtitle={t("imp.timelineSub")} />
          <ol className="relative mx-5 my-4 border-l border-slate-200" data-testid="impact-timeline">
            {d.timeline.map((x) => (
              <li key={x.hours} className="mb-3 ml-4">
                <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border border-white bg-red-500" />
                <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                  <Clock size={14} className="text-slate-400" /> {t("imp.after", { t: hours(t, x.hours) })}
                </div>
                <div className="text-sm text-slate-700">{t("imp.rtoBreached", { list: x.processIds.map((id) => procName.get(id)).join(", ") })}</div>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {d.processes.length > 0 && (
          <Card>
            <CardHeader title={t("imp.processes")} />
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2">{t("imp.col.process")}</th>
                  <th className="px-4 py-2">RTO</th>
                  <th className="px-4 py-2">{t("imp.col.plan")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.processes.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2">
                      <Link to="/processes/$processId" params={{ processId: p.id }} className="text-brand-700 hover:underline">
                        {p.name}
                      </Link>
                      {p.via && <div className="text-xs text-slate-500">{t("imp.via", { via: p.via })}</div>}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">{p.rtoHours != null ? short(p.rtoHours) : "—"}</td>
                    <td className="px-4 py-2">
                      {p.plan ? (
                        <span className={cn("inline-flex items-center gap-1", p.planRtoHours != null && p.rtoHours != null && p.planRtoHours > p.rtoHours ? "text-amber-700" : "text-emerald-700")}>
                          <ShieldCheck size={14} /> {p.planRtoHours != null ? t("imp.planRto", { t: short(p.planRtoHours) }) : t("imp.hasPlan")}
                        </span>
                      ) : (
                        <span className="text-red-700">{t("imp.noPlan")}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
        {d.assets.length > 0 && (
          <Card>
            <CardHeader title={t("imp.assets")} />
            <ul className="divide-y divide-slate-100 text-sm">
              {d.assets.map((a) => (
                <li key={a.id} className="flex items-center gap-2 px-4 py-2">
                  <span className="w-5 text-right text-xs text-slate-400">{a.depth}</span>
                  <div className="min-w-0 flex-1">
                    <Link to="/assets/$assetId" params={{ assetId: a.id }} className="text-brand-700 hover:underline">
                      {a.name}
                    </Link>
                    {a.via && <div className="text-xs text-slate-500">{t("imp.via", { via: a.via })}</div>}
                  </div>
                  {a.mitigated && <Badge tone="green">{t("imp.redundant")}</Badge>}
                  {a.criticality && <Badge tone={a.criticality === "critical" ? "red" : a.criticality === "high" ? "amber" : "slate"}>{t(`imp.crit.${a.criticality}`)}</Badge>}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, sub, warn }: { label: string; value: string | number; sub?: string; warn?: boolean }) {
  return (
    <div>
      <div className="text-xs text-slate-500">{label}</div>
      <div className={cn("text-2xl font-semibold", warn ? "text-red-700" : "text-slate-900")}>{value}</div>
      {sub && <div className="text-xs text-red-700">{sub}</div>}
    </div>
  );
}
