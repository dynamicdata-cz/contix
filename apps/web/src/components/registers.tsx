import { AssetPicker, PositionSelect, type PickedAsset } from "@/components/pickers";
import { askConfirm } from "@/components/ui/overlay";
import { Badge, Button, Card, CardHeader, Checkbox, EmptyState, ErrorBox, Field, Input, Modal, Select, Textarea, type Tone } from "@/components/ui";
import { api } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { cn, fmtDay } from "@/lib/utils";
import { REGISTER_SPEC, registerDefaults, type MeetingAction, type RegisterEntryDto, type RegisterField, type RegisterKind } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";

/* Evidence bez vlastního modulu (ADR-207): jeden seznam + formulář podle REGISTER_SPEC. */

const CLOSED_TONE: Tone = "slate";

export function RegisterCard({ kind }: { kind: RegisterKind }) {
  const t = useT();
  const can = useCan();
  const qc = useQueryClient();
  const spec = REGISTER_SPEC[kind];
  const key = ["registers", kind];
  const list = useQuery({ queryKey: key, queryFn: () => api.registers.list(spec.path) });
  const [editing, setEditing] = useState<RegisterEntryDto | "new" | null>(null);
  const write = can(spec.write as never);
  const cols = spec.fields.filter((f) => f.list);
  const rows = list.data ?? [];
  return (
    <Card className="mt-6" data-testid={`register-${kind}`}>
      <CardHeader
        title={t.lbl(spec.title)}
        subtitle={`${t.lbl(spec.hint)} (${spec.legal})`}
        action={
          write && (
            <Button variant="secondary" className="px-2.5 py-1.5 text-xs" onClick={() => setEditing("new")}>
              <Plus size={14} /> {t("reg.add")}
            </Button>
          )
        }
      />
      <ErrorBox error={list.error} />
      {rows.length === 0 ? (
        <EmptyState>{t("reg.empty")}</EmptyState>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-2">{t("reg.title")}</th>
                {cols.map((f) => (
                  <th key={f.key} className="px-3 py-2">
                    {t.lbl(f.label)}
                  </th>
                ))}
                <th className="px-3 py-2">{t.lbl(spec.dateLabel)}</th>
                <th className="px-3 py-2">{t.lbl(spec.dueLabel)}</th>
                <th className="px-3 py-2">{t("reg.status")}</th>
                <th className="px-3 py-2">{t("reg.owner")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((x) => {
                const closed = spec.closed.includes(x.status);
                return (
                  <tr key={x.id} className={cn("hover:bg-slate-50", closed && "text-slate-400")}>
                    <td className="px-5 py-2.5">
                      <button type="button" className="text-left font-medium hover:text-brand-700" onClick={() => setEditing(x)}>
                        {x.code && <span className="mr-1.5 text-slate-500">{x.code}</span>}
                        {x.title}
                      </button>
                      {x.assetName && <div className="text-xs text-slate-500">{x.assetName}</div>}
                      {x.due && <div className={cn("text-xs", x.due.overdue ? "text-red-700" : "text-amber-700")}>{t.lbl(x.due.what)}</div>}
                    </td>
                    {cols.map((f) => (
                      <td key={f.key} className="px-3 py-2.5 text-xs text-slate-600">
                        {cellText(t, f, x.data[f.key])}
                      </td>
                    ))}
                    <td className="px-3 py-2.5 text-slate-600">{x.eventDate ? fmtDay(x.eventDate) : "—"}</td>
                    <td className={cn("px-3 py-2.5", x.due?.overdue ? "font-medium text-red-700" : "text-slate-600")}>{x.dueDate ? fmtDay(x.dueDate) : "—"}</td>
                    <td className="px-3 py-2.5">
                      <Badge tone={closed ? CLOSED_TONE : x.due?.overdue ? "red" : "green"}>{t.lbl(spec.statusLabels[x.status] ?? x.status)}</Badge>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{x.ownerPositionName ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {editing && <RegisterModal kind={kind} entry={editing === "new" ? null : editing} edit={write} onClose={() => setEditing(null)} onDone={() => qc.invalidateQueries({ queryKey: key })} />}
    </Card>
  );
}

function cellText(t: ReturnType<typeof useT>, f: RegisterField, v: unknown): string {
  if (v == null || v === "") return "—";
  if (f.type === "select") return t.lbl(f.optionLabels?.[String(v)] ?? String(v));
  if (f.type === "bool") return v ? t("reg.yes") : t("reg.no");
  return String(v);
}

function RegisterModal({ kind, entry, edit, onClose, onDone }: { kind: RegisterKind; entry: RegisterEntryDto | null; edit: boolean; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const spec = REGISTER_SPEC[kind];
  const [f, setF] = useState({
    code: entry?.code ?? "",
    title: entry?.title ?? "",
    eventDate: entry?.eventDate ?? "",
    dueDate: entry?.dueDate ?? "",
    status: entry?.status ?? spec.statuses[0]!,
    ownerPositionId: entry?.ownerPositionId ?? null,
  });
  const [asset, setAsset] = useState<PickedAsset[]>(entry?.assetId ? [{ id: entry.assetId, name: entry.assetName ?? "" }] : []);
  const [data, setData] = useState<Record<string, unknown>>(entry?.data ?? registerDefaults(kind));
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const nz = (v: string) => (v ? v : null);
  const body = () => ({
    ...f,
    code: nz(f.code),
    eventDate: nz(f.eventDate),
    dueDate: nz(f.dueDate),
    assetId: spec.asset ? (asset[0]?.id ?? null) : undefined,
    data: Array.isArray(data.actions) ? { ...data, actions: (data.actions as MeetingAction[]).filter((a) => a.title.trim()) } : data,
  });
  const save = useMutation({
    mutationFn: () => (entry ? api.registers.update(spec.path, entry.id, body()) : api.registers.create(spec.path, body())),
    onSuccess: () => (onDone(), onClose()),
  });
  const del = useMutation({ mutationFn: () => api.registers.remove(spec.path, entry!.id), onSuccess: () => (onDone(), onClose()) });
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={entry ? entry.title : t.lbl(spec.title)}
      footer={
        <>
          {entry && edit && (
            <Button variant="danger" className="mr-auto" aria-label={t("reg.delete")} onClick={async () => (await askConfirm(t("reg.deleteConfirm"))) && del.mutate()}>
              <Trash2 size={14} />
            </Button>
          )}
          {entry && kind === "committee_meeting" && (
            <a href={`/api/registers/committee/${entry.id}/minutes.docx`}>
              <Button variant="secondary">{t("reg.minutesWord")}</Button>
            </a>
          )}
          <Button variant="secondary" onClick={onClose}>
            {t("common.close")}
          </Button>
          {edit && (
            <Button disabled={save.isPending || !f.title.trim()} onClick={() => save.mutate()}>
              {t("reg.save")}
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
        <Field label={t("reg.code")}>
          <Input value={f.code} disabled={!edit} onChange={(e) => set("code", e.target.value)} />
        </Field>
        <Field label={t("reg.title")}>
          <Input value={f.title} disabled={!edit} onChange={(e) => set("title", e.target.value)} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t.lbl(spec.dateLabel)}>
          <Input type="date" value={f.eventDate} disabled={!edit} onChange={(e) => set("eventDate", e.target.value)} />
        </Field>
        <Field label={t.lbl(spec.dueLabel)}>
          <Input type="date" value={f.dueDate} disabled={!edit} onChange={(e) => set("dueDate", e.target.value)} />
        </Field>
        <Field label={t("reg.status")}>
          <Select value={f.status} disabled={!edit} onChange={(e) => set("status", e.target.value)}>
            {spec.statuses.map((s) => (
              <option key={s} value={s}>
                {t.lbl(spec.statusLabels[s] ?? s)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label={t("reg.owner")}>
        <PositionSelect value={f.ownerPositionId} disabled={!edit} onChange={(v) => set("ownerPositionId", v)} />
      </Field>
      {spec.asset && (
        <Field label={t.lbl(spec.asset)}>
          <AssetPicker value={asset} disabled={!edit} onChange={(v) => setAsset(v.slice(-1))} />
        </Field>
      )}
      {spec.fields.map((fd) => (
        <DataField key={fd.key} field={fd} value={data[fd.key]} edit={edit} onChange={(v) => setData((d) => ({ ...d, [fd.key]: v }))} />
      ))}
      <ErrorBox error={save.error ?? del.error} />
    </Modal>
  );
}

function DataField({ field, value, edit, onChange }: { field: RegisterField; value: unknown; edit: boolean; onChange: (v: unknown) => void }) {
  const t = useT();
  const label = t.lbl(field.label);
  switch (field.type) {
    case "textarea":
      return (
        <Field label={label}>
          <Textarea rows={2} value={(value as string) ?? ""} disabled={!edit} onChange={(e) => onChange(e.target.value || null)} />
        </Field>
      );
    case "select":
      return (
        <Field label={label}>
          <Select value={(value as string) ?? ""} disabled={!edit} onChange={(e) => onChange(e.target.value || null)}>
            <option value="">—</option>
            {(field.options ?? []).map((o) => (
              <option key={o} value={o}>
                {t.lbl(field.optionLabels?.[o] ?? o)}
              </option>
            ))}
          </Select>
        </Field>
      );
    case "bool":
      return <Checkbox checked={!!value} disabled={!edit} onChange={(v) => onChange(v)} label={label} />;
    case "number":
      return (
        <Field label={label}>
          <Input type="number" min={0} value={value == null ? "" : String(value)} disabled={!edit} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} />
        </Field>
      );
    case "actions":
      return <ActionsField label={label} value={Array.isArray(value) ? (value as MeetingAction[]) : []} edit={edit} onChange={onChange} />;
    default:
      return (
        <Field label={label}>
          <Input value={(value as string) ?? ""} disabled={!edit} onChange={(e) => onChange(e.target.value || null)} />
        </Field>
      );
  }
}

function ActionsField({ label, value, edit, onChange }: { label: string; value: MeetingAction[]; edit: boolean; onChange: (v: MeetingAction[]) => void }) {
  const t = useT();
  const upd = (i: number, p: Partial<MeetingAction>) => onChange(value.map((a, j) => (j === i ? { ...a, ...p } : a)));
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium text-slate-700">{label}</div>
      {value.map((a, i) => (
        <div key={i} className="grid items-center gap-2 sm:grid-cols-[1fr_12rem_9rem_auto_auto_auto]">
          <Input aria-label={t("reg.actionTitle")} placeholder={t("reg.actionTitle")} value={a.title} disabled={!edit} onChange={(e) => upd(i, { title: e.target.value })} />
          <Input aria-label={t("reg.actionOwner")} placeholder={t("reg.actionOwner")} value={a.owner ?? ""} disabled={!edit} onChange={(e) => upd(i, { owner: e.target.value || null })} />
          <Input aria-label={t("reg.actionDue")} type="date" value={a.due ?? ""} disabled={!edit} onChange={(e) => upd(i, { due: e.target.value || null })} />
          <Checkbox checked={a.done} disabled={!edit} onChange={(v) => upd(i, { done: v })} label={t("reg.actionDone")} />
          {a.taskId && (
            <a href={`/actions?task=${a.taskId}`} className="text-xs text-brand-700 hover:underline" data-testid="reg-action-task" title={t("reg.actionTaskHint")}>
              {t("reg.actionTask")}
            </a>
          )}
          {edit && (
            <Button variant="secondary" className="px-2 py-1" aria-label={t("reg.delete")} onClick={() => onChange(value.filter((_, j) => j !== i))}>
              <Trash2 size={13} />
            </Button>
          )}
        </div>
      ))}
      {edit && (
        <Button variant="secondary" className="px-2.5 py-1.5 text-xs" onClick={() => onChange([...value, { title: "", owner: null, due: null, done: false }])}>
          <Plus size={13} /> {t("reg.addAction")}
        </Button>
      )}
    </div>
  );
}
