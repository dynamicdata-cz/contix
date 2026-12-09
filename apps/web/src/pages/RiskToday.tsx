/* Moje rizika dnes (v1.182, ADR-269): co má vlastník rizika rozhodnout nebo zapsat – akce přímo na stránce. */
import { useRiskNav } from "@/components/riskNav";
import { RiskLevelBadge } from "@/components/risk";
import { Button, Card, CardHeader, EmptyState, ErrorBox, Input, PageHeader } from "@/components/ui";
import { toast } from "@/components/ui/overlay";
import { api } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { fmtDay } from "@/lib/utils";
import type { RiskTodayDto, RiskTodayRef } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";

export function RiskTodayPage() {
  const t = useT();
  const riskNav = useRiskNav();
  const can = useCan();
  const [all, setAll] = useState(false);
  const q = useQuery({ queryKey: ["risks", "today", all], queryFn: () => api.risks.today(all) });
  const d = q.data;
  const total = d ? d.review.length + d.kris.length + d.actions.length + d.decide.length : 0;
  return (
    <>
      <PageHeader
        nav={riskNav}
        title={t("rtd.title")}
        subtitle={t("rtd.subtitle")}
        actions={
          can("risks:write") ? (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" className="size-4" checked={all} onChange={(e) => setAll(e.target.checked)} data-testid="risk-today-all" />
              {t("rtd.all")}
            </label>
          ) : null
        }
      />
      <ErrorBox error={q.error} />
      {!d ? (
        <p className="text-sm text-slate-500">{t("common.loading")}</p>
      ) : total === 0 ? (
        <Card className="p-6" data-testid="risk-today-empty">
          <EmptyState>{d.scope === "mine" && !d.ownsPositions ? t("rtd.noPositions") : t("rtd.nothing")}</EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {d.review.length > 0 && <ReviewCard items={d.review} />}
          {d.kris.length > 0 && <KriCard items={d.kris} />}
          {d.actions.length > 0 && <ActionsCard items={d.actions} />}
          {d.decide.length > 0 && <DecideCard items={d.decide} />}
        </div>
      )}
    </>
  );
}

function RiskLink({ r }: { r: RiskTodayRef }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <RiskLevelBadge level={r.level ?? "unassessed"} />
      <Link to="/risks/$riskId" params={{ riskId: r.id }} className="font-medium text-slate-800 hover:underline [overflow-wrap:anywhere]">
        {r.code ? `${r.code} ` : ""}
        {r.name}
      </Link>
    </span>
  );
}

function Section({ title, sub, testid, children }: { title: string; sub: string; testid: string; children: ReactNode }) {
  return (
    <Card data-testid={testid}>
      <CardHeader title={title} subtitle={sub} />
      <ul className="divide-y divide-slate-100">{children}</ul>
    </Card>
  );
}

function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["risks"] });
}

function ReviewCard({ items }: { items: RiskTodayDto["review"] }) {
  const t = useT();
  return (
    <Section title={t("rtd.review.title", { n: items.length })} sub={t("rtd.review.sub")} testid="risk-today-review">
      {items.map((x) => (
        <ReviewRow key={x.risk.id} x={x} />
      ))}
    </Section>
  );
}

function ReviewRow({ x }: { x: RiskTodayDto["review"][number] }) {
  const t = useT();
  const refresh = useRefresh();
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(false);
  const confirm = useMutation({
    mutationFn: () => api.risks.review(x.risk.id, note),
    onSuccess: () => (toast(t("rtd.review.confirmed")), refresh()),
  });
  return (
    <li className="space-y-2 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <RiskLink r={x.risk} />
        <span className="text-xs text-amber-700">{x.triggers ? t("rtd.review.triggers", { n: x.triggers }) : t("rtd.review.due")}</span>
      </div>
      {open ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("rtd.review.notePh")} className="min-w-64 flex-1" aria-label={t("rtd.review.notePh")} />
          <Button onClick={() => confirm.mutate()} disabled={note.trim().length < 5 || confirm.isPending}>
            {t("rtd.review.confirm")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {t("rtd.review.unchanged")}
          </Button>
          <Link to="/risks/$riskId" params={{ riskId: x.risk.id }}>
            <Button variant="secondary">{t("rtd.review.reassess")}</Button>
          </Link>
        </div>
      )}
      <ErrorBox error={confirm.error} />
    </li>
  );
}

