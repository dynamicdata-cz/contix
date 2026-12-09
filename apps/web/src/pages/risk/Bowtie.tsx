/* Bow-tie diagram rizika (v1.169, ADR-256): příčiny → událost → následky, preventivní bariéry vlevo, zmírňující vpravo. */
import { Term } from "@/components/term";
import { RiskLevelBadge } from "@/components/risk";
import { Button, Card, CardHeader, Input, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { toast } from "@/components/ui/overlay";
import { useT } from "@/lib/i18n";
import { cn, fmtDate } from "@/lib/utils";
import { RISK_SCENARIO_LABELS, type BarrierEffectiveness, type BarrierEvidence, type BowtieBarrier, type BowtieDto, type BowtieItem, type BowtieSide } from "@contix/shared";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, ShieldCheck, Trash2, Zap } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

export function BowtieCard({ riskId, canEdit }: { riskId: string; canEdit: boolean }) {
  const t = useT();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["risks", riskId, "bowtie"], queryFn: () => api.risks.bowtie(riskId) });
  const [edit, setEdit] = useState<null | { causes: string[]; consequences: string[]; barriers: Record<string, BowtieSide | null> }>(null);
  const save = useMutation({
    mutationFn: () => api.risks.saveBowtie(riskId, { causes: edit!.causes.filter((x) => x.trim()), consequences: edit!.consequences.filter((x) => x.trim()), barriers: edit!.barriers }),
    onSuccess: (d) => {
      qc.setQueryData(["risks", riskId, "bowtie"], d);
      setEdit(null);
    },
  });
  const d = q.data;
  const start = () =>
    d &&
    setEdit({
      causes: d.causes.filter((x) => !x.auto).map((x) => x.text),
      consequences: d.consequences.filter((x) => !x.auto).map((x) => x.text),
      barriers: Object.fromEntries(d.barriers.map((b) => [b.id, b.side])),
    });
  return (
    <Card className="lg:col-span-2" data-testid="risk-bowtie">
      <CardHeader
        title={t("rsk.bt.title")}
        subtitle={t("rsk.bt.sub")}
        action={
          canEdit && d ? (
            edit ? (
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setEdit(null)}>
                  {t("common.cancelAction")}
                </Button>
                <Button onClick={() => save.mutate()} disabled={save.isPending} data-testid="risk-bowtie-save">
                  {t("rsk.bt.save")}
                </Button>
              </div>
            ) : (
              <Button variant="secondary" onClick={start} data-testid="risk-bowtie-edit">
                {t("rsk.bt.editBtn")}
              </Button>
            )
          ) : null
        }
      />
      <div className="p-4">
        {!d ? (
          <p className="text-sm text-slate-500">{t("common.loading")}</p>
        ) : edit ? (
          <BowtieEditor d={d} edit={edit} onChange={setEdit} />
        ) : (
          <BowtieDiagram d={d} />
        )}
      </div>
    </Card>
  );
}

const sideOf = (bs: BowtieBarrier[], s: BowtieSide) => bs.filter((b) => b.side === s);

