/**
 * Zkušební kontrola (v1.232, ADR-304): „generálka“ před kontrolou NÚKIB nebo auditem. CONTIX se zachová
 * jako kontrolor – náhodně vybere požadavky, ke každému chce důkaz a navrhne zjištění; výstupem je protokol.
 */
import { auditNav } from "@/components/moduleNav";
import { Badge, Button, Card, CardHeader, Checkbox, EmptyState, ErrorBox, Field, Modal, PageHeader, Select, Textarea, type Tone } from "@/components/ui";
import { askConfirm } from "@/components/ui/overlay";
import { api } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { INSPECTION_VERDICTS, type InspectionDto, type InspectionItemDto, type InspectionVerdict } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Gavel, Printer, Trash2 } from "lucide-react";
import { useState } from "react";

const TONE: Record<InspectionVerdict, Tone> = { fulfilled: "green", partial: "amber", not_fulfilled: "red", not_evidenced: "red" };

export function InspectionsPage() {
  const t = useT();
  const can = useCan();
  const q = useQuery({ queryKey: ["inspections"], queryFn: api.inspections.list });
  const [creating, setCreating] = useState(false);
  return (
    <>
      <PageHeader
        nav={auditNav(t)}
        title={t("insp.title")}
        subtitle={t("insp.subtitle")}
        actions={
          can("controls:write") && (
            <Button onClick={() => setCreating(true)} data-testid="insp-new">
              <Gavel size={16} /> {t("insp.new")}
            </Button>
          )
        }
      />
      <ErrorBox error={q.error} />
      <Card className="overflow-x-auto" data-testid="inspections">
        {q.data?.length === 0 ? (
          <EmptyState>{t("insp.empty")}</EmptyState>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2">{t("insp.col.title")}</th>
                <th className="px-3 py-2">{t("insp.col.date")}</th>
                <th className="px-3 py-2">{t("insp.col.status")}</th>
                <th className="px-3 py-2">{t("insp.col.result")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {q.data?.map((x) => (
                <tr key={x.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5">
                    <Link to="/inspections/$inspectionId" params={{ inspectionId: x.id }} className="font-medium text-slate-900 hover:text-brand-700">
                      <span className="mr-1.5 text-slate-500">{x.code}</span>
                      {x.title}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{x.createdAt.slice(0, 10)}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={x.status === "done" ? "green" : "blue"}>{t(`insp.status.${x.status}`)}</Badge>
                  </td>
                  <td className="px-3 py-2.5">
                    <ScoreLine s={x.summary} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {creating && <NewInspection onClose={() => setCreating(false)} />}
    </>
  );
}

function ScoreLine({ s }: { s: InspectionDto["summary"] }) {
  const t = useT();
  return (
    <span className="text-xs text-slate-600">
      {s.score != null ? <b className="mr-2 text-slate-900">{s.score} %</b> : null}
      {t("insp.counts", { f: s.byVerdict.fulfilled, p: s.byVerdict.partial, n: s.byVerdict.not_fulfilled + s.byVerdict.not_evidenced })}
    </span>
  );
}

function NewInspection({ onClose }: { onClose: () => void }) {
  const t = useT();
  const nav = useNavigate();
  const [size, setSize] = useState(15);
  const [focus, setFocus] = useState<"all" | "weak">("all");
  const m = useMutation({ mutationFn: () => api.inspections.create({ sampleSize: size, focus }), onSuccess: (d) => nav({ to: "/inspections/$inspectionId", params: { inspectionId: d.id } }) });
  return (
    <Modal
      open
      onClose={onClose}
      title={t("insp.new")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("common.cancelAction")}
          </Button>
          <Button onClick={() => m.mutate()} disabled={m.isPending} data-testid="insp-start">
            {t("insp.start")}
          </Button>
        </>
      }
    >
      <p className="text-sm text-slate-600">{t("insp.newIntro")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("insp.size")}>
          <Select value={String(size)} onChange={(e) => setSize(Number(e.target.value))}>
            {[10, 15, 20, 30].map((n) => (
              <option key={n} value={n}>
                {t("insp.sizeN", { n })}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("insp.focus")}>
          <Select value={focus} onChange={(e) => setFocus(e.target.value as "all" | "weak")}>
            <option value="all">{t("insp.focus.all")}</option>
            <option value="weak">{t("insp.focus.weak")}</option>
          </Select>
        </Field>
      </div>
      <ErrorBox error={m.error} />
    </Modal>
  );
}

export function InspectionDetailPage() {
  const t = useT();
  const can = useCan();
  const qc = useQueryClient();
  const nav = useNavigate();
  const { inspectionId } = useParams({ strict: false }) as { inspectionId: string };
  const q = useQuery({ queryKey: ["inspections", inspectionId], queryFn: () => api.inspections.get(inspectionId) });
  const [idx, setIdx] = useState(0);
  const [finishing, setFinishing] = useState(false);
  const del = useMutation({ mutationFn: () => api.inspections.remove(inspectionId), onSuccess: () => nav({ to: "/inspections" }) });
  const d = q.data;
  if (q.error) return <ErrorBox error={q.error} />;
  if (!d) return <p className="text-sm text-slate-500">{t("common.loading")}</p>;
  const item = d.items[Math.min(idx, d.items.length - 1)]!;
  const running = d.status === "running" && can("controls:write");
  return (
    <>
      <PageHeader
        title={`${d.code} ${d.title}`}
        meta={
          <Link to="/inspections" className="text-sm text-brand-700 hover:underline">
            ← {t("insp.title")}
          </Link>
        }
        subtitle={t("insp.detailSub", { fw: d.framework, n: d.summary.total, date: d.createdAt.slice(0, 10) })}
        actions={
          <>
            <a href={`/api/inspections/${d.id}/protocol.html`} target="_blank" rel="noreferrer">
              <Button variant="secondary">
                <Printer size={15} /> {t("insp.protocol")}
              </Button>
            </a>
            {running && (
              <Button onClick={() => setFinishing(true)} data-testid="insp-finish">
                {t("insp.finish")}
              </Button>
            )}
            {can("controls:write") && (
              <Button
                variant="secondary"
                onClick={async () => {
                  if (await askConfirm(t("insp.deleteConfirm"), { danger: true })) del.mutate();
                }}
                aria-label={t("insp.delete")}
              >
                <Trash2 size={15} />
              </Button>
            )}
          </>
        }
      />
      <Card className="mb-6 p-5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="text-3xl font-semibold text-slate-900" data-testid="insp-score">
            {d.summary.score != null ? `${d.summary.score} %` : "—"}
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            {INSPECTION_VERDICTS.map((v) => (
              <Badge key={v} tone={TONE[v]}>
                {t(`insp.v.${v}`)}: {d.summary.byVerdict[v]}
              </Badge>
            ))}
          </div>
          <div className="ml-auto text-xs text-slate-500">{t("insp.answered", { a: d.summary.answered, n: d.summary.total })}</div>
        </div>
        <div className="mt-4 flex flex-wrap gap-1" data-testid="insp-strip">
          {d.items.map((i, k) => {
            const v = i.verdict ?? i.auto.verdict;
            return (
              <button
                key={i.id}
                type="button"
                onClick={() => setIdx(k)}
                title={i.ref}
                className={cn(
                  "h-7 w-7 rounded text-xs font-medium ring-1",
                  k === idx ? "ring-2 ring-brand-600" : "ring-slate-200",
                  v === "fulfilled" ? "bg-emerald-50 text-emerald-800" : v === "partial" ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-800",
                  i.verdict == null && "opacity-60",
                )}
              >
                {k + 1}
              </button>
            );
          })}
        </div>
      </Card>
      <ItemCard key={item.id} d={d} item={item} running={running} onPrev={idx > 0 ? () => setIdx(idx - 1) : undefined} onNext={idx < d.items.length - 1 ? () => setIdx(idx + 1) : undefined} />
      {finishing && <FinishModal d={d} onClose={() => setFinishing(false)} onDone={() => qc.invalidateQueries({ queryKey: ["inspections"] })} />}
    </>
  );
}

function ItemCard({ d, item, running, onPrev, onNext }: { d: InspectionDto; item: InspectionItemDto; running: boolean; onPrev?: () => void; onNext?: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [answer, setAnswer] = useState(item.answer);
  const save = useMutation({
    mutationFn: (verdict: InspectionVerdict | null) => api.inspections.answer(d.id, item.id, { verdict, answer }),
    onSuccess: (x) => {
      qc.setQueryData(["inspections", d.id], x);
      onNext?.();
    },
  });
  const current = item.verdict ?? item.auto.verdict;
  return (
    <Card data-testid="insp-item">
      <CardHeader
        title={t("insp.q", { n: item.order + 1, ref: item.ref })}
        subtitle={item.sectionTitle}
        action={
          <div className="flex gap-1">
            <Button variant="secondary" disabled={!onPrev} onClick={onPrev} aria-label={t("insp.prev")}>
              <ChevronLeft size={15} />
            </Button>
            <Button variant="secondary" disabled={!onNext} onClick={onNext} aria-label={t("insp.next")}>
              <ChevronRight size={15} />
            </Button>
          </div>
        }
      />
      <div className="space-y-4 p-5">
        <blockquote className="rounded-md border-l-4 border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-800">{item.text}</blockquote>
        <p className="text-sm font-medium text-slate-900">{t("insp.ask")}</p>

        <div className="grid gap-4 lg:grid-cols-3">
          <Basis title={t("insp.b.controls")} empty={t("insp.b.none")}>
            {item.controls.map((c) => (
              <Link key={c.id} to="/controls/$controlId" params={{ controlId: c.id }} className="block text-brand-700 hover:underline">
                {c.code ? `${c.code} ` : ""}
                {c.name}
              </Link>
            ))}
          </Basis>
          <Basis title={t("insp.b.documents")} empty={t("insp.b.none")}>
            {item.documents.map((x) => (
              <Link key={x.id} to="/policies/$policyId" params={{ policyId: x.id }} className="block text-brand-700 hover:underline">
                {x.code ? `${x.code} ` : ""}
                {x.title}
                {x.status !== "active" && <span className="ml-1 text-xs text-amber-700">({t("insp.draft")})</span>}
              </Link>
            ))}
          </Basis>
          <Basis title={t("insp.b.evidence")} empty={t("insp.b.none")}>
            {item.evidence.map((x) => (
              <div key={x.id}>
                {x.title}
                {x.validUntil && <span className={cn("ml-1 text-xs", x.validUntil < new Date().toISOString().slice(0, 10) ? "text-red-700" : "text-slate-500")}>({t("insp.validUntil", { d: x.validUntil })})</span>}
              </div>
            ))}
          </Basis>
        </div>

        <div className="rounded-md bg-slate-50 p-4" data-testid="insp-auto">
          <div className="mb-1 flex items-center gap-2 text-sm">
            <span className="font-medium text-slate-900">{t("insp.autoTitle")}</span>
            <Badge tone={TONE[item.auto.verdict]}>{t(`insp.v.${item.auto.verdict}`)}</Badge>
          </div>
          <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-700">
            {item.auto.reasons.map((r) => (
              <li key={r}>{t(`insp.reason.${r}`)}</li>
            ))}
          </ul>
        </div>

        {running ? (
          <>
            <Field label={t("insp.answer")} hint={t("insp.answerHint")}>
              <Textarea rows={3} value={answer} onChange={(e) => setAnswer(e.target.value)} data-testid="insp-answer" />
            </Field>
            <div className="flex flex-wrap gap-2">
              {INSPECTION_VERDICTS.map((v) => (
                <Button key={v} variant={current === v && item.verdict != null ? "primary" : "secondary"} onClick={() => save.mutate(v)} disabled={save.isPending} data-testid={`insp-v-${v}`}>
                  {t(`insp.v.${v}`)}
                </Button>
              ))}
            </div>
            <ErrorBox error={save.error} />
          </>
        ) : (
          <div className="text-sm">
            <span className="mr-2 text-slate-500">{t("insp.final")}</span>
            <Badge tone={TONE[current]}>{t(`insp.v.${current}`)}</Badge>
            {item.answer && <p className="mt-2 text-slate-700">{item.answer}</p>}
          </div>
        )}
      </div>
    </Card>
  );
}

function Basis({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <div className="rounded-md border border-slate-200 p-3 text-sm">
      <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{title}</div>
      {children.length ? children : <div className="text-red-700">{empty}</div>}
    </div>
  );
}

function FinishModal({ d, onClose, onDone }: { d: InspectionDto; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const [note, setNote] = useState("");
  const [tasks, setTasks] = useState(true);
  const bad = d.items.filter((i) => ["not_fulfilled", "not_evidenced"].includes(i.verdict ?? i.auto.verdict)).length;
  const m = useMutation({
    mutationFn: () => api.inspections.finish(d.id, { note, createTasks: tasks }),
    onSuccess: () => {
      onDone();
      onClose();
    },
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={t("insp.finish")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("common.cancelAction")}
          </Button>
          <Button onClick={() => m.mutate()} disabled={m.isPending} data-testid="insp-finish-confirm">
            {t("insp.finish")}
          </Button>
        </>
      }
    >
      <p className="text-sm text-slate-600">{t("insp.finishIntro", { open: d.summary.total - d.summary.answered })}</p>
      <Field label={t("insp.note")}>
        <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {bad > 0 && <Checkbox checked={tasks} onChange={setTasks} label={t("insp.createTasks", { n: bad })} />}
      <ErrorBox error={m.error} />
    </Modal>
  );
}