function KriCard({ items }: { items: RiskTodayDto["kris"] }) {
  const t = useT();
  return (
    <Section title={t("rtd.kri.title", { n: items.length })} sub={t("rtd.kri.sub")} testid="risk-today-kri">
      {items.map((k) => (
        <KriRow key={k.id} k={k} />
      ))}
    </Section>
  );
}

function KriRow({ k }: { k: RiskTodayDto["kris"][number] }) {
  const t = useT();
  const refresh = useRefresh();
  const [v, setV] = useState("");
  const save = useMutation({
    mutationFn: () => api.risks.addKriValue(k.id, { measuredAt: new Date().toISOString().slice(0, 10), value: Number(v.replace(",", ".")) }),
    onSuccess: () => (toast(t("rtd.kri.saved")), refresh()),
  });
  const ok = v.trim() !== "" && Number.isFinite(Number(v.replace(",", ".")));
  return (
    <li className="space-y-2 px-4 py-3">
      <div className="text-sm font-medium text-slate-800">{k.name}</div>
      <div className="text-xs text-slate-500">
        <RiskLink r={k.risk} /> · {k.last ? t("rtd.kri.last", { v: k.last.value, unit: k.unit ?? "", at: fmtDay(k.last.measuredAt) }) : t("rtd.kri.never")}
      </div>
      <div className="flex items-center gap-2">
        <Input value={v} onChange={(e) => setV(e.target.value)} inputMode="decimal" className="w-32" aria-label={t("rtd.kri.value", { name: k.name })} data-testid={`risk-today-kri-${k.id}`} />
        {k.unit && <span className="text-sm text-slate-500">{k.unit}</span>}
        <Button onClick={() => save.mutate()} disabled={!ok || save.isPending}>
          {t("rtd.kri.save")}
        </Button>
      </div>
      <ErrorBox error={save.error} />
    </li>
  );
}

function ActionsCard({ items }: { items: RiskTodayDto["actions"] }) {
  const t = useT();
  const refresh = useRefresh();
  const done = useMutation({ mutationFn: (id: string) => api.risks.updateAction(id, { status: "done" }), onSuccess: () => (toast(t("rtd.act.doneToast")), refresh()) });
  return (
    <Section title={t("rtd.act.title", { n: items.length })} sub={t("rtd.act.sub")} testid="risk-today-actions">
      {items.map((a) => (
        <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-800 [overflow-wrap:anywhere]">{a.title}</div>
            <div className="text-xs text-slate-500">
              <span className="text-rose-700">{t("rtd.act.due", { d: fmtDay(a.dueDate) })}</span> · <RiskLink r={a.risk} />
            </div>
          </div>
          <Button variant="secondary" onClick={() => done.mutate(a.id)} disabled={done.isPending}>
            {t("rtd.act.done")}
          </Button>
        </li>
      ))}
      <ErrorBox error={done.error} />
    </Section>
  );
}

function DecideCard({ items }: { items: RiskTodayDto["decide"] }) {
  const t = useT();
  return (
    <Section title={t("rtd.decide.title", { n: items.length })} sub={t("rtd.decide.sub")} testid="risk-today-decide">
      {items.map((x) => (
        <li key={x.risk.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <RiskLink r={x.risk} />
          <Link to="/risks/$riskId" params={{ riskId: x.risk.id }}>
            <Button variant="secondary">{t("rtd.decide.go")}</Button>
          </Link>
        </li>
      ))}
    </Section>
  );
}
