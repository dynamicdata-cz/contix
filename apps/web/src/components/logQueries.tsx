import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Field, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { fmtDate, fmtDay } from "@/lib/utils";
import { requirementById, type LogQueryResultDto } from "@contix/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Play } from "lucide-react";
import { useState } from "react";

/* Knihovna dotazů do Wazuhu (v1.219, ADR-294): výběr pevného dotazu, období a aktiva; souhrn a ukázka záznamů. */

const DAYS = [1, 7, 30, 90] as const;

export function LogQueriesCard({ assets }: { assets: { id: string; name: string }[] }) {
  const t = useT();
  const cs = t.locale === "cs";
  const q = useQuery({ queryKey: ["log-queries"], queryFn: api.logCoverage.queries });
  const [qid, setQid] = useState("auth");
  const [days, setDays] = useState(7);
  const [assetId, setAssetId] = useState("");
  const run = useMutation({ mutationFn: () => api.logCoverage.runQuery(qid, { days, ...(assetId ? { assetId } : {}) }) });
  const def = q.data?.find((x) => x.id === qid);
  return (
    <Card data-testid="lq-card">
      <CardHeader title={t("lq.title")} subtitle={t("lq.subtitle")} />
      <div className="space-y-4 px-5 py-4">
        <ErrorBox error={q.error ?? run.error} />
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr_2fr_auto] sm:items-end">
          <Field label={t("lq.query")}>
            <Select value={qid} onChange={(e) => setQid(e.target.value)} data-testid="lq-query">
              {(q.data ?? []).map((x) => (
                <option key={x.id} value={x.id}>
                  {cs ? x.title.cs : x.title.en}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("lq.days")}>
            <Select value={String(days)} onChange={(e) => setDays(Number(e.target.value))} data-testid="lq-days">
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {t("lq.daysN", { n: String(d) })}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("lq.asset")}>
            <Select value={assetId} onChange={(e) => setAssetId(e.target.value)} data-testid="lq-asset">
              <option value="">{t("lq.allAssets")}</option>
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
          <Button onClick={() => run.mutate()} disabled={run.isPending || !def} data-testid="lq-run">
            <Play className="h-4 w-4" />
            {t("lq.run")}
          </Button>
        </div>
        {def && (
          <p className="text-xs text-slate-600">
            {cs ? def.purpose.cs : def.purpose.en} <span className="text-slate-500">{t("lq.reqs")}:</span>{" "}
            {def.reqs.map((r) => (
              <span key={r} className="mr-1" title={requirementById(r) ? `${requirementById(r)!.ref}: ${requirementById(r)!.text}` : r}>
                <Badge tone="blue">{r}</Badge>
              </span>
            ))}
          </p>
        )}
        {run.data && <LogQueryResult r={run.data} />}
      </div>
    </Card>
  );
}

function LogQueryResult({ r }: { r: LogQueryResultDto }) {
  const t = useT();
  const max = Math.max(1, ...r.byDay.map((d) => d.count));
  return (
    <div className="space-y-4 border-t border-slate-100 pt-4" data-testid="lq-result">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="text-lg font-semibold" data-testid="lq-total">
          {t("lq.total", { n: String(r.total) })}
        </span>
        <span className="text-sm text-slate-500">{t("lq.period", { from: fmtDate(r.from), to: fmtDate(r.to) })}</span>
        <span className="text-xs text-slate-500">{t("lq.note")}</span>
      </div>
      {r.connections
        .filter((c) => c.error)
        .map((c) => (
          <p key={c.name} className="text-sm text-red-700">
            {t("lq.connError", { name: c.name, error: c.error ?? "" })}
          </p>
        ))}
      {r.total === 0 ? (
        <EmptyState>{t("lq.none")}</EmptyState>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <Box title={t("lq.byAsset")} rows={r.byAsset} />
            <Box title={t("lq.byRule")} rows={r.byRule} />
            <div>
              <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{t("lq.byDay")}</div>
              <ul className="space-y-0.5 text-xs">
                {r.byDay.map((d) => (
                  <li key={d.day} className="flex items-center gap-2">
                    <span className="w-20 shrink-0 text-slate-600">{fmtDay(d.day)}</span>
                    <span className="h-2 rounded bg-brand-500" style={{ width: `${Math.max(2, (d.count / max) * 100)}%`, opacity: d.count ? 1 : 0.15 }} />
                    <span className="tabular-nums text-slate-600">{d.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div>
            <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{t("lq.samples", { n: String(r.samples.length) })}</div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs" data-testid="lq-samples">
                <thead className="bg-slate-50 text-left text-slate-500">
                  <tr>
                    <th className="px-2 py-1">{t("lq.col.at")}</th>
                    <th className="px-2 py-1">{t("lq.col.source")}</th>
                    <th className="px-2 py-1">{t("lq.col.rule")}</th>
                    <th className="px-2 py-1">{t("lq.col.user")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {r.samples.map((s, i) => (
                    <tr key={i}>
                      <td className="whitespace-nowrap px-2 py-1">{fmtDate(s.at)}</td>
                      <td className="px-2 py-1">
                        {s.agent ?? "—"}
                        {s.agent && s.location && /^\d+\.\d+\.\d+\.\d+$/.test(s.location) ? ` (${s.location})` : ""}
                      </td>
                      <td className="px-2 py-1">
                        {s.description ?? "—"} <span className="text-slate-400">#{s.ruleId} · {s.level}</span>
                      </td>
                      <td className="px-2 py-1">{[s.user, s.srcip].filter(Boolean).join(" · ") || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Box({ title, rows }: { title: string; rows: { key: string; count: number }[] }) {
  return (
    <div>
      <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{title}</div>
      <ul className="space-y-0.5 text-sm">
        {rows.slice(0, 10).map((x) => (
          <li key={x.key} className="flex justify-between gap-3">
            <span className="truncate">{x.key}</span>
            <span className="tabular-nums text-slate-600">{x.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
