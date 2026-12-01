import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Field, Input, Modal, PageHeader, Select, Textarea } from "@/components/ui";
import { askConfirm } from "@/components/ui/overlay";
import { api } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { useDecree } from "@/lib/regime";
import { cn, fmtDay } from "@/lib/utils";
import {
  FRAMEWORKS,
  MATURITY_LEVEL_HINTS,
  MATURITY_LEVEL_LABELS,
  MATURITY_LEVELS,
  maturityGap,
  maturityRadarSvg,
  type FrameworkId,
  type MaturityDto,
  type MaturityLevel,
  type MaturityScore,
  type MaturitySectionDto,
  type MaturityTaskDto,
  TASK_LABELS,
  type TaskStatus,
} from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ListTodo, Plus, Trash2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { IsmsTabs } from "./Isms";

/* ================= Hodnocení zralosti (v1.123, ADR-214) ================= */

const today = () => new Date().toISOString().slice(0, 10);
const LEVEL_TONE = ["red", "red", "amber", "blue", "green", "green"] as const;

export function MaturityPage() {
  const t = useT();
  const can = useCan();
  const qc = useQueryClient();
  const decree = useDecree();
  const [fw, setFw] = useState<FrameworkId>(decree);
  const [selId, setSelId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  // odkaz z úkolu: /isms/maturity?a=<id> (v1.128)
  const [wanted] = useState(() => new URLSearchParams(window.location.search).get("a"));
  const target = useQuery({ queryKey: ["maturity", "one", wanted], queryFn: () => api.isms.maturity.get(wanted!), enabled: !!wanted, retry: false });
  useEffect(() => {
    if (target.data) (setFw(target.data.framework), setSelId(target.data.id));
  }, [target.data]);
  const list = useQuery({ queryKey: ["maturity", fw], queryFn: () => api.isms.maturity.list(fw) });
  const sections = useQuery({ queryKey: ["maturity", "sections", fw], queryFn: () => api.isms.maturity.sections(fw), retry: false });
  const items = list.data ?? [];
  const sel = items.find((x) => x.id === selId) ?? items[0] ?? null;
  const prev = sel ? (items[items.indexOf(sel) + 1] ?? null) : null;
  const frameworks = FRAMEWORKS.filter((f) => f.id !== "zkb");
  return (
    <>
      <PageHeader
        title={t("isms.rizeniIsms")}
        subtitle={t("mat.sub")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Select className="w-auto" value={fw} onChange={(e) => (setFw(e.target.value as FrameworkId), setSelId(null))} aria-label={t("mat.framework")}>
              {frameworks.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.shortName}
                </option>
              ))}
            </Select>
            {can("isms:write") && (
              <Button onClick={() => setCreating(true)} data-testid="maturity-new">
                <Plus size={16} /> {t("mat.new")}
              </Button>
            )}
          </div>
        }
      />
      <IsmsTabs active="maturity" />
      <ErrorBox error={list.error} />
      {items.length > 1 && <History items={items} selected={sel?.id ?? null} onPick={setSelId} />}
      {!list.isLoading && !items.length && (
        <Card>
          <EmptyState>{t("mat.empty")}</EmptyState>
        </Card>
      )}
      {sel && (
        <Editor
          key={sel.id + sel.updatedAt}
          m={sel}
          prev={prev}
          sections={sections.data ?? []}
          canEdit={can("isms:write")}
          onSaved={() => qc.invalidateQueries({ queryKey: ["maturity"] })}
          onDeleted={() => (setSelId(null), qc.invalidateQueries({ queryKey: ["maturity"] }))}
        />
      )}
      {creating && (
        <NewModal
          fw={fw}
          last={items[0] ?? null}
          sections={sections.data ?? []}
          onClose={() => setCreating(false)}
          onCreated={(m) => (setCreating(false), setSelId(m.id), qc.invalidateQueries({ queryKey: ["maturity"] }))}
        />
      )}
    </>
  );
}

