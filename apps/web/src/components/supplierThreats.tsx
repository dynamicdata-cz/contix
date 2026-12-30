/**
 * Produkty a hrozby dodavatele (v1.239, ADR-311): produkty, které dodavatel dodává nebo provozuje, zásahy z katalogu
 * CISA KEV a ze zranitelností aktiv dodavatele, ruční hlášení incidentu dodavatelem.
 */
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Input, Skeleton, SuccessBox, Textarea } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { SupplierThreatDto, SupplierThreatPatch, SupplierThreatsDto } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";

const STATUS_TONE = { suggested: "violet", open: "red", in_progress: "amber", not_affected: "slate", resolved: "green" } as const;

export function SupplierThreatsPanel({ supplierId }: { supplierId: string }) {
  const t = useT();
  const qc = useQueryClient();
  const key = ["suppliers", "threats", supplierId];
  const q = useQuery({ queryKey: key, queryFn: () => api.suppliers.threats(supplierId) });
  const done = (d: unknown) => {
    qc.setQueryData(key, d);
    qc.invalidateQueries({ queryKey: ["suppliers", "threats", "summary"] });
  };
  const check = useMutation({ mutationFn: () => api.suppliers.checkThreats(supplierId), onSuccess: done });
  if (q.error) return <ErrorBox error={q.error} />;
  if (!q.data) return <Skeleton className="h-48" />;
  const d = q.data;
  const active = d.threats.filter((x) => x.status === "open" || x.status === "in_progress" || x.status === "suggested");
  const past = d.threats.filter((x) => !active.includes(x));
  return (
    <div className="space-y-4" data-testid="sth">
      <Card className="overflow-hidden">
        <CardHeader
          title={t("sth.threats")}
          subtitle={t("sth.threatsSub")}
          action={
            d.canEdit ? (
              <Button variant="secondary" data-testid="sth-check" disabled={check.isPending} onClick={() => check.mutate()}>
                <RefreshCw size={15} /> {t("sth.check")}
              </Button>
            ) : undefined
          }
        />
        <ErrorBox error={check.error} />
        {check.data && (
          <div className="px-5 pt-3">
            <SuccessBox>{t("sth.checked", { created: check.data.check.created, suggested: check.data.check.suggested, resolved: check.data.check.resolved })}</SuccessBox>
          </div>
        )}
        {active.length === 0 ? (
          <div className="p-5">
            <EmptyState>{d.products.length ? t("sth.noThreats") : t("sth.noProducts")}</EmptyState>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {active.map((h) => (
              <ThreatRow key={h.id} h={h} canEdit={d.canEdit} onDone={done} />
            ))}
          </ul>
        )}
        {past.length > 0 && (
          <details className="border-t border-slate-100 px-5 py-3 text-sm">
            <summary className="cursor-pointer text-slate-600">{t("sth.history", { n: past.length })}</summary>
            <ul className="mt-2 divide-y divide-slate-100">
              {past.map((h) => (
                <ThreatRow key={h.id} h={h} canEdit={d.canEdit} onDone={done} />
              ))}
            </ul>
          </details>
        )}
      </Card>
      <ProductsCard supplierId={supplierId} data={d} onDone={done} />
      {d.canEdit && <ReportCard supplierId={supplierId} onDone={done} />}
    </div>
  );
}