/** Diagram: HTML boxy v pěti sloupcích, spojnice v SVG vrstvě za nimi (přepočet při změně velikosti). */
export function BowtieDiagram({ d }: { d: BowtieDto }) {
  const t = useT();
  const wrap = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<{ d: string; side: "l" | "r" }[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const draw = () => {
      const box = el.getBoundingClientRect();
      const ev = el.querySelector<HTMLElement>("[data-bt=event]")?.getBoundingClientRect();
      if (!ev) return;
      const ey = ev.top + ev.height / 2 - box.top;
      const out: { d: string; side: "l" | "r" }[] = [];
      el.querySelectorAll<HTMLElement>("[data-bt=cause]").forEach((n) => {
        const r = n.getBoundingClientRect();
        const x1 = r.right - box.left, y1 = r.top + r.height / 2 - box.top, x2 = ev.left - box.left;
        const mx = (x1 + x2) / 2;
        out.push({ d: `M${x1},${y1} C${mx},${y1} ${mx},${ey} ${x2},${ey}`, side: "l" });
      });
      el.querySelectorAll<HTMLElement>("[data-bt=cons]").forEach((n) => {
        const r = n.getBoundingClientRect();
        const x1 = ev.right - box.left, x2 = r.left - box.left, y2 = r.top + r.height / 2 - box.top;
        const mx = (x1 + x2) / 2;
        out.push({ d: `M${x1},${ey} C${mx},${ey} ${mx},${y2} ${x2},${y2}`, side: "r" });
      });
      setSize({ w: el.scrollWidth, h: el.scrollHeight });
      setPaths(out);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => ro.disconnect();
  }, [d]);
  const prev = sideOf(d.barriers, "preventive");
  const mit = sideOf(d.barriers, "mitigating");
  const off = d.barriers.filter((b) => b.side === null);
  return (
    <div>
      <div className="overflow-x-auto">
        <div ref={wrap} className="relative grid min-w-[1050px] grid-cols-[1fr_0.9fr_auto_0.9fr_1fr] items-center gap-x-10 py-2" data-testid="risk-bowtie-diagram">
          <svg className="pointer-events-none absolute inset-0 z-0" width={size.w} height={size.h} aria-hidden>
            {paths.map((p, i) => (
              <path key={i} d={p.d} fill="none" strokeWidth={2} className={p.side === "l" ? "stroke-amber-300" : "stroke-rose-300"} />
            ))}
          </svg>
          <Column title={t("rsk.bt.causes")} tone="text-amber-700">
            {d.causes.length ? d.causes.map((c, i) => <ItemBox key={i} item={c} kind="cause" />) : <Empty>{t("rsk.bt.noCauses")}</Empty>}
          </Column>
          <Column title={t("rsk.bt.preventive")} tone="text-emerald-700">
            {prev.length ? prev.map((b) => <BarrierBox key={b.id} b={b} />) : <Empty>{t("rsk.bt.noBarriers")}</Empty>}
          </Column>
          <div data-bt="event" className="relative z-10 flex w-52 flex-col items-center gap-2 rounded-full border-2 border-slate-800 bg-white px-5 py-6 text-center shadow-md" data-testid="risk-bowtie-event">
            <Zap className="size-5 text-slate-700" />
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{t("rsk.bt.event")}</div>
            <div className="text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">
              {d.event.code ? `${d.event.code} ` : ""}
              {d.event.name}
            </div>
            <RiskLevelBadge level={d.event.level ?? "unassessed"} />
          </div>
          <Column title={t("rsk.bt.mitigating")} tone="text-sky-700">
            {mit.length ? mit.map((b) => <BarrierBox key={b.id} b={b} />) : <Empty>{t("rsk.bt.noBarriers")}</Empty>}
          </Column>
          <Column title={t("rsk.bt.consequences")} tone="text-rose-700">
            {d.consequences.length ? d.consequences.map((c, i) => <ItemBox key={i} item={c} kind="cons" />) : <Empty>{t("rsk.bt.noCons")}</Empty>}
          </Column>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600" data-testid="risk-bowtie-eff">
        {(["preventive", "mitigating"] as const).map((sd) => {
          const x = barrierSummary(d.barriers, sd);
          return x.total ? (
            <span key={sd}>
              {t(`rsk.bt.effSum.${sd}`, { e: x.effective, n: x.total, w: x.weak, u: x.unknown })}
            </span>
          ) : null;
        })}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
        <span>{t("rsk.bt.legendAuto")}</span>
        {d.barriers.some((b) => b.suggested) && <span className="text-amber-700">{t("rsk.bt.legendSuggested")}</span>}
        {off.length > 0 && <span>{t("rsk.bt.off", { n: off.length })}</span>}
      </div>
    </div>
  );
}

