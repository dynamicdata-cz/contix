import { Badge, Button, Card, CardHeader, Checkbox, EmptyState, ErrorBox, Field, Input, Modal, SuccessBox, Textarea, type Tone } from "@/components/ui";
import { askConfirm } from "@/components/ui/overlay";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { fmtDay } from "@/lib/utils";
import { CONSULTANT_BENCH_METRICS, CONSULTANT_BENCH_MIN_PEERS, CONSULTANT_STATE_LABELS, OBLIGATION_LABELS, type ConsultantBenchMetric, type ConsultantClientDto, type ConsultantHistoryPoint, type ConsultantState, type ObligationKind } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Plus } from "lucide-react";
import { useEffect, useState } from "react";

/* ================= Konzultantský přehled (v1.124, ADR-215) ================= */

const STATE_TONE: Record<ConsultantState, Tone> = { ok: "green", attention: "amber", late: "red", never: "slate", revoked: "slate" };
const fmtAt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("cs-CZ", { dateStyle: "short", timeStyle: "short" }) : "—");

export function AdminConsultantPage() {
  return (
    <div className="space-y-6">
      <ClientsCard />
      <PushCard />
    </div>
  );
}

/* ---------- konzultant: klienti ---------- */

function ClientsCard() {
  const t = useT();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["consultant", "clients"], queryFn: api.consultant.clients });
  const [adding, setAdding] = useState(false);
  const [token, setToken] = useState<{ name: string; token: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["consultant", "clients"] });
  const rotate = useMutation({ mutationFn: (c: ConsultantClientDto) => api.consultant.rotate(c.id), onSuccess: (r) => (setToken({ name: r.client.name, token: r.token }), refresh()) });
  const revoke = useMutation({ mutationFn: (id: string) => api.consultant.revoke(id), onSuccess: refresh });
  const remove = useMutation({ mutationFn: (id: string) => api.consultant.remove(id), onSuccess: refresh });
  const list = q.data ?? [];
  const n = (s: ConsultantState) => list.filter((c) => c.state === s).length;
  return (
    <Card className="overflow-hidden" data-testid="consultant-clients">
      <CardHeader
        title={t("cons.clients")}
        subtitle={list.length ? t("cons.clientsSummary", { total: list.length, attention: n("attention"), late: n("late") }) : t("cons.clientsSub")}
        action={
          <Button onClick={() => setAdding(true)} data-testid="consultant-add">
            <Plus size={16} /> {t("cons.add")}
          </Button>
        }
      />
      <ErrorBox error={q.error ?? rotate.error ?? revoke.error ?? remove.error} />
      {!q.isLoading && !list.length && <EmptyState>{t("cons.empty")}</EmptyState>}
      {list.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-2">{t("cons.col.client")}</th>
                <th className="px-3 py-2">{t("cons.col.state")}</th>
                <th className="px-3 py-2 text-right">{t("cons.col.compliance")}</th>
                <th className="px-3 py-2 text-right">{t("cons.col.overdue")}</th>
                <th className="px-3 py-2 text-right">{t("cons.col.soon")}</th>
                <th className="px-3 py-2">{t("cons.col.version")}</th>
                <th className="px-3 py-2">{t("cons.col.last")}</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((c) => (
                <ClientRow
                  key={c.id}
                  c={c}
                  open={open === c.id}
                  onToggle={() => setOpen(open === c.id ? null : c.id)}
                  onRotate={async () => (await askConfirm(t("cons.confirmRotate", { name: c.name }))) && rotate.mutate(c)}
                  onRevoke={async () => (await askConfirm(t("cons.confirmRevoke", { name: c.name }))) && revoke.mutate(c.id)}
                  onRemove={async () => (await askConfirm(t("cons.confirmRemove", { name: c.name }))) && remove.mutate(c.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {adding && <AddModal onClose={() => setAdding(false)} onCreated={(name, tok) => (setAdding(false), setToken({ name, token: tok }), refresh())} />}
      {token && <TokenModal name={token.name} token={token.token} onClose={() => setToken(null)} />}
    </Card>
  );
}

function ClientRow({ c, open, onToggle, onRotate, onRevoke, onRemove }: { c: ConsultantClientDto; open: boolean; onToggle: () => void; onRotate: () => void; onRevoke: () => void; onRemove: () => void }) {
  const t = useT();
  const r = c.report;
  return (
    <>
      <tr className="hover:bg-slate-50">
        <td className="px-5 py-2.5">
          <button className="text-left font-medium text-brand-700 hover:underline" onClick={onToggle} aria-expanded={open}>
            {c.name}
          </button>
          {r && <div className="text-xs text-slate-500">{r.instance}</div>}
        </td>
        <td className="px-3 py-2.5">
          <Badge tone={STATE_TONE[c.state]}>{t.lbl(CONSULTANT_STATE_LABELS[c.state])}</Badge>
        </td>
        <td className="px-3 py-2.5 text-right tabular-nums">{c.totals.compliance == null ? "—" : `${c.totals.compliance} %`}</td>
        <td className="px-3 py-2.5 text-right tabular-nums">{c.totals.overdue}</td>
        <td className="px-3 py-2.5 text-right tabular-nums">{c.totals.soon}</td>
        <td className="px-3 py-2.5 text-xs">{r?.version ?? "—"}</td>
        <td className="px-3 py-2.5 text-xs text-slate-600">{fmtAt(c.lastReportAt)}</td>
        <td className="px-3 py-2.5 text-right">
          <div className="flex justify-end gap-1">
            <Button variant="secondary" onClick={onRotate}>
              {t("cons.newToken")}
            </Button>
            {!c.revokedAt && (
              <Button variant="secondary" onClick={onRevoke}>
                {t("cons.revoke")}
              </Button>
            )}
            <Button variant="secondary" onClick={onRemove}>
              {t("cons.remove")}
            </Button>
          </div>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={8} className="bg-slate-50 px-5 py-3">
            {c.note && <p className="mb-2 text-xs text-slate-600">{c.note}</p>}
            <History id={c.id} />
            {r && <Benchmark id={c.id} />}
            {!r ? (
              <p className="text-sm text-slate-500">{t("cons.noReport", { prefix: c.tokenPrefix })}</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2" data-testid="consultant-detail">
                {r.companies.map((co) => (
                  <div key={co.name} className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
                    <div className="font-medium">{co.name}</div>
                    <div className="mb-2 text-xs text-slate-500">{[co.profile, co.framework].filter(Boolean).join(" · ")}</div>
                    <ul className="space-y-0.5 text-xs text-slate-700">
                      <li>{t("cons.d.compliance", { v: co.compliance == null ? "—" : `${co.compliance} %` })}</li>
                      {co.maturity && <li>{t("cons.d.maturity", { cur: co.maturity.current ?? "—", tgt: co.maturity.target ?? "—", day: fmtDay(co.maturity.assessedOn) })}</li>}
                      <li>{t("cons.d.obligations", { overdue: co.obligations.overdue, soon: co.obligations.soon })}</li>
                      {Object.keys(co.obligations.byKind).length > 0 && (
                        <li className="text-slate-500">
                          {Object.entries(co.obligations.byKind)
                            .map(([k, n]) => `${t.lbl(OBLIGATION_LABELS[k as ObligationKind] ?? k)} ${n}`)
                            .join(", ")}
                        </li>
                      )}
                      {co.risks && <li>{t("cons.d.risks", { total: co.risks.total, unacceptable: co.risks.unacceptable, untreated: co.risks.untreated })}</li>}
                      {co.plan && <li>{t("cons.d.plan", { open: co.plan.open, overdue: co.plan.overdue })}</li>}
                      {co.incidents && <li>{t("cons.d.incidents", { n: co.incidents.incidents, significant: co.incidents.significant, overdue: co.incidents.overdueReports })}</li>}
                      {co.evidence && <li>{t("cons.d.evidence", { kept: co.evidence.kept, empty: co.evidence.empty, stale: co.evidence.stale })}</li>}
                      {co.nextDeadlines.length > 0 && (
                        <li className="text-slate-500">
                          {t("cons.d.next")}{" "}
                          {co.nextDeadlines
                            .slice(0, 5)
                            .map((d) => `${fmtDay(d.due)} ${t.lbl(OBLIGATION_LABELS[d.kind as ObligationKind] ?? d.kind)}`)
                            .join(" · ")}
                        </li>
                      )}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

/** Anonymní srovnání klienta s ostatními klienty (v1.237, ADR-309). */
function Benchmark({ id }: { id: string }) {
  const t = useT();
  const q = useQuery({ queryKey: ["consultant", "benchmark", id], queryFn: () => api.consultant.benchmark(id) });
  const b = q.data;
  if (!b) return null;
  const fmt = (v: number | null, unit: string) => (v == null ? "—" : `${String(v).replace(".", ",")}${unit ? ` ${unit}` : ""}`);
  const tone = (m: ConsultantBenchMetric): Tone => (m.betterThan == null ? "slate" : m.betterThan >= 75 ? "green" : m.betterThan <= 25 ? "red" : "slate");
  return (
    <div className="mb-3 rounded-lg border border-slate-200 bg-white p-3" data-testid="consultant-benchmark">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <div className="text-sm font-medium text-slate-800">{t("cbench.title")}</div>
          <div className="text-xs text-slate-500">{t("cbench.basis", { companies: b.basis.companies, clients: b.basis.clients, min: CONSULTANT_BENCH_MIN_PEERS })}</div>
        </div>
        <a className="text-xs font-medium text-brand-700 hover:underline" href={api.consultant.benchmarkUrl(id)} target="_blank" rel="noreferrer" data-testid="consultant-benchmark-print">
          {t("cbench.print")}
        </a>
      </div>
      <div className="space-y-3">
        {b.companies.map((co) => (
          <div key={co.name}>
            <div className="text-xs font-medium text-slate-700">
              {co.name} <span className="font-normal text-slate-500">· {co.group === "profile" ? t("cbench.groupProfile", { n: co.peers }) : co.group === "all" ? t("cbench.groupAll", { n: co.peers }) : t("cbench.groupNone")}</span>
            </div>
            {co.group && (
              <table className="mt-1 w-full text-xs">
                <thead className="text-left text-slate-500">
                  <tr>
                    <th className="py-1 font-medium">{t("cbench.metric")}</th>
                    <th className="py-1 text-right font-medium">{t("cbench.value")}</th>
                    <th className="py-1 text-right font-medium">{t("cbench.median")}</th>
                    <th className="py-1 text-right font-medium">{t("cbench.range")}</th>
                    <th className="py-1 text-right font-medium">{t("cbench.rank")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {co.metrics.map((m) => {
                    const def = CONSULTANT_BENCH_METRICS.find((x) => x.key === m.key)!;
                    return (
                      <tr key={m.key}>
                        <td className="py-1 text-slate-700">{t.lbl(def.label)}</td>
                        <td className="py-1 text-right tabular-nums">{fmt(m.value, def.unit)}</td>
                        <td className="py-1 text-right tabular-nums text-slate-600">{fmt(m.median, def.unit)}</td>
                        <td className="py-1 text-right tabular-nums text-slate-500">{m.p25 == null ? "—" : `${fmt(m.p25, def.unit)} – ${fmt(m.p75, def.unit)}`}</td>
                        <td className="py-1 text-right">{m.betterThan == null ? <span className="text-slate-400">—</span> : <Badge tone={tone(m)}>{t("cbench.betterThan", { n: m.betterThan })}</Badge>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Vývoj klienta: povinnosti po termínu (sloupce) a míra shody (čára), posledních 12 měsíců (v1.130). */
function History({ id }: { id: string }) {
  const t = useT();
  const q = useQuery({ queryKey: ["consultant", "history", id], queryFn: () => api.consultant.history(id) });
  const pts = (q.data ?? []).slice(-365);
  if (q.isLoading) return null;
  if (pts.length < 2) return <p className="mb-3 text-xs text-slate-500">{t("cons.historyEmpty")}</p>;
  const W = 560;
  const H = 110;
  const maxO = Math.max(1, ...pts.map((p: ConsultantHistoryPoint) => p.overdue));
  const x = (i: number) => 30 + (i * (W - 40)) / Math.max(1, pts.length - 1);
  const yO = (v: number) => H - 18 - (v / maxO) * (H - 30);
  const yC = (v: number) => H - 18 - (v / 100) * (H - 30);
  const line = pts.map((p, i) => (p.compliance == null ? null : `${x(i).toFixed(1)},${yC(p.compliance).toFixed(1)}`)).filter(Boolean).join(" ");
  const bw = Math.max(1, Math.min(8, (W - 40) / pts.length - 1));
  return (
    <div className="mb-3 text-slate-600" data-testid="consultant-history">
      <div className="mb-1 flex items-center gap-4 text-xs">
        <span className="font-medium text-slate-700">{t("cons.history")}</span>
        <span><span className="mr-1 inline-block h-2 w-3 bg-amber-400 align-middle" />{t("cons.h.overdue")} (max {maxO})</span>
        <span><span className="mr-1 inline-block h-0.5 w-3 bg-blue-600 align-middle" />{t("cons.h.compliance")}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-xl" role="img" aria-label={t("cons.history")}>
        <line x1="30" y1={H - 18} x2={W - 10} y2={H - 18} stroke="currentColor" strokeOpacity="0.25" />
        {pts.map((p, i) => (p.overdue ? <rect key={p.day} x={x(i) - bw / 2} y={yO(p.overdue)} width={bw} height={H - 18 - yO(p.overdue)} fill="#fbbf24" /> : null))}
        {line && <polyline points={line} fill="none" stroke="#2563eb" strokeWidth="2" />}
        <text x="30" y={H - 4} fontSize="10" fill="currentColor">{fmtDay(pts[0]!.day)}</text>
        <text x={W - 10} y={H - 4} fontSize="10" fill="currentColor" textAnchor="end">{fmtDay(pts.at(-1)!.day)}</text>
      </svg>
    </div>
  );
}

function AddModal({ onClose, onCreated }: { onClose: () => void; onCreated: (name: string, token: string) => void }) {
  const t = useT();
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const m = useMutation({ mutationFn: () => api.consultant.create({ name, note: note || null }), onSuccess: (r) => onCreated(r.client.name, r.token) });
  return (
    <Modal
      open
      onClose={onClose}
      title={t("cons.add")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("cons.cancel")}
          </Button>
          <Button onClick={() => m.mutate()} disabled={!name.trim() || m.isPending} data-testid="consultant-create">
            {t("cons.create")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <ErrorBox error={m.error} />
        <Field label={t("cons.name")}>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t("cons.note")}>
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function TokenModal({ name, token, onClose }: { name: string; token: string; onClose: () => void }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <Modal
      open
      onClose={onClose}
      title={t("cons.tokenTitle", { name })}
      footer={
        <Button onClick={onClose} data-testid="consultant-token-done">
          {t("cons.done")}
        </Button>
      }
    >
      <div className="space-y-3 text-sm">
        <p>{t("cons.tokenHint")}</p>
        <div className="flex gap-2">
          <Input readOnly value={token} aria-label={t("cons.token")} data-testid="consultant-token" className="font-mono text-xs" />
          <Button variant="secondary" onClick={() => void navigator.clipboard?.writeText(token).then(() => setCopied(true))} aria-label={t("cons.copy")}>
            <Copy size={16} />
          </Button>
        </div>
        {copied && <SuccessBox>{t("cons.copied")}</SuccessBox>}
        <ol className="list-decimal space-y-1 pl-5 text-slate-600">
          <li>{t("cons.step1")}</li>
          <li>{t("cons.step2", { url: window.location.origin })}</li>
          <li>{t("cons.step3")}</li>
        </ol>
      </div>
    </Modal>
  );
}

/* ---------- zákazník: odesílání souhrnu ---------- */

function PushCard() {
  const t = useT();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["consultant", "push"], queryFn: api.consultant.push });
  const [enabled, setEnabled] = useState(false);
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (q.data) (setEnabled(q.data.enabled), setUrl(q.data.url));
  }, [q.data]);
  const save = useMutation({ mutationFn: () => api.consultant.savePush({ enabled, url, token: token || undefined }), onSuccess: () => (setToken(""), qc.invalidateQueries({ queryKey: ["consultant", "push"] })) });
  const send = useMutation({ mutationFn: api.consultant.sendPush, onSuccess: () => qc.invalidateQueries({ queryKey: ["consultant", "push"] }) });
  const show = useMutation({ mutationFn: api.consultant.preview, onSuccess: (r) => setPreview(JSON.stringify(r, null, 2)) });
  const d = q.data;
  return (
    <Card className="overflow-hidden" data-testid="consultant-push">
      <CardHeader title={t("cons.push")} subtitle={t("cons.pushSub")} />
      <div className="space-y-4 p-5">
        <ErrorBox error={q.error ?? save.error ?? send.error ?? show.error} />
        <Checkbox checked={enabled} onChange={setEnabled} label={t("cons.pushEnabled")} hint={t("cons.pushEnabledHint")} />
        <div className="grid gap-4 md:grid-cols-2">
          <Field label={t("cons.url")}>
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://contix.konzultant.cz" />
          </Field>
          <Field label={t("cons.token")} hint={d?.hasToken ? t("cons.tokenKept") : undefined}>
            <Input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={d?.hasToken ? "••••••••" : "cxc_…"} />
          </Field>
        </div>
        {d?.lastPushAt && (
          <p className="text-xs text-slate-600" data-testid="consultant-push-status">
            {d.lastStatus === "ok" ? t("cons.lastOk", { at: fmtAt(d.lastPushAt) }) : t("cons.lastError", { at: fmtAt(d.lastPushAt), error: d.lastError ?? "" })}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => save.mutate()} disabled={save.isPending} data-testid="consultant-push-save">
            {t("cons.save")}
          </Button>
          <Button variant="secondary" onClick={() => show.mutate()} disabled={show.isPending}>
            {t("cons.preview")}
          </Button>
          <Button variant="secondary" onClick={() => send.mutate()} disabled={!d?.hasToken || !d.url || send.isPending} data-testid="consultant-push-send">
            {t("cons.sendNow")}
          </Button>
        </div>
        {preview && (
          <div>
            <p className="mb-1 text-xs text-slate-600">{t("cons.previewHint")}</p>
            <pre className="max-h-80 overflow-auto rounded-md bg-slate-50 p-3 text-xs text-slate-800" data-testid="consultant-preview">
              {preview}
            </pre>
          </div>
        )}
      </div>
    </Card>
  );
}