function History({ items, selected, onPick }: { items: MaturityDto[]; selected: string | null; onPick: (id: string) => void }) {
  const t = useT();
  return (
    <Card className="mb-6">
      <CardHeader title={t("mat.history")} subtitle={t("mat.historySub")} />
      <div className="flex flex-wrap gap-2 p-4" data-testid="maturity-history">
        {[...items].reverse().map((m) => (
          <button
            key={m.id}
            onClick={() => onPick(m.id)}
            className={cn("rounded-lg border px-3 py-2 text-left text-sm", (selected ?? items[0]?.id) === m.id ? "border-brand-500 bg-brand-50" : "border-slate-200 hover:bg-slate-50")}
          >
            <div className="font-medium">{m.title}</div>
            <div className="text-xs text-slate-500">
              {fmtDay(m.assessedOn)} · {t("mat.avgShort", { cur: m.avgCurrent ?? "—", tgt: m.avgTarget ?? "—" })}
            </div>
          </button>
        ))}
      </div>
    </Card>
  );
}

function LevelSelect({ value, onChange, disabled, label }: { value: number | null; onChange: (v: number | null) => void; disabled?: boolean; label: string }) {
  const t = useT();
  return (
    <Select className="w-auto min-w-[9rem]" value={value == null ? "" : String(value)} disabled={disabled} aria-label={label} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}>
      <option value="">—</option>
      {MATURITY_LEVELS.map((l) => (
        <option key={l} value={l} title={t.lbl(MATURITY_LEVEL_HINTS[l])}>
          {l} – {t.lbl(MATURITY_LEVEL_LABELS[l])}
        </option>
      ))}
    </Select>
  );
}