function Column({ title, tone, children }: { title: string; tone: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className={cn("relative z-10 text-center text-xs font-semibold uppercase tracking-wide", tone)}>{title}</div>
      {children}
    </div>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <div className="relative z-10 rounded-md border border-dashed border-slate-300 bg-white px-3 py-2 text-center text-xs text-slate-400">{children}</div>;

function ItemBox({ item, kind }: { item: BowtieItem; kind: "cause" | "cons" }) {
  const t = useT();
  return (
    <div
      data-bt={kind}
      className={cn("relative z-10 rounded-md border bg-white px-3 py-2 text-sm text-slate-800 shadow-sm [overflow-wrap:anywhere]", kind === "cause" ? "border-amber-300 border-l-4" : "border-rose-300 border-r-4")}
    >
      {item.auto === "c" || item.auto === "i" || item.auto === "a" ? t.lbl(item.text) : item.text}
      {item.auto && <div className="mt-0.5 text-[11px] text-slate-400">{t(`rsk.bt.auto.${item.auto}`)}</div>}
    </div>
  );
}

function BarrierBox({ b }: { b: BowtieBarrier }) {
  const t = useT();
  return (
    <div
      className={cn(
        "relative z-10 rounded-md border-2 bg-white px-3 py-2 text-sm shadow-sm [overflow-wrap:anywhere]",
        b.side === "preventive" ? "border-emerald-500" : "border-sky-500",
        b.suggested && "border-dashed",
      )}
      title={b.suggested ? t("rsk.bt.suggested") : undefined}
    >
      <div className="flex items-start gap-1.5">
        <ShieldCheck className={cn("mt-0.5 size-4 shrink-0", b.side === "preventive" ? "text-emerald-600" : "text-sky-600")} />
        <div className="min-w-0">
          <div className="font-medium text-slate-800">
            {b.code ? `${b.code} ` : ""}
            {barrierName(t, b)}
          </div>
          <div className="text-[11px] text-slate-500">
            {t(`rsk.bt.kind.${b.kind}`)}
            {b.suggested ? ` · ${t("rsk.bt.suggestedShort")}` : ""}
          </div>
          <EffBadge e={b.effectiveness} />
          {b.evidence.map((ev, i) => (
            <EvidenceLine key={i} ev={ev} />
          ))}
          {b.kind === "control" && b.effectiveness !== "effective" && b.effectiveness !== "partial" && <PlanTestButton controlId={b.id} name={b.name} />}
        </div>
      </div>
    </div>
  );
}

type Edit = { causes: string[]; consequences: string[]; barriers: Record<string, BowtieSide | null> };

function BowtieEditor({ d, edit, onChange }: { d: BowtieDto; edit: Edit; onChange: (e: Edit) => void }) {
  const t = useT();
  const list = (key: "causes" | "consequences", auto: BowtieItem[], label: string, testid: string) => (
    <div className="space-y-2" data-testid={testid}>
      <div className="text-sm font-medium text-slate-700">{label}</div>
      {auto.map((a, i) => (
        <div key={`a${i}`} className="rounded-md bg-slate-50 px-3 py-1.5 text-sm text-slate-600">
          {a.auto === "c" || a.auto === "i" || a.auto === "a" ? t.lbl(a.text) : a.text} <span className="text-xs text-slate-400">· {a.auto && t(`rsk.bt.auto.${a.auto}`)}</span>
        </div>
      ))}
      {edit[key].map((v, i) => (
        <div key={i} className="flex gap-2">
          <Input value={v} maxLength={300} onChange={(e) => onChange({ ...edit, [key]: edit[key].map((x, j) => (j === i ? e.target.value : x)) })} />
          <button type="button" className="text-slate-400 hover:text-red-600" aria-label={t("common.delete")} onClick={() => onChange({ ...edit, [key]: edit[key].filter((_, j) => j !== i) })}>
            <Trash2 className="size-4" />
          </button>
        </div>
      ))}
      <Button variant="secondary" onClick={() => onChange({ ...edit, [key]: [...edit[key], ""] })}>
        <Plus className="mr-1 size-4" />
        {t("rsk.bt.add")}
      </Button>
    </div>
  );
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {list("causes", d.causes.filter((x) => x.auto), t("rsk.bt.causes"), "risk-bowtie-causes")}
      <div className="space-y-2" data-testid="risk-bowtie-barriers">
        <div className="text-sm font-medium text-slate-700">
          <Term k="barrier">{t("rsk.bt.barriers")}</Term>
        </div>
        {d.barriers.length === 0 && <p className="text-sm text-slate-500">{t("rsk.bt.noLinked")}</p>}
        {d.barriers.map((b) => (
          <div key={b.id} className="flex items-center gap-2">
            <div className="min-w-0 flex-1 text-sm text-slate-700 [overflow-wrap:anywhere]">
              {b.code ? `${b.code} ` : ""}
              {barrierName(t, b)}
              <span className="text-xs text-slate-400"> · {t(`rsk.bt.kind.${b.kind}`)}</span>
            </div>
            <Select
              className="w-40"
              aria-label={b.name}
              value={edit.barriers[b.id] ?? ""}
              onChange={(e) => onChange({ ...edit, barriers: { ...edit.barriers, [b.id]: (e.target.value || null) as BowtieSide | null } })}
            >
              <option value="preventive">{t("rsk.bt.preventive")}</option>
              <option value="mitigating">{t("rsk.bt.mitigating")}</option>
              <option value="">{t("rsk.bt.none")}</option>
            </Select>
          </div>
        ))}
      </div>
      {list("consequences", d.consequences.filter((x) => x.auto), t("rsk.bt.consequences"), "risk-bowtie-cons")}
    </div>
  );
}

type T = ReturnType<typeof useT>;
const barrierName = (t: T, b: BowtieBarrier) => (b.kind === "capability" ? t.lbl(b.name) : b.name);

const EFF_TONE: Record<BarrierEffectiveness, string> = {
  effective: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  partial: "bg-amber-50 text-amber-700 ring-amber-200",
  ineffective: "bg-rose-50 text-rose-700 ring-rose-200",
  unknown: "bg-slate-50 text-slate-500 ring-slate-200",
};

/** Účinnost bariéry (v1.178, ADR-265). */
function EffBadge({ e }: { e: BarrierEffectiveness }) {
  const t = useT();
  return <span className={cn("mt-1 inline-block rounded px-1.5 py-0.5 text-[11px] ring-1 ring-inset", EFF_TONE[e])} data-eff={e}>{t(`rsk.bt.eff.${e}`)}</span>;
}

function EvidenceLine({ ev }: { ev: BarrierEvidence }) {
  const t = useT();
  const p = { ...(ev.params ?? {}) } as Record<string, string | number>;
  if (typeof p.status === "string") p.status = t.lbl(RISK_SCENARIO_LABELS.status[p.status as keyof typeof RISK_SCENARIO_LABELS.status] ?? p.status).toLowerCase();
  const text = `${t(ev.key as never, p as never)}${ev.at ? ` (${fmtDate(ev.at)})` : ""}`;
  return (
    <div className="text-[11px] leading-snug text-slate-500">
      {ev.path ? (
        <Link to={ev.path as never} className="hover:text-sky-700 hover:underline">
          {text}
        </Link>
      ) : (
        text
      )}
    </div>
  );
}

/** Souhrn účinnosti bariér na obou stranách. */
export function barrierSummary(bs: BowtieBarrier[], side: BowtieSide) {
  const xs = bs.filter((b) => b.side === side);
  return { total: xs.length, effective: xs.filter((b) => b.effectiveness === "effective").length, weak: xs.filter((b) => b.effectiveness === "ineffective").length, unknown: xs.filter((b) => b.effectiveness === "unknown").length };
}

/** Neověřené nebo neúčinné opatření: naplánovat test účinnosti přímo z diagramu (v1.183, ADR-270). */
function PlanTestButton({ controlId, name }: { controlId: string; name: string }) {
  const t = useT();
  const can = useCan();
  const qc = useQueryClient();
  const [testId, setTestId] = useState<string | null>(null);
  const plan = useMutation({
    mutationFn: () => {
      const due = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
      return api.assurance.createTest({ controlId, kind: "operating", methods: ["inspection"], dueDate: due, title: t("rsk.bt.testTitle", { name }).slice(0, 300) });
    },
    onSuccess: (x) => {
      setTestId(x.id);
      toast(t("rsk.bt.planned"));
      qc.invalidateQueries({ queryKey: ["risks"] });
    },
  });
  if (!(can("controls:test") || can("controls:write"))) return null;
  return testId ? (
    <Link to="/controls/tests/$testId" params={{ testId }} className="mt-1 inline-block text-[11px] text-sky-700 hover:underline">
      {t("rsk.bt.openTest")} →
    </Link>
  ) : (
    <button type="button" onClick={() => plan.mutate()} disabled={plan.isPending} className="mt-1 block text-[11px] font-medium text-sky-700 hover:underline" data-testid={`bt-plan-${controlId}`}>
      {t("rsk.bt.planTest")}
    </button>
  );
}
