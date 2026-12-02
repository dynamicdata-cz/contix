import { Badge, Button, Card, CardHeader, Checkbox, ErrorBox, Field, Input, Textarea } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { fmtDate } from "@/lib/utils";
import { WOMBAT_CHECKS, WOMBAT_DEFAULT_DAYS, WOMBAT_CHECK_STATE_LABELS, type SupplierDetail, type WombatCheckState } from "@contix/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

const STATE_TONE: Record<WombatCheckState, "green" | "amber" | "red" | "slate"> = { doloženo: "green", částečně: "amber", nedoloženo: "red", "netýká se": "slate" };

/** Důkazy přístupů dodavatele z Wombatu (v1.140, ADR-230): napojení, poslední stažení, manifest, kontroly. */
export function WombatCard({ s, edit }: { s: SupplierDetail; edit: boolean }) {
  const t = useT();
  const qc = useQueryClient();
  const w = s.wombat;
  const [form, setForm] = useState<null | { url: string; token: string; verifyTls: boolean; caPem: string; autoSync: boolean; days: number }>(null);
  const done = (d: SupplierDetail) => {
    qc.setQueryData(["suppliers", "detail", s.id], d);
    qc.invalidateQueries({ queryKey: ["suppliers"] });
    qc.invalidateQueries({ queryKey: ["obligations"] });
  };
  const save = useMutation({
    mutationFn: () => api.suppliers.saveWombat(s.id, { url: form!.url, ...(form!.token ? { token: form!.token } : {}), verifyTls: form!.verifyTls, ...(form!.caPem || w?.hasCa ? { caPem: form!.caPem } : {}), autoSync: form!.autoSync, days: form!.days }),
    onSuccess: (d) => (done(d), setForm(null)),
  });
  const remove = useMutation({ mutationFn: () => api.suppliers.removeWombat(s.id), onSuccess: done });
  const sync = useMutation({ mutationFn: () => api.suppliers.syncWombat(s.id), onSuccess: (r) => done(r.supplier), onError: () => qc.invalidateQueries({ queryKey: ["suppliers", "detail", s.id] }) });
  const ack = useMutation({ mutationFn: () => api.suppliers.ackWombatManifest(s.id), onSuccess: done });
  const open = () => setForm({ url: w?.url ?? "", token: "", verifyTls: w?.verifyTls ?? true, caPem: "", autoSync: w?.autoSync ?? true, days: w?.days ?? WOMBAT_DEFAULT_DAYS });
  const st = w?.state ?? {};
  const sm = st.summary ?? {};

  return (
    <Card className="mt-2" data-testid="supplier-wombat">
      <CardHeader
        title={t("wcx.title")}
        subtitle={t("wcx.sub")}
        action={
          edit && w && !form ? (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => sync.mutate()} disabled={sync.isPending} data-testid="wcx-sync">
                {sync.isPending ? t("wcx.syncing") : t("wcx.sync")}
              </Button>
              <Button variant="secondary" onClick={open}>
                {t("wcx.edit")}
              </Button>
            </div>
          ) : undefined
        }
      />
      <div className="space-y-4 px-5 py-4 text-sm">
        {!w && !form && (
          <div className="text-slate-600">
            <p>{t("wcx.none")}</p>
            {edit && (
              <Button className="mt-2" onClick={open} data-testid="wcx-setup">
                {t("wcx.setup")}
              </Button>
            )}
          </div>
        )}
        {form && (
          <div className="space-y-3" data-testid="wcx-form">
            <Field label={t("wcx.url")} hint={t("wcx.urlHint")}>
              <Input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://wombat.example.cz" />
            </Field>
            <Field label={t("wcx.token")} hint={w?.hasToken ? t("wcx.tokenKeep") : t("wcx.tokenHint")}>
              <Input type="password" autoComplete="off" value={form.token} onChange={(e) => setForm({ ...form, token: e.target.value })} placeholder="wcx_…" />
            </Field>
            <Field label={t("wcx.days")}>
              <Input type="number" min={1} max={400} value={form.days} onChange={(e) => setForm({ ...form, days: Number(e.target.value) || WOMBAT_DEFAULT_DAYS })} className="w-28" />
            </Field>
            <Checkbox checked={form.autoSync} onChange={(v) => setForm({ ...form, autoSync: v })} label={t("wcx.autoSync")} />
            <Checkbox checked={form.verifyTls} onChange={(v) => setForm({ ...form, verifyTls: v })} label={t("wcx.verifyTls")} hint={t("wcx.verifyTlsHint")} />
            <Field label={t("wcx.ca")} hint={w?.hasCa ? t("wcx.caKeep") : undefined}>
              <Textarea rows={3} value={form.caPem} onChange={(e) => setForm({ ...form, caPem: e.target.value })} placeholder="-----BEGIN CERTIFICATE-----" />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => save.mutate()} disabled={!form.url || save.isPending} data-testid="wcx-save">
                {t("wcx.save")}
              </Button>
              <Button variant="secondary" onClick={() => setForm(null)}>
                {t("common.cancelAction")}
              </Button>
              {w && (
                <Button variant="ghost" className="text-red-700" onClick={() => window.confirm(t("wcx.removeConfirm")) && remove.mutate()} disabled={remove.isPending}>
                  {t("wcx.remove")}
                </Button>
              )}
            </div>
          </div>
        )}
        <ErrorBox error={save.error ?? sync.error ?? ack.error ?? remove.error} />
        {w && !form && (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
              <span>{w.url}</span>
              <span>{w.hasToken ? t("wcx.hasToken") : t("wcx.noToken")}</span>
              <span>{w.autoSync ? t("wcx.daily") : t("wcx.manual")}</span>
              {st.syncedAt && <span data-testid="wcx-synced">{t("wcx.syncedAt", { at: fmtDate(st.syncedAt) })}</span>}
              {st.source?.verze && <span>Wombat {st.source.verze}</span>}
            </div>
            {st.status === "error" && (
              <div className="rounded-md bg-red-50 p-3 text-red-800" data-testid="wcx-error">
                {t("wcx.error", { error: st.error ?? "" })}
              </div>
            )}
            {(st.warnings ?? []).map((x) => (
              <div key={x} className="rounded-md bg-amber-50 p-3 text-amber-900">
                {x}
              </div>
            ))}
            {st.manifest !== undefined && (
              <div className={w.manifestPending ? "rounded-md bg-amber-50 p-3" : "rounded-md bg-slate-50 p-3"} data-testid="wcx-manifest">
                <div className="font-medium text-slate-800">{t("wcx.manifest")}</div>
                {st.manifest ? (
                  <>
                    <div className="mt-1 text-slate-700">
                      {t("wcx.manifestInfo", { verze: st.manifest.verze ?? "—", od: st.manifest.platnostOd ?? "—", do: st.manifest.platnostDo ?? "—", schvalil: st.manifest.schvalil ?? "—" })}
                    </div>
                    <div className="mt-1 break-all font-mono text-xs text-slate-600">SHA-256 {st.manifest.otisk}</div>
                    {w.manifestPending ? (
                      <div className="mt-2">
                        <p className="text-amber-900">{st.manifestPrev ? t("wcx.manifestChanged") : t("wcx.manifestNew")}</p>
                        {edit && (
                          <Button className="mt-2" variant="secondary" onClick={() => ack.mutate()} disabled={ack.isPending} data-testid="wcx-ack">
                            {t("wcx.ack")}
                          </Button>
                        )}
                      </div>
                    ) : (
                      st.manifestAckAt && <div className="mt-1 text-xs text-slate-500">{t("wcx.acked", { at: fmtDate(st.manifestAckAt), by: st.manifestAckBy ?? "—" })}</div>
                    )}
                  </>
                ) : (
                  <p className="mt-1 text-amber-900">{t("wcx.noManifest")}</p>
                )}
              </div>
            )}
            {st.period && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="wcx-summary">
                <Fact label={t("wcx.period")} value={`${st.period.od} – ${st.period.do}`} />
                <Fact label={t("wcx.sessions")} value={t("wcx.sessionsVal", { n: sm.relaci ?? 0, z: sm.zamitnuto ?? 0 })} />
                <Fact label={t("wcx.techs")} value={String(sm.technici?.length ?? 0)} />
                <Fact label={t("wcx.hours")} value={String(sm.hodinCelkem ?? 0)} />
                <Fact label={t("wcx.connections")} value={t("wcx.connectionsVal", { n: sm.pripojeni ?? 0, s: sm.pripojeniUlozenymUctem ?? 0 })} />
                <Fact label={t("wcx.files")} value={t("wcx.filesVal", { u: sm.soubory?.nahrano ?? 0, d: sm.soubory?.stazeno ?? 0, r: sm.soubory?.odmitnuto ?? 0 })} />
                <Fact label={t("wcx.rotation")} value={t("wcx.rotationVal", { ok: sm.rotaceHesel?.provedeno ?? 0, err: sm.rotaceHesel?.selhalo ?? 0 })} />
                <Fact label={t("wcx.trail")} value={t("wcx.trailVal", { ok: sm.stopa?.overeno ?? 0, bad: sm.stopa?.neplatnych ?? 0 })} />
              </div>
            )}
            {!!st.checks?.length && (
              <div>
                <div className="mb-1 font-medium text-slate-800">{t("wcx.checks")}</div>
                <p className="mb-2 text-xs text-slate-500">{t("wcx.checksHint")}</p>
                <table className="w-full text-sm" data-testid="wcx-checks">
                  <tbody className="divide-y divide-slate-100">
                    {st.checks.map((c) => (
                      <tr key={c.id}>
                        <td className="py-1.5 pr-3 font-mono text-xs text-slate-500">{c.id}</td>
                        <td className="py-1.5 pr-3">
                          {c.nazev ?? c.id}
                          <div className="text-xs text-slate-500">{WOMBAT_CHECKS[c.id]?.ref ?? c.odkaz ?? t("wcx.unmapped")}</div>
                        </td>
                        <td className="py-1.5 pr-3 text-xs text-slate-500">{t("wcx.evidenceCount", { n: c.dukazu })}</td>
                        <td className="py-1.5 text-right">
                          <Badge tone={STATE_TONE[c.stav]}>{t.lbl(WOMBAT_CHECK_STATE_LABELS[c.stav])}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {st.evidenceId && (
              <p className="text-slate-600">
                {t("wcx.evidence", { at: fmtDate(st.evidenceAt ?? null) })}{" "}
                <Link to="/controls/evidence/$evidenceId" params={{ evidenceId: st.evidenceId }} className="text-brand-700 hover:underline" data-testid="wcx-evidence">
                  {t("wcx.evidenceOpen")}
                </Link>
              </p>
            )}
          </>
        )}
      </div>
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-slate-200 px-3 py-2">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="font-medium text-slate-800">{value}</div>
    </div>
  );
}
