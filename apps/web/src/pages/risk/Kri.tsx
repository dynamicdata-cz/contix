/* Ukazatele rizika (KRI) v detailu rizika (v1.170, ADR-257): prahy, měření, vývoj a stav. */
import { Button, Card, CardHeader, ErrorBox, Field, Input, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { toast } from "@/components/ui/overlay";
import { useT } from "@/lib/i18n";
import { cn, fmtDay } from "@/lib/utils";
import { kriFromSuggestion, type RiskKriSuggestionDto, RISK_KRI_AUTO, RISK_KRI_AUTO_KEYS, RISK_KRI_DIRECTIONS, RISK_KRI_FREQUENCIES, autoKeyOf, type RiskKriDto, type RiskKriImportResult, type RiskKriInput, type RiskKriStatus } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Database, Pencil, Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import { useState } from "react";

export const KRI_TONE: Record<RiskKriStatus, string> = {
  ok: "bg-emerald-100 text-emerald-800",
  warn: "bg-amber-100 text-amber-900",
  alert: "bg-red-100 text-red-800",
  stale: "bg-slate-200 text-slate-700",
  none: "bg-slate-100 text-slate-500",
};

export function KriStatusBadge({ status }: { status: RiskKriStatus }) {
  const t = useT();
  return <span className={cn("inline-flex rounded px-1.5 py-px text-xs font-medium", KRI_TONE[status])}>{t(`rsk.kri.st.${status}`)}</span>;
}

const today = () => new Date().toISOString().slice(0, 10);
const fmtNum = (v: number) => v.toLocaleString("cs-CZ", { maximumFractionDigits: 2 });

export function KriCard({ riskId, canEdit }: { riskId: string; canEdit: boolean }) {
  const t = useT();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["risks", riskId, "kris"], queryFn: () => api.risks.kris(riskId) });
  const [form, setForm] = useState<null | { id: string | null; v: RiskKriInput }>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["risks", riskId, "kris"] });
    qc.invalidateQueries({ queryKey: ["risk", riskId, "reassessment"] });
    qc.invalidateQueries({ queryKey: ["risks", "hierarchy"] });
  };
  const save = useMutation({
    mutationFn: () => (form!.id ? api.risks.updateKri(form!.id, form!.v) : api.risks.createKri(riskId, form!.v)),
    onSuccess: () => (setForm(null), refresh()),
  });
  const items = q.data ?? [];
  return (
    <Card className="lg:col-span-2" data-testid="risk-kris">
      <CardHeader
        title={t("rsk.kri.title")}
        subtitle={t("rsk.kri.sub")}
        action={
          canEdit && !form ? (
            <Button variant="secondary" className="whitespace-nowrap" onClick={() => setForm({ id: null, v: { name: "", unit: "", direction: "max", warn: 0, alert: 0, frequency: "monthly", note: "", source: "manual" } })} data-testid="risk-kri-add">
              <Plus className="mr-1 size-4" />
              {t("rsk.kri.add")}
            </Button>
          ) : null
        }
      />
      <div className="space-y-4 p-4">
        {form && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4" data-testid="risk-kri-form">
            <div className="grid gap-3 md:grid-cols-3">
              <Field label={t("rsk.kri.source")} className="md:col-span-3">
                <Select
                  value={form.v.source ?? "manual"}
                  data-testid="risk-kri-source"
                  onChange={(e) => {
                    const source = e.target.value;
                    const key = autoKeyOf(source);
                    // automatický ukazatel: název, jednotka a směr z definice (lze upravit)
                    setForm({ ...form, v: { ...form.v, source, ...(key && !form.id ? { name: form.v.name || RISK_KRI_AUTO[key].label, unit: RISK_KRI_AUTO[key].unit, direction: "max" as const } : {}) } });
                  }}
                >
                  <option value="manual">{t("rsk.kri.srcManual")}</option>
                  {RISK_KRI_AUTO_KEYS.map((k) => (
                    <option key={k} value={`contix:${k}`}>
                      {t("rsk.kri.srcAuto", { label: t.lbl(RISK_KRI_AUTO[k].label) })}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("rsk.kri.name")} className="md:col-span-2">
                <Input value={form.v.name} placeholder={t("rsk.kri.namePh")} onChange={(e) => setForm({ ...form, v: { ...form.v, name: e.target.value } })} />
              </Field>
              <Field label={t("rsk.kri.unit")}>
                <Input value={form.v.unit ?? ""} placeholder="%" onChange={(e) => setForm({ ...form, v: { ...form.v, unit: e.target.value } })} />
              </Field>
              <Field label={t("rsk.kri.direction")}>
                <Select value={form.v.direction} onChange={(e) => setForm({ ...form, v: { ...form.v, direction: e.target.value as "max" | "min" } })}>
                  {RISK_KRI_DIRECTIONS.map((d) => (
                    <option key={d} value={d}>
                      {t(`rsk.kri.dir.${d}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("rsk.kri.warn")}>
                <Input type="number" step="any" value={String(form.v.warn)} onChange={(e) => setForm({ ...form, v: { ...form.v, warn: Number(e.target.value) } })} />
              </Field>
              <Field label={t("rsk.kri.alert")}>
                <Input type="number" step="any" value={String(form.v.alert)} onChange={(e) => setForm({ ...form, v: { ...form.v, alert: Number(e.target.value) } })} />
              </Field>
              <Field label={t("rsk.kri.frequency")}>
                <Select value={form.v.frequency} onChange={(e) => setForm({ ...form, v: { ...form.v, frequency: e.target.value as RiskKriInput["frequency"] } })}>
                  {RISK_KRI_FREQUENCIES.map((f) => (
                    <option key={f} value={f}>
                      {t(`rsk.kri.freq.${f}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("rsk.kri.note")} className="md:col-span-2">
                <Input value={form.v.note ?? ""} placeholder={t("rsk.kri.notePh")} onChange={(e) => setForm({ ...form, v: { ...form.v, note: e.target.value } })} />
              </Field>
            </div>
            <ErrorBox error={save.error} />
            <div className="mt-3 flex gap-2">
              <Button onClick={() => save.mutate()} disabled={save.isPending || form.v.name.trim().length < 2} data-testid="risk-kri-save">
                {t("rsk.kri.save")}
              </Button>
              <Button variant="secondary" onClick={() => setForm(null)}>
                {t("common.cancelAction")}
              </Button>
            </div>
          </div>
        )}
        {q.isLoading ? (
          <p className="text-sm text-slate-500">{t("common.loading")}</p>
        ) : !items.length && !form ? (
          <p className="text-sm text-slate-500">{t("rsk.kri.empty")}</p>
        ) : (
          items.map((k) => <KriItem key={k.id} k={k} canEdit={canEdit} onChanged={refresh} onEdit={() => setForm({ id: k.id, v: { name: k.name, unit: k.unit, direction: k.direction, warn: k.warn, alert: k.alert, frequency: k.frequency, note: k.note, source: k.source } })} />)
        )}
        {canEdit && <KriSuggestions riskId={riskId} onAdded={refresh} />}
      </div>
    </Card>
  );
}

function KriItem({ k, canEdit, onChanged, onEdit }: { k: RiskKriDto; canEdit: boolean; onChanged: () => void; onEdit: () => void }) {
  const t = useT();
  const [v, setV] = useState({ measuredAt: today(), value: "", note: "" });
  const [hist, setHist] = useState(false);
  const add = useMutation({
    mutationFn: () => api.risks.addKriValue(k.id, { measuredAt: v.measuredAt, value: Number(v.value.replace(",", ".")), note: v.note || null }),
    onSuccess: () => (setV({ measuredAt: today(), value: "", note: "" }), onChanged()),
  });
  const remove = useMutation({ mutationFn: () => api.risks.removeKri(k.id), onSuccess: onChanged });
  const auto = autoKeyOf(k.source);
  const refreshNow = useMutation({ mutationFn: () => api.risks.refreshKri(k.id), onSuccess: onChanged });
  const [csv, setCsv] = useState<string | null>(null);
  const [imp, setImp] = useState<RiskKriImportResult | null>(null);
  const importCsv = useMutation({ mutationFn: () => api.risks.importKriValues(k.id, csv ?? ""), onSuccess: (r) => (setImp(r), setCsv(null), onChanged()) });
  const removeVal = useMutation({ mutationFn: (id: string) => api.risks.removeKriValue(id), onSuccess: onChanged });
  const unit = k.unit ? ` ${k.unit}` : "";
  const cmp = k.direction === "max" ? "≥" : "≤";
  return (
    <div className={cn("rounded-lg border p-4", k.status === "alert" ? "border-red-300" : k.status === "warn" ? "border-amber-300" : "border-slate-200")} data-testid={`risk-kri-${k.name}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-slate-900 [overflow-wrap:anywhere]">{k.name}</span>
            <KriStatusBadge status={k.status} />
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {t("rsk.kri.thresholds", { cmp, warn: fmtNum(k.warn), alert: fmtNum(k.alert), unit })} · {t(`rsk.kri.freq.${k.frequency}`)}
            {k.note ? ` · ${k.note}` : ""}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-2xl font-semibold tabular-nums text-slate-900" data-testid="risk-kri-last">
              {k.last ? `${fmtNum(k.last.value)}${unit}` : "—"}
            </div>
            <div className="text-xs text-slate-500">{k.last ? fmtDay(k.last.measuredAt) : t("rsk.kri.noValue")}</div>
          </div>
          {canEdit && (
            <div className="flex flex-col gap-1">
              <button type="button" className="text-slate-400 hover:text-slate-700" aria-label={t("rsk.kri.edit")} onClick={onEdit}>
                <Pencil className="size-4" />
              </button>
              <button type="button" className="text-slate-400 hover:text-red-600" aria-label={t("common.delete")} onClick={() => confirm(t("rsk.kri.confirmDelete")) && remove.mutate()}>
                <Trash2 className="size-4" />
              </button>
            </div>
          )}
        </div>
      </div>
      {k.values.length > 1 && <KriSpark k={k} />}
      {(k.status === "warn" || k.status === "alert") && <p className="mt-2 rounded bg-amber-50 px-3 py-1.5 text-xs text-amber-900">{t("rsk.kri.trigger")}</p>}
      {k.status === "stale" && <p className="mt-2 rounded bg-slate-50 px-3 py-1.5 text-xs text-slate-600">{t("rsk.kri.staleHint")}</p>}
      {auto && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600" data-testid="risk-kri-auto">
          <span className="inline-flex items-center gap-1 rounded bg-sky-50 px-1.5 py-px text-sky-800">
            <Database size={12} aria-hidden /> {t("rsk.kri.autoChip", { label: t.lbl(RISK_KRI_AUTO[auto].label) })}
          </span>
          <span>{t("rsk.kri.autoHint")}</span>
          {canEdit && (
            <Button variant="secondary" onClick={() => refreshNow.mutate()} disabled={refreshNow.isPending} data-testid="risk-kri-refresh">
              <RefreshCw size={14} className="mr-1" /> {t("rsk.kri.refresh")}
            </Button>
          )}
        </div>
      )}
      {canEdit && !auto && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label={t("rsk.kri.measuredAt")}>
            <Input type="date" max={today()} value={v.measuredAt} onChange={(e) => setV({ ...v, measuredAt: e.target.value })} />
          </Field>
          <Field label={t("rsk.kri.value") + unit}>
            <Input inputMode="decimal" className="w-32" value={v.value} onChange={(e) => setV({ ...v, value: e.target.value })} aria-label={`${t("rsk.kri.value")} ${k.name}`} />
          </Field>
          <Field label={t("rsk.kri.note")} className="min-w-48 flex-1">
            <Input value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} />
          </Field>
          <Button onClick={() => add.mutate()} disabled={add.isPending || !v.value.trim() || Number.isNaN(Number(v.value.replace(",", ".")))} data-testid="risk-kri-record">
            {t("rsk.kri.record")}
          </Button>
        </div>
      )}
      {canEdit && !auto && (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
          <button type="button" className="inline-flex items-center gap-1 text-sky-700 hover:underline" onClick={() => setCsv(csv == null ? "" : null)} data-testid="risk-kri-import-toggle">
            <Upload size={12} aria-hidden /> {t("rsk.kri.import")}
          </button>
          <span className="text-slate-500" title={t("rsk.kri.apiHint")}>
            {t("rsk.kri.api")} <code className="rounded bg-slate-100 px-1">POST /api/risks/kris/{k.id}/values</code>
          </span>
        </div>
      )}
      {csv != null && (
        <div className="mt-2 space-y-2" data-testid="risk-kri-import">
          <textarea
            className="h-28 w-full rounded-md border border-slate-300 p-2 font-mono text-xs"
            placeholder={"datum;hodnota;poznámka\n2026-11-30;12,4;listopad"}
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
            aria-label={t("rsk.kri.import")}
          />
          <Button onClick={() => importCsv.mutate()} disabled={!csv.trim() || importCsv.isPending} data-testid="risk-kri-import-run">
            {t("rsk.kri.importRun")}
          </Button>
        </div>
      )}
      {imp && (
        <div className="mt-2 text-xs text-slate-600" data-testid="risk-kri-import-result">
          {t("rsk.kri.imported", { n: imp.imported })}
          {imp.skipped.length > 0 && <span className="text-amber-800"> · {imp.skipped.map((s) => `${t("rsk.kri.line", { n: s.line })}: ${t.lbl(s.reason)}`).join("; ")}</span>}
        </div>
      )}
      <ErrorBox error={add.error ?? remove.error ?? removeVal.error ?? refreshNow.error ?? importCsv.error} />
      {k.values.length > 0 && (
        <button type="button" className="mt-2 text-xs text-sky-700 hover:underline" onClick={() => setHist(!hist)}>
          {hist ? t("rsk.kri.histHide") : t("rsk.kri.histShow", { n: k.values.length })}
        </button>
      )}
      {hist && (
        <table className="mt-2 w-full text-sm">
          <tbody>
            {[...k.values].reverse().map((x) => (
              <tr key={x.id} className="border-t border-slate-100">
                <td className="py-1 pr-3 text-slate-500">{fmtDay(x.measuredAt)}</td>
                <td className="py-1 pr-3 font-medium tabular-nums">{`${fmtNum(x.value)}${unit}`}</td>
                <td className="py-1 pr-3 text-slate-600 [overflow-wrap:anywhere]">{x.note}</td>
                <td className="py-1 pr-3 text-xs text-slate-400">{x.createdByName}</td>
                <td className="py-1 text-right">
                  {canEdit && (
                    <button type="button" className="text-slate-400 hover:text-red-600" aria-label={t("common.delete")} onClick={() => removeVal.mutate(x.id)}>
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Vývoj hodnot s pásmy varování a překročení. */
function KriSpark({ k }: { k: RiskKriDto }) {
  const W = 600, H = 90, P = 6;
  const vals = k.values.map((x) => x.value);
  const lo0 = Math.min(...vals, k.warn, k.alert), hi0 = Math.max(...vals, k.warn, k.alert);
  const pad = (hi0 - lo0 || 1) * 0.15; // okraj, aby byla vidět pásma nad i pod prahy
  const lo = lo0 - pad, hi = hi0 + pad;
  const span = hi - lo;
  const y = (v: number) => P + (H - 2 * P) * (1 - (v - lo) / span);
  const x = (i: number) => P + ((W - 2 * P) * i) / Math.max(1, vals.length - 1);
  const yw = y(k.warn), ya = y(k.alert);
  const pts = vals.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  // pásma: max → nad prahy je hůř, min → pod prahy
  const [aTop, aBot] = k.direction === "max" ? [0, ya] : [ya, H];
  const [wTop, wBot] = k.direction === "max" ? [ya, yw] : [yw, ya];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-20 w-full" preserveAspectRatio="none" aria-hidden data-testid="risk-kri-spark">
      <rect x={0} y={aTop} width={W} height={Math.max(0, aBot - aTop)} className="fill-red-50" />
      <rect x={0} y={wTop} width={W} height={Math.max(0, wBot - wTop)} className="fill-amber-50" />
      <line x1={0} x2={W} y1={ya} y2={ya} className="stroke-red-300" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      <line x1={0} x2={W} y1={yw} y2={yw} className="stroke-amber-300" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      <polyline points={pts} fill="none" className="stroke-slate-700" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      {vals.map((v, i) => (
        <circle key={i} cx={x(i)} cy={y(v)} r={3} className="fill-slate-700" />
      ))}
    </svg>
  );
}

/** Doporučené ukazatele ze schopností scénářů rizika – přidání jedním kliknutím (v1.186, ADR-273). */
function KriSuggestions({ riskId, onAdded }: { riskId: string; onAdded: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["risks", riskId, "kris", "suggest"], queryFn: () => api.risks.kriSuggestions(riskId) });
  const add = useMutation({
    mutationFn: async (xs: RiskKriSuggestionDto[]) => {
      for (const x of xs) await api.risks.createKri(riskId, kriFromSuggestion(x));
    },
    onSuccess: () => (toast(t("rkri.sug.added")), qc.invalidateQueries({ queryKey: ["risks", riskId, "kris"] }), onAdded()),
  });
  const xs = q.data ?? [];
  if (!xs.length) return null;
  return (
    <div className="mt-4 rounded-md border border-sky-200 bg-sky-50/60 p-3" data-testid="kri-suggestions">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold text-slate-800">{t("rkri.sug.title")}</div>
          <div className="text-xs text-slate-600">{t("rkri.sug.sub")}</div>
        </div>
        {xs.length > 1 && (
          <Button variant="secondary" onClick={() => add.mutate(xs)} disabled={add.isPending} data-testid="kri-suggest-all">
            {t("rkri.sug.addAll", { n: xs.length })}
          </Button>
        )}
      </div>
      <ErrorBox error={add.error} />
      <ul className="mt-2 space-y-1.5">
        {xs.map((x) => (
          <li key={x.key} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>
              <span className="font-medium text-slate-800">{t.lbl(x.label)}</span>{" "}
              <span className="text-xs text-slate-500">
                · {x.current == null ? t("rkri.sug.noData") : t("rkri.sug.now", { v: x.current, unit: x.unit })} · {t("rkri.sug.thr", { warn: x.warn, alert: x.alert })}
              </span>
            </span>
            <Button variant="secondary" onClick={() => add.mutate([x])} disabled={add.isPending} data-testid={`kri-suggest-${x.key}`}>
              <Plus className="mr-1 size-4" />
              {t("rkri.sug.add")}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
