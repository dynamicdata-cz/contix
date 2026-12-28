import { LogQueriesCard } from "@/components/logQueries";
import { assetsNav } from "@/components/moduleNav";
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Field, Input, Kpi, Modal, PageHeader, Skeleton, type Tone } from "@/components/ui";
import { api } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { fmtDate } from "@/lib/utils";
import { LABELS, LOG_COVERAGE_STATES, LOG_REQUIREMENTS, type LogCoverageItemDto, type LogCoverageReason, type LogCoverageState, type LoggingOverride, type LogRequirement } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { RefreshCw, SlidersHorizontal } from "lucide-react";
import { useState } from "react";

/* ============================================================
 * Pokrytí logováním (v1.217, ADR-293): očekávané logování podle typu a kritičnosti aktiva proti tomu,
 * co ve Wazuhu skutečně je (agent / syslog) a co hlásí agent CONTIX (trvalý žurnál, auditd).
 * ============================================================ */

type T = ReturnType<typeof useT>;

export const LC_TONE: Record<LogCoverageState, Tone> = { covered: "green", partial: "amber", not_covered: "red", stale: "amber", unknown: "slate", na: "slate" };
const ITEM_TONE: Record<string, Tone> = { ok: "green", stale: "amber", missing: "red", unknown: "slate" };

export function lcReasonText(t: T, r: LogCoverageReason) {
  const p = Object.fromEntries(Object.entries(r.params ?? {}).map(([k, v]) => [k, String(v)]));
  return t(`lc.reason.${r.code}` as never, p as never);
}