function ThreatRow({ h, canEdit, onDone }: { h: SupplierThreatDto; canEdit: boolean; onDone: (d: unknown) => void }) {
  const t = useT();
  const [reason, setReason] = useState("");
  const [asking, setAsking] = useState(false);
  const set = useMutation({ mutationFn: (p: SupplierThreatPatch) => api.suppliers.patchThreat(h.id, p), onSuccess: onDone });
  const final = h.status === "not_affected" || h.status === "resolved";
  return (
    <li className="space-y-1.5 px-5 py-3" data-testid="sth-hit">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={STATUS_TONE[h.status]}>{t(`sth.st.${h.status}`)}</Badge>
        {h.ransomware && <Badge tone="red">{t("sth.ransomware")}</Badge>}
        <span className="text-sm font-medium text-slate-800">
          {h.cveId ? (
            <>
              <Link to="/vulnerabilities/cve/$cveId" params={{ cveId: h.cveId }} className="text-brand-700 hover:underline">
                {h.cveId}
              </Link>
              {" · "}
            </>
          ) : null}
          {h.title}
        </span>
      </div>
      <div className="text-xs text-slate-500">
        {t(`sth.kind.${h.kind}`)}
        {h.productLabel && ` · ${h.productLabel}`}
        {h.assetName && ` · ${h.assetName}`}
        {h.kevDateAdded && ` · ${t("sth.kevAdded", { d: h.kevDateAdded })}`}
        {h.dueDate && !final && ` · ${t("sth.due", { d: h.dueDate })}`}
        {h.taskId && (
          <>
            {" · "}
            <Link to="/actions" search={{ task: h.taskId } as never} className="text-brand-700 hover:underline">
              {t("sth.task", { code: h.taskCode ?? "" })}
            </Link>
            {h.taskStatus && ` (${t(`st.task.status.${h.taskStatus}` as never)})`}
          </>
        )}
      </div>
      {h.detail && (
        <details className="text-xs text-slate-600">
          <summary className="cursor-pointer">{t("sth.detail")}</summary>
          <p className="mt-1 whitespace-pre-line">{h.detail}</p>
        </details>
      )}
      {h.reason && final && <p className="text-xs text-slate-600">{t("sth.reason", { r: h.reason })}</p>}
      {canEdit && !final && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {h.status === "suggested" && (
            <Button variant="secondary" className="px-2.5 py-1 text-xs" data-testid="sth-confirm" disabled={set.isPending} onClick={() => set.mutate({ status: "open" })}>
              {t("sth.confirm")}
            </Button>
          )}
          {h.status === "open" && (
            <Button variant="secondary" className="px-2.5 py-1 text-xs" disabled={set.isPending} onClick={() => set.mutate({ status: "in_progress" })}>
              {t("sth.inProgress")}
            </Button>
          )}
          {h.status !== "suggested" && (
            <Button variant="secondary" className="px-2.5 py-1 text-xs" data-testid="sth-resolve" disabled={set.isPending} onClick={() => set.mutate({ status: "resolved" })}>
              {t("sth.resolve")}
            </Button>
          )}
          <Button variant="secondary" className="px-2.5 py-1 text-xs" data-testid="sth-na" onClick={() => setAsking(!asking)}>
            {t("sth.notAffected")}
          </Button>
        </div>
      )}
      {asking && (
        <div className="flex flex-wrap items-start gap-2">
          <Textarea className="min-h-16 flex-1" placeholder={t("sth.reasonPh")} value={reason} onChange={(e) => setReason(e.target.value)} aria-label={t("sth.reasonLabel")} data-testid="sth-reason" />
          <Button disabled={reason.trim().length < 5 || set.isPending} data-testid="sth-na-save" onClick={() => set.mutate({ status: "not_affected", reason: reason.trim() })}>
            {t("sth.save")}
          </Button>
        </div>
      )}
      <ErrorBox error={set.error} />
    </li>
  );
}