function Editor({
  m,
  prev,
  sections,
  canEdit,
  onSaved,
  onDeleted,
}: {
  m: MaturityDto;
  prev: MaturityDto | null;
  sections: MaturitySectionDto[];
  canEdit: boolean;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const t = useT();
  const [scores, setScores] = useState<MaturityScore[]>(m.scores);
  const [dirty, setDirty] = useState(false);
  useEffect(() => setScores(m.scores), [m.scores]);
  const by = useMemo(() => new Map(scores.map((s) => [s.section, s])), [scores]);
  const pby = useMemo(() => new Map((prev?.scores ?? []).map((s) => [s.section, s])), [prev]);
  const rows = sections.length ? sections : m.scores.map((s) => ({ section: s.section, title: "", compliance: null, assessed: 0, applicable: 0, suggested: null }));
  const set = (section: string, patch: Partial<MaturityScore>) => {
    setDirty(true);
    setScores((cur) => {
      const old = cur.find((s) => s.section === section) ?? { section, current: null, target: null };
      const next = { ...old, ...patch };
      return cur.some((s) => s.section === section) ? cur.map((s) => (s.section === section ? next : s)) : [...cur, next];
    });
  };
  const qc = useQueryClient();
  const taskQ = useQuery({ queryKey: ["maturity", "tasks", m.id], queryFn: () => api.isms.maturity.tasks(m.id) });
  const taskBy = useMemo(() => {
    const out = new Map<string, MaturityTaskDto>();
    for (const x of taskQ.data ?? []) if (x.status !== "cancelled") out.set(x.section, x);
    return out;
  }, [taskQ.data]);
  const mkTasks = useMutation({
    mutationFn: (sections?: string[]) => api.isms.maturity.createTasks(m.id, { sections }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["maturity", "tasks", m.id] }),
  });
  // úkoly se zakládají z uloženého hodnocení – při neuložených změnách nejdřív uložit
  const gapsWithoutTask = m.scores.filter((s) => s.target != null && (s.current ?? 0) < s.target && !taskBy.has(s.section));
  const save = useMutation({ mutationFn: () => api.isms.maturity.update(m.id, { scores }), onSuccess: () => (setDirty(false), onSaved()) });
  const remove = useMutation({ mutationFn: () => api.isms.maturity.remove(m.id), onSuccess: onDeleted });
  const applySuggested = () => {
    for (const s of sections) if (s.suggested != null && by.get(s.section)?.current == null) set(s.section, { current: s.suggested });
  };
  const svg = maturityRadarSvg(
    rows.map((r) => r.section),
    [
      { label: t("mat.target"), values: rows.map((r) => by.get(r.section)?.target ?? null), color: "#94a3b8", dashed: true },
      ...(prev ? [{ label: t("mat.previous"), values: rows.map((r) => pby.get(r.section)?.current ?? null), color: "#f59e0b", dashed: true }] : []),
      { label: t("mat.current"), values: rows.map((r) => by.get(r.section)?.current ?? null), color: "#2563eb", fill: true },
    ],
    { text: "currentColor", grid: "rgba(148,163,184,0.35)" },
  );
  const day = today();
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_440px]">
      <Card className="overflow-hidden" data-testid="maturity-table">
        <CardHeader
          title={`${m.title} · ${fmtDay(m.assessedOn)}`}
          subtitle={t("mat.avgLine", { cur: m.avgCurrent ?? "—", tgt: m.avgTarget ?? "—" })}
          action={
            <div className="flex flex-wrap gap-2">
              <a href={`/api/isms/maturity/${m.id}/report.html`} target="_blank" rel="noopener">
                <Button variant="secondary">{t("mat.print")}</Button>
              </a>
              <a href={`/api/isms/maturity/${m.id}/report.docx`}>
                <Button variant="secondary">{t("mat.word")}</Button>
              </a>
              {canEdit && (
                <Button variant="secondary" onClick={async () => (await askConfirm(t("mat.confirmDelete"))) && remove.mutate()} aria-label={t("mat.delete")}>
                  <Trash2 size={16} />
                </Button>
              )}
            </div>
          }
        />
        <ErrorBox error={save.error ?? remove.error ?? mkTasks.error} />
        {canEdit && gapsWithoutTask.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-2 text-xs text-slate-600">
            <span>{dirty ? t("mat.tasksSaveFirst") : t("mat.tasksHint", { n: gapsWithoutTask.length })}</span>
            <Button variant="secondary" disabled={dirty || mkTasks.isPending} onClick={() => mkTasks.mutate(undefined)} data-testid="maturity-tasks-all">
              <ListTodo size={16} /> {t("mat.tasksAll", { n: gapsWithoutTask.length })}
            </Button>
          </div>
        )}
        {canEdit && sections.some((s) => s.suggested != null) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-5 py-2 text-xs text-slate-600">
            <span>{t("mat.suggestHint")}</span>
            <Button variant="secondary" onClick={applySuggested}>
              {t("mat.applySuggested")}
            </Button>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-2">{t("mat.col.section")}</th>
                <th className="px-3 py-2">{t("mat.col.compliance")}</th>
                {prev && <th className="px-3 py-2">{t("mat.previous")}</th>}
                <th className="px-3 py-2">{t("mat.current")}</th>
                <th className="px-3 py-2">{t("mat.target")}</th>
                <th className="px-3 py-2">{t("mat.col.targetDate")}</th>
                <th className="px-3 py-2">{t("mat.col.note")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const s = by.get(r.section);
                const gap = s ? maturityGap(s) : null;
                const late = !!(s?.targetDate && s.targetDate < day && s.target != null && (s.current ?? 0) < s.target);
                return (
                  <tr key={r.section} className="align-top hover:bg-slate-50">
                    <td className="px-5 py-2.5">
                      <div className="font-medium">{r.section}</div>
                      <div className="text-xs text-slate-500">{r.title}</div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">
                      {r.compliance == null ? "—" : `${r.compliance} %`}
                      {r.applicable > 0 && <div className="text-slate-400">{t("mat.assessedOf", { n: r.assessed, total: r.applicable })}</div>}
                      {r.suggested != null && <div>{t("mat.suggested", { n: r.suggested })}</div>}
                    </td>
                    {prev && <td className="px-3 py-2.5 tabular-nums text-slate-500">{pby.get(r.section)?.current ?? "—"}</td>}
                    <td className="px-3 py-2.5">
                      <LevelSelect label={`${r.section} – ${t("mat.current")}`} value={s?.current ?? null} disabled={!canEdit} onChange={(v) => set(r.section, { current: v })} />
                    </td>
                    <td className="px-3 py-2.5">
                      <LevelSelect label={`${r.section} – ${t("mat.target")}`} value={s?.target ?? null} disabled={!canEdit} onChange={(v) => set(r.section, { target: v })} />
                      {gap != null && gap > 0 && (
                        <div className="mt-1">
                          <Badge tone={gap >= 2 ? "red" : "amber"}>{t("mat.gap", { n: gap })}</Badge>
                        </div>
                      )}
                      {taskBy.get(r.section) ? (
                        <Link to="/actions" search={{ task: taskBy.get(r.section)!.taskId } as never} className="mt-1 block text-xs text-brand-700 hover:underline" data-testid="maturity-task-link">
                          {taskBy.get(r.section)!.code} · {t.lbl(TASK_LABELS.status[taskBy.get(r.section)!.status as TaskStatus] ?? taskBy.get(r.section)!.status)}
                        </Link>
                      ) : (
                        canEdit &&
                        !dirty &&
                        gap != null &&
                        gap > 0 && (
                          <button className="mt-1 block text-xs text-brand-700 hover:underline" onClick={() => mkTasks.mutate([r.section])} disabled={mkTasks.isPending}>
                            {t("mat.taskOne")}
                          </button>
                        )
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <Input type="date" className="w-36" value={s?.targetDate ?? ""} disabled={!canEdit} aria-label={`${r.section} – ${t("mat.col.targetDate")}`} onChange={(e) => set(r.section, { targetDate: e.target.value || null })} />
                      {late && <div className="mt-1 text-xs text-red-600">{t("mat.late")}</div>}
                    </td>
                    <td className="px-3 py-2.5">
                      <Textarea rows={1} className="min-w-[12rem]" value={s?.note ?? ""} disabled={!canEdit} aria-label={`${r.section} – ${t("mat.col.note")}`} onChange={(e) => set(r.section, { note: e.target.value })} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {canEdit && (
          <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
            {dirty && <span className="self-center text-xs text-amber-700">{t("mat.unsaved")}</span>}
            <Button onClick={() => save.mutate()} disabled={!dirty || save.isPending} data-testid="maturity-save">
              {t("mat.save")}
            </Button>
          </div>
        )}
      </Card>
      <Card className="h-fit">
        <CardHeader title={t("mat.radar")} subtitle={rows.length < 3 ? t("mat.radarFew") : t("mat.radarSub")} />
        <div className="flex justify-center p-4 text-slate-700" data-testid="maturity-radar" dangerouslySetInnerHTML={{ __html: svg }} />
        <ul className="space-y-1 border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
          {MATURITY_LEVELS.map((l: MaturityLevel) => (
            <li key={l}>
              <Badge tone={LEVEL_TONE[l]}>{l}</Badge> <strong>{t.lbl(MATURITY_LEVEL_LABELS[l])}</strong> – {t.lbl(MATURITY_LEVEL_HINTS[l])}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function NewModal({
  fw,
  last,
  sections,
  onClose,
  onCreated,
}: {
  fw: FrameworkId;
  last: MaturityDto | null;
  sections: MaturitySectionDto[];
  onClose: () => void;
  onCreated: (m: MaturityDto) => void;
}) {
  const t = useT();
  const [title, setTitle] = useState(t("mat.defaultTitle", { year: new Date().getFullYear() }));
  const [assessedOn, setAssessedOn] = useState(today());
  const [note, setNote] = useState("");
  const [from, setFrom] = useState<"last" | "suggested" | "empty">(last ? "last" : sections.some((s) => s.suggested != null) ? "suggested" : "empty");
  const create = useMutation({
    mutationFn: () => {
      const scores: MaturityScore[] =
        from === "last" && last
          ? last.scores.map((s) => ({ ...s }))
          : from === "suggested"
            ? sections.map((s) => ({ section: s.section, current: s.suggested, target: null }))
            : [];
      return api.isms.maturity.create({ framework: fw, title, assessedOn, note: note || null, scores });
    },
    onSuccess: onCreated,
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={t("mat.new")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("mat.cancel")}
          </Button>
          <Button onClick={() => create.mutate()} disabled={!title.trim() || create.isPending} data-testid="maturity-create">
            {t("mat.create")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <ErrorBox error={create.error} />
        <Field label={t("mat.title")}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={t("mat.assessedOn")}>
          <Input type="date" value={assessedOn} onChange={(e) => setAssessedOn(e.target.value)} />
        </Field>
        <Field label={t("mat.startFrom")}>
          <Select value={from} onChange={(e) => setFrom(e.target.value as typeof from)}>
            {last && <option value="last">{t("mat.fromLast", { title: last.title })}</option>}
            <option value="suggested">{t("mat.fromSuggested")}</option>
            <option value="empty">{t("mat.fromEmpty")}</option>
          </Select>
        </Field>
        <Field label={t("mat.note")}>
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