export function LogCoveragePage() {
  const t = useT();
  const can = useCan();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["log-coverage"], queryFn: () => api.logCoverage.list() });
  const [filter, setFilter] = useState<LogCoverageState | "all">("all");
  const [edit, setEdit] = useState<LogCoverageItemDto | null>(null);
  const refresh = useMutation({
    mutationFn: api.logCoverage.refresh,
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["log-coverage"] });
      // doběhne na pozadí (v1.220) – přehled se znovu načte za 20 a 60 s
      if (r.running) for (const ms of [20_000, 60_000]) setTimeout(() => void qc.invalidateQueries({ queryKey: ["log-coverage"] }), ms);
    },
  });
  const d = q.data;
  const shown = d ? d.items.filter((i) => (filter === "all" ? i.result.status !== "na" : i.result.status === filter)) : [];
  return (
    <>
      <PageHeader
        nav={assetsNav(t)}
        title={t("lc.title")}
        subtitle={t("lc.subtitle")}
        actions={
          can("assets:write") ? (
            <Button variant="secondary" onClick={() => refresh.mutate()} disabled={refresh.isPending} data-testid="lc-refresh">
              <RefreshCw className="h-4 w-4" />
              {t("lc.refresh")}
            </Button>
          ) : undefined
        }
      />
      <ErrorBox error={q.error ?? refresh.error} />
      {refresh.data && (
        <p className="mb-3 text-sm text-slate-600" data-testid="lc-refreshed">
          {refresh.data.running ? t("lc.running") : t("lc.refreshed", { n: String(refresh.data.connections.length) })}
          {refresh.data.connections
            .filter((c) => c.error)
            .map((c) => (
              <span key={c.connection} className="ml-2 text-red-700">
                {c.connection}: {c.error}
              </span>
            ))}
        </p>
      )}
      {q.isLoading || !d ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" data-testid="lc-summary">
            {LOG_COVERAGE_STATES.map((s) => (
              <Kpi key={s} label={t(`lc.state.${s}` as never)} value={d.summary[s]} tone={s === "covered" ? "green" : s === "not_covered" ? "red" : s === "partial" || s === "stale" ? "amber" : "slate"} active={filter === s} onClick={() => setFilter(filter === s ? "all" : s)} />
            ))}
          </div>
          <p className="text-xs text-slate-500" data-testid="lc-synced">
            {d.sourcesSyncedAt ? t("lc.synced", { at: fmtDate(d.sourcesSyncedAt) }) : t("lc.notSynced")} {t("lc.limit")} {t("lc.findings")}
          </p>
          <Card data-testid="lc-table">
            <CardHeader
              title={filter === "all" ? t("lc.filter.all", { n: String(shown.length) }) : `${t(`lc.state.${filter}` as never)} (${shown.length})`}
            />
            {!shown.length ? (
              <EmptyState>{t("lc.empty")}</EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-2">{t("lc.col.asset")}</th>
                      <th className="px-3 py-2">{t("lc.col.status")}</th>
                      <th className="px-3 py-2">{t("lc.col.expected")}</th>
                      <th className="px-3 py-2">{t("lc.col.via")}</th>
                      <th className="px-3 py-2">{t("lc.col.last")}</th>
                      <th className="px-3 py-2 text-right">{t("lc.col.events")}</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {shown.map((i) => (
                      <tr key={i.asset.id} data-testid={`lc-row-${i.asset.name}`} className="align-top">
                        <td className="px-5 py-2">
                          <Link to="/assets/$assetId" params={{ assetId: i.asset.id }} className="font-medium text-brand-700 hover:underline">
                            {i.asset.name}
                          </Link>
                          <div className="text-xs text-slate-500">
                            {t.lbl(LABELS.assetType[i.asset.assetType as keyof typeof LABELS.assetType])} · {t.lbl(LABELS.criticality[i.asset.criticality as keyof typeof LABELS.criticality])}
                          </div>
                          {i.result.reasons.length > 0 && (
                            <ul className="mt-1 space-y-0.5 text-xs">
                              {i.result.reasons.map((r) => (
                                <li key={r.code} className={r.level === "red" ? "text-red-700" : r.level === "orange" ? "text-amber-800" : "text-slate-500"}>
                                  {lcReasonText(t, r)}
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <Badge tone={LC_TONE[i.result.status]}>{t(`lc.state.${i.result.status}` as never)}</Badge>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap gap-1">
                            {(i.profile?.required ?? []).map((r) => (
                              <Badge key={r} tone={ITEM_TONE[i.result.items[r] ?? "unknown"]}>
                                {t(`lc.req.${r}` as never)}: {t(`lc.item.${i.result.items[r] ?? "unknown"}` as never)}
                              </Badge>
                            ))}
                            {i.profile?.source === "manual" && <Badge tone="violet">{t("lc.profile.manual")}</Badge>}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-slate-600">{i.result.centralVia.length ? i.result.centralVia.map((v) => t(`lc.via.${v}` as never)).join(" + ") : t("lc.via.none")}</td>
                        <td className="px-3 py-2 text-slate-600">{fmtDate(i.result.lastEventAt)}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-600">{(i.evidence.wazuhAgent?.events24h ?? 0) + i.evidence.syslog.reduce((s, x) => s + x.events24h, 0)}</td>
                        <td className="px-3 py-2 text-right">
                          {can("assets:write") && (
                            <button type="button" className="rounded p-1 text-slate-500 hover:bg-slate-100" title={t("lc.edit")} aria-label={t("lc.edit")} onClick={() => setEdit(i)} data-testid={`lc-edit-${i.asset.name}`}>
                              <SlidersHorizontal className="h-4 w-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <LogQueriesCard assets={d.items.filter((i) => i.result.status !== "na").map((i) => i.asset)} />
          {d.unmatchedSyslog.length > 0 && (
            <Card data-testid="lc-unmatched">
              <CardHeader title={t("lc.unmatched", { n: String(d.unmatchedSyslog.length) })} subtitle={t("lc.unmatched.hint")} />
              <ul className="divide-y divide-slate-100 text-sm">
                {d.unmatchedSyslog.map((s) => (
                  <li key={s.ip} className="flex gap-6 px-5 py-2">
                    <span className="w-36 font-mono">{s.ip}</span>
                    <span className="text-slate-600">{fmtDate(s.lastEventAt)}</span>
                    <span className="ml-auto tabular-nums text-slate-600">{s.events24h}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
      {edit && <EditLogging item={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function EditLogging({ item, onClose }: { item: LogCoverageItemDto; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const base = item.override ?? {};
  const [na, setNa] = useState(!!base.na);
  const [req, setReq] = useState<LogRequirement[]>(base.required ?? item.profile?.required ?? []);
  const [gap, setGap] = useState(String(base.maxGapHours ?? item.profile?.maxGapHours ?? 24));
  const save = useMutation({
    mutationFn: (logging: LoggingOverride | null) => api.logCoverage.setAsset(item.asset.id, logging),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["log-coverage"] });
      onClose();
    },
  });
  const submit = () => {
    const h = Number(gap);
    save.mutate(na ? { na: true } : { required: req, maxGapHours: Number.isFinite(h) && h >= 1 ? Math.min(720, Math.round(h)) : 24 });
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={t("lc.edit.title", { name: item.asset.name })}
      footer={
        <>
          <Button variant="secondary" onClick={() => save.mutate(null)} disabled={save.isPending} data-testid="lc-edit-reset">
            {t("lc.edit.reset")}
          </Button>
          <Button onClick={submit} disabled={save.isPending} data-testid="lc-edit-save">
            {t("lc.save")}
          </Button>
        </>
      }
    >
      <ErrorBox error={save.error} />
      <p className="mb-3 text-xs text-slate-500">{t("lc.edit.hint")}</p>
      <label className="mb-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={na} onChange={(e) => setNa(e.target.checked)} data-testid="lc-edit-na" />
        {t("lc.edit.na")}
      </label>
      {!na && (
        <>
          <div className="mb-3 flex flex-wrap gap-4">
            {LOG_REQUIREMENTS.map((r) => (
              <label key={r} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={req.includes(r)} onChange={(e) => setReq(e.target.checked ? [...req, r] : req.filter((x) => x !== r))} data-testid={`lc-edit-req-${r}`} />
                {t(`lc.req.${r}` as never)}
              </label>
            ))}
          </div>
          <Field label={t("lc.edit.gap")}>
            <Input type="number" min={1} max={720} value={gap} onChange={(e) => setGap(e.target.value)} />
          </Field>
        </>
      )}
    </Modal>
  );
}