function ProductsCard({ supplierId, data, onDone }: { supplierId: string; data: SupplierThreatsDto; onDone: (d: unknown) => void }) {
  const t = useT();
  const [f, setF] = useState({ vendor: "", product: "", version: "" });
  const add = useMutation({
    mutationFn: (v: { vendor: string; product: string; version?: string | null; assetId?: string | null }) => api.suppliers.addProduct(supplierId, v),
    onSuccess: (d) => {
      onDone(d);
      setF({ vendor: "", product: "", version: "" });
    },
  });
  const rm = useMutation({ mutationFn: (id: string) => api.suppliers.removeProduct(id), onSuccess: onDone });
  return (
    <Card className="overflow-hidden" data-testid="sth-products">
      <CardHeader title={t("sth.products")} subtitle={t("sth.productsSub")} />
      {data.products.length > 0 && (
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-5 py-2 font-medium">{t("sth.vendor")}</th>
              <th className="px-3 py-2 font-medium">{t("sth.product")}</th>
              <th className="px-3 py-2 font-medium">{t("sth.version")}</th>
              <th className="px-3 py-2 font-medium">{t("sth.asset")}</th>
              <th className="px-5 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.products.map((p) => (
              <tr key={p.id}>
                <td className="px-5 py-2">{p.vendor}</td>
                <td className="px-3 py-2">{p.product}</td>
                <td className="px-3 py-2 text-slate-600">{p.version ?? "—"}</td>
                <td className="px-3 py-2 text-slate-600">{p.assetName ?? "—"}</td>
                <td className="px-5 py-2 text-right">
                  {data.canEdit && (
                    <button type="button" className="text-slate-400 hover:text-red-700" aria-label={t("sth.remove", { p: p.product })} onClick={() => rm.mutate(p.id)}>
                      <Trash2 size={14} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {data.canEdit && (
        <div className="space-y-3 border-t border-slate-100 p-5">
          <div className="flex flex-wrap items-end gap-2">
            <Input className="w-44" placeholder={t("sth.vendorPh")} aria-label={t("sth.vendor")} value={f.vendor} onChange={(e) => setF({ ...f, vendor: e.target.value })} />
            <Input className="w-56" placeholder={t("sth.productPh")} aria-label={t("sth.product")} value={f.product} onChange={(e) => setF({ ...f, product: e.target.value })} />
            <Input className="w-28" placeholder={t("sth.version")} aria-label={t("sth.version")} value={f.version} onChange={(e) => setF({ ...f, version: e.target.value })} />
            <Button data-testid="sth-add" disabled={!f.vendor.trim() || !f.product.trim() || add.isPending} onClick={() => add.mutate({ vendor: f.vendor.trim(), product: f.product.trim(), version: f.version.trim() || null })}>
              <Plus size={15} /> {t("sth.add")}
            </Button>
          </div>
          {data.suggestions.length > 0 && (
            <div className="text-xs text-slate-600" data-testid="sth-suggestions">
              <div className="mb-1 font-medium">{t("sth.fromAssets")}</div>
              <div className="flex flex-wrap gap-2">
                {data.suggestions.map((s) => (
                  <button
                    key={`${s.assetId}:${s.product}`}
                    type="button"
                    className={cn("rounded-full border border-slate-300 bg-white px-2.5 py-1 hover:border-brand-500 hover:text-brand-700")}
                    onClick={() => add.mutate({ vendor: s.vendor, product: s.product, assetId: s.assetId })}
                  >
                    + {s.vendor} {s.product} <span className="text-slate-400">({s.assetName})</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <ErrorBox error={add.error ?? rm.error} />
          {add.data && (add.data.check.created > 0 || add.data.check.suggested > 0) && <SuccessBox>{t("sth.addedHits", { created: add.data.check.created, suggested: add.data.check.suggested })}</SuccessBox>}
        </div>
      )}
    </Card>
  );
}

function ReportCard({ supplierId, onDone }: { supplierId: string; onDone: (d: unknown) => void }) {
  const t = useT();
  const [f, setF] = useState({ title: "", reportedOn: "", detail: "" });
  const rep = useMutation({
    mutationFn: () => api.suppliers.reportThreat(supplierId, { title: f.title.trim(), reportedOn: f.reportedOn || null, detail: f.detail.trim() || null }),
    onSuccess: (d) => {
      onDone(d);
      setF({ title: "", reportedOn: "", detail: "" });
    },
  });
  return (
    <Card className="p-5" data-testid="sth-report">
      <div className="mb-1 text-sm font-medium text-slate-800">{t("sth.report")}</div>
      <p className="mb-3 text-xs text-slate-500">{t("sth.reportSub")}</p>
      <div className="flex flex-wrap items-end gap-2">
        <Input className="min-w-64 flex-1" placeholder={t("sth.reportTitle")} aria-label={t("sth.reportTitle")} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <Input type="date" className="w-44" aria-label={t("sth.reportedOn")} value={f.reportedOn} onChange={(e) => setF({ ...f, reportedOn: e.target.value })} />
      </div>
      <Textarea className="mt-2 min-h-16 w-full" placeholder={t("sth.reportDetail")} aria-label={t("sth.reportDetail")} value={f.detail} onChange={(e) => setF({ ...f, detail: e.target.value })} />
      <div className="mt-2">
        <Button variant="secondary" disabled={f.title.trim().length < 3 || rep.isPending} onClick={() => rep.mutate()}>
          {t("sth.reportSave")}
        </Button>
      </div>
      <ErrorBox error={rep.error} />
    </Card>
  );
}

