/* Model prostředí → návrh stromu rizik (v1.172, ADR-259): profil schopností, návrh hierarchie, porovnání a přijetí. */
import { Term } from "@/components/term";
import { useRiskNav } from "@/components/riskNav";
import { FrameworkBadge } from "@/components/frameworkBadge";
import { PositionSelect } from "@/components/pickers";
import { RiskLevelBadge } from "@/components/risk";
import { TierBadge } from "@/components/riskHierarchy";
import { Button, Card, EmptyState, ErrorBox, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { toast } from "@/components/ui/overlay";
import { useT } from "@/lib/i18n";
import { cn, fmtDate } from "@/lib/utils";
import { CAPABILITY_KEYS, SIM_PRESETS, MS_MODEL_LABELS, MS_MODEL_SYSTEMS, type MsModelSystem, MODEL_REVIEW_LABELS, RISK_MODEL_LABELS, RISK_SCENARIO_LABELS, flattenModel, fmtCzk, type CapabilityKey, type CapabilitySimDto, type ModelAction, type ModelNode, type RiskModelApplyResult } from "@contix/shared";
import { useCan } from "@/lib/auth";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, FlaskConical, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

const CAP_TONE: Record<string, string> = {
  strong: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  partial: "bg-amber-50 text-amber-900 ring-amber-200",
  weak: "bg-red-50 text-red-800 ring-red-200",
  unknown: "bg-slate-50 text-slate-500 ring-slate-200",
};
const ACTION_TONE: Record<ModelAction, string> = {
  create: "bg-sky-100 text-sky-800",
  attach: "bg-violet-100 text-violet-800",
  keep: "bg-slate-100 text-slate-600",
  elsewhere: "bg-amber-100 text-amber-900",
};
const selectable = (n: ModelNode) => n.action === "create" || n.action === "attach";

type ModelSystem = "isms" | MsModelSystem;
const SYSTEM_TABS: ModelSystem[] = ["isms", ...MS_MODEL_SYSTEMS];

export function RiskModelPage() {
  const t = useT();
  const riskNav = useRiskNav();
  const [sys, setSys] = useState<ModelSystem>("isms");
  return (
    <>
      <PageHeader nav={riskNav} badge={<FrameworkBadge />} title={t("rmd.title")} subtitle={t("rmd.subtitle")} />
      <div className="mb-4 flex flex-wrap gap-1.5" role="tablist" data-testid="risk-model-systems">
        {SYSTEM_TABS.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={sys === s}
            onClick={() => setSys(s)}
            data-testid={`risk-model-sys-${s}`}
            className={cn("rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset", sys === s ? "bg-sky-700 text-white ring-sky-700" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50")}
          >
            {s === "isms" ? t("rmd.sys.isms") : t.lbl(MS_MODEL_LABELS.system[s])}
          </button>
        ))}
      </div>
      {sys === "isms" ? <IsmsModel /> : <MsModelView key={sys} system={sys} />}
    </>
  );
}

function IsmsModel() {
  const t = useT();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["risks", "model"], queryFn: api.risks.model });
  const d = q.data;
  const nodes = useMemo(() => flattenModel(d?.root ?? null), [d]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [owner, setOwner] = useState<string | null>(null);
  const [result, setResult] = useState<RiskModelApplyResult | null>(null);
  // výchozí výběr: vše, co se má založit nebo zařadit
  useEffect(() => setSel(new Set(nodes.filter(selectable).map((n) => n.key))), [nodes]);
  // po přepočtu se počká na nový návrh – do té doby nejde přijímat (v1.173.1: souběh přepočtu a přijetí)
  const regen = useMutation({ mutationFn: api.risks.generateScenarios, onSuccess: () => qc.refetchQueries({ queryKey: ["risks", "model"], exact: true }) });
  const apply = useMutation({
    mutationFn: () => api.risks.applyModel({ keys: [...sel], ownerPositionId: owner }),
    onSuccess: async (r) => {
      setResult(r);
      await qc.invalidateQueries({ queryKey: ["risks"] });
    },
  });
  const toggle = (n: ModelNode, on: boolean) => {
    const next = new Set(sel);
    // výběr uzlu vybere i jeho předky, zrušení zruší i potomky – strom zůstane souvislý
    const walkDown = (x: ModelNode) => (next.delete(x.key), x.children.forEach(walkDown));
    if (on) {
      next.add(n.key);
      for (const p of nodes) if (p.children.some((c) => c.key === n.key || c.children.some((g) => g.key === n.key)) && selectable(p)) next.add(p.key);
    } else walkDown(n);
    setSel(next);
  };
  return (
    <>
      <ErrorBox error={q.error ?? regen.error ?? apply.error} />
      <Card className="mb-4 p-4" data-testid="risk-model-capabilities">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold text-slate-800">
            <Term k="capability">{t("rmd.caps")}</Term>
          </div>
          <Link to="/risks/scenarios" search={{ tab: "capabilities" } as never} className="text-xs text-sky-700 hover:underline">
            {t("rmd.capsLink")}
          </Link>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(d?.capabilities ?? []).map((c) => (
            <span key={c.key} className={cn("inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs ring-1 ring-inset", CAP_TONE[c.status])} title={t.lbl(RISK_SCENARIO_LABELS.confidence[c.confidence])}>
              {c.confidence === "declared" && <ShieldCheck size={11} aria-hidden />}
              {t.lbl(RISK_SCENARIO_LABELS.capability[c.key])}: {t.lbl(RISK_SCENARIO_LABELS.status[c.status]).toLowerCase()}
            </span>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">{t("rmd.capsNote")}</p>
      </Card>
      {d?.root && <SimCard current={Object.fromEntries((d.capabilities ?? []).map((c) => [c.key, c.status]))} />}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-500">
          {d?.generatedAt ? t("rmd.generatedAt", { at: fmtDate(d.generatedAt) }) : t("rmd.neverGenerated")}
          {d && (
            <span className="ml-3" data-testid="risk-model-counts">
              {t("rmd.counts", { create: d.counts.create, attach: d.counts.attach, keep: d.counts.keep })}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => regen.mutate()} disabled={regen.isPending} data-testid="risk-model-refresh">
            <RefreshCw size={15} className={cn("mr-1", regen.isPending && "animate-spin")} />
            {t("rmd.refresh")}
          </Button>
        </div>
      </div>
      {q.isLoading ? (
        <p className="text-sm text-slate-500">{t("common.loading")}</p>
      ) : !d?.root ? (
        <Card className="p-6">
          <EmptyState>{t("rmd.empty")}</EmptyState>
        </Card>
      ) : (
        <>
          <Card className="p-3" data-testid="risk-model-tree">
            <ModelTree n={d.root} depth={0} sel={sel} onToggle={toggle} />
          </Card>
          <p className="mt-2 text-xs text-slate-500">{t("rmd.levelNote")}</p>
          <ReviewCard nodes={nodes} />
          <Card className="mt-4 flex flex-wrap items-end justify-between gap-3 p-4">
            <div className="min-w-64">
              <div className="mb-1 text-xs font-medium text-slate-600">{t("rmd.owner")}</div>
              <PositionSelect value={owner} onChange={setOwner} ariaLabel={t("rmd.owner")} emptyLabel={t("rmd.ownerNone")} />
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500">{t("rmd.applyNote")}</span>
              <Button onClick={() => apply.mutate()} disabled={!sel.size || apply.isPending || regen.isPending || q.isFetching} data-testid="risk-model-apply">
                {t("rmd.apply", { n: sel.size })}
              </Button>
            </div>
          </Card>
          {result && (
            <Card className="mt-4 p-4 text-sm" data-testid="risk-model-result">
              <div className="font-medium text-slate-800">{t("rmd.result", { created: result.created.length, attached: result.attached.length })}</div>
              {result.skipped.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-xs text-amber-800">
                  {result.skipped.map((s) => (
                    <li key={s.key}>
                      {nodes.find((n) => n.key === s.key)?.name ?? s.key}: {t.lbl(s.reason)}
                    </li>
                  ))}
                </ul>
              )}
              <Link to="/risks/hierarchy" className="mt-2 inline-block text-sky-700 hover:underline">
                {t("rmd.toHierarchy")}
              </Link>
            </Card>
          )}
        </>
      )}
    </>
  );
}

function ModelTree({ n, depth, sel, onToggle }: { n: ModelNode; depth: number; sel: Set<string>; onToggle: (n: ModelNode, on: boolean) => void }) {
  const t = useT();
  const [open, setOpen] = useState(depth < 2);
  const [why, setWhy] = useState(false);
  const can = selectable(n);
  return (
    <div className={cn(depth > 0 && "ml-6 border-l border-slate-200 pl-3")}>
      <div className="flex flex-wrap items-center gap-2 rounded px-1 py-1.5 hover:bg-slate-50" data-testid={`risk-model-node-${n.key}`}>
        {n.children.length ? (
          <button type="button" onClick={() => setOpen(!open)} className="text-slate-400" aria-label={open ? t("rmd.collapse") : t("rmd.expand")}>
            {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>
        ) : (
          <span className="w-4" />
        )}
        <input type="checkbox" className="size-4" disabled={!can} checked={can && sel.has(n.key)} onChange={(e) => onToggle(n, e.target.checked)} aria-label={n.name} />
        <TierBadge tier={n.tier} />
        <span className="min-w-0 font-medium text-slate-800 [overflow-wrap:anywhere]">
          {n.existing ? (
            <Link to="/risks/$riskId" params={{ riskId: n.existing.id }} className="hover:underline">
              {n.existing.code ? `${n.existing.code} ` : ""}
              {n.name}
            </Link>
          ) : (
            n.name
          )}
        </span>
        <RiskLevelBadge level={n.level ?? "unassessed"} />
        <span className={cn("rounded px-1.5 py-px text-[11px] font-medium", ACTION_TONE[n.action])}>{t.lbl(RISK_MODEL_LABELS.action[n.action])}</span>
        {n.lowConfidence && (
          <Term k="lowConfidence" className="text-[11px] text-slate-500">
            {t("rmd.lowConfidence")}
          </Term>
        )}
        {(n.weakCapabilities.length > 0 || n.hits.length > 0) && (
          <button type="button" onClick={() => setWhy(!why)} className="text-[11px] text-sky-700 hover:underline">
            {why ? t("rmd.hideWhy") : t("rmd.why")}
          </button>
        )}
      </div>
      {why && (
        <div className="mb-2 ml-11 space-y-1 text-xs text-slate-600">
          {n.weakCapabilities.length > 0 && (
            <div>
              <Term k="capability">{t("rmd.weakCaps")}</Term>{" "}
              {n.weakCapabilities.map((c) => (
                <span key={c.key} className={cn("mr-1 inline-block rounded px-1.5 py-px ring-1 ring-inset", CAP_TONE[c.status])}>
                  {t.lbl(RISK_SCENARIO_LABELS.capability[c.key])}
                </span>
              ))}
            </div>
          )}
          {n.hits.length > 0 && (
            <ul className="list-disc pl-4">
              {n.hits.map((h) => (
                <li key={h.key}>{t.dyn(`rsc.sig.${h.key}`, h.key, { n: h.count })}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {open && n.children.map((c) => <ModelTree key={c.key} n={c} depth={depth + 1} sel={sel} onToggle={onToggle} />)}
    </div>
  );
}

/** Revize návrhu stromu pomocí AI (v1.173, ADR-260) – jen upozornění k uzlům, nic se nemění. */
function ReviewCard({ nodes }: { nodes: ModelNode[] }) {
  const t = useT();
  const qc = useQueryClient();
  const can = useCan();
  const status = useQuery({ queryKey: ["ai", "status"], queryFn: api.ai.status, staleTime: 60_000, enabled: can("ai:use") });
  const last = useQuery({ queryKey: ["risks", "model", "review"], queryFn: api.risks.modelReview });
  const run = useMutation({ mutationFn: api.risks.runModelReview, onSuccess: (r) => qc.setQueryData(["risks", "model", "review"], r) });
  const r = last.data;
  const aiOn = can("ai:use") && !!status.data?.enabled;
  if (!aiOn && !r) return null;
  const nameOf = (key: string | null, fallback: string | null) => (key ? (nodes.find((n) => n.key === key)?.name ?? fallback) : null);
  return (
    <Card className="mt-4 p-4" data-testid="risk-model-review">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
            <Sparkles size={15} className="text-violet-600" aria-hidden /> {t("rmd.review.title")}
          </div>
          <div className="text-xs text-slate-500">{t("rmd.review.sub")}</div>
        </div>
        {aiOn && (
          <Button variant="secondary" onClick={() => run.mutate()} disabled={run.isPending} data-testid="risk-model-review-run">
            {run.isPending ? t("rmd.review.running") : r ? t("rmd.review.again") : t("rmd.review.run")}
          </Button>
        )}
      </div>
      <ErrorBox error={run.error} />
      {r && (
        <div className="space-y-2 text-sm">
          <div className="text-xs text-slate-500">{t("rmd.review.meta", { at: fmtDate(r.generatedAt), model: r.model, n: r.considered })}</div>
          {r.summary && <p className="text-slate-700 [overflow-wrap:anywhere]">{r.summary}</p>}
          {r.items.length ? (
            <ul className="space-y-1.5">
              {r.items.map((it, i) => (
                <li key={i} className="rounded border border-slate-200 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded bg-violet-50 px-1.5 py-px font-medium text-violet-800">{t.lbl(MODEL_REVIEW_LABELS[it.kind])}</span>
                    {it.nodeKey && <span className="text-slate-600">{nameOf(it.nodeKey, it.nodeName)}</span>}
                  </div>
                  <div className="mt-1 text-slate-700 [overflow-wrap:anywhere]">{it.text}</div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">{t("rmd.review.none")}</p>
          )}
          <p className="text-xs text-slate-500">{t("rmd.review.note")}</p>
        </div>
      )}
    </Card>
  );
}

type SimStatus = "strong" | "partial" | "weak";
/** Simulace „co kdyby“ nad schopnostmi (v1.176, ADR-263): změna stavu se jen přepočítá, nic se neuloží. */
function SimCard({ current }: { current: Record<string, string> }) {
  const t = useT();
  const [ov, setOv] = useState<Partial<Record<CapabilityKey, SimStatus>>>({});
  const [res, setRes] = useState<CapabilitySimDto | null>(null);
  const run = useMutation({ mutationFn: (o: Partial<Record<CapabilityKey, SimStatus>> = ov) => api.risks.simulateCapabilities({ overrides: o }), onSuccess: setRes });
  const n = Object.keys(ov).length;
  const can = useCan();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const saved = useQuery({ queryKey: ["risks", "simulations"], queryFn: api.risks.savedSimulations });
  const save = useMutation({
    mutationFn: () => api.risks.saveSimulation({ name, overrides: ov }),
    onSuccess: (l) => (qc.setQueryData(["risks", "simulations"], l), setName(""), toast(t("rmd.sim.saved"))),
  });
  const del = useMutation({ mutationFn: (id: string) => api.risks.deleteSimulation(id), onSuccess: (l) => qc.setQueryData(["risks", "simulations"], l) });
  const load = (o: Partial<Record<CapabilityKey, SimStatus>>) => {
    setOv(o);
    setRes(null);
    run.mutate(o);
  };
  const set = (k: CapabilityKey, v: string) => {
    const next = { ...ov };
    if (v) next[k] = v as SimStatus;
    else delete next[k];
    setOv(next);
    setRes(null);
  };
  return (
    <Card className="mb-4 p-4" data-testid="risk-model-sim">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
            <FlaskConical size={15} className="text-sky-700" aria-hidden /> {t("rmd.sim.title")}
          </div>
          <div className="text-xs text-slate-500">{t("rmd.sim.sub")}</div>
        </div>
        <Button variant="secondary" onClick={() => run.mutate(ov)} disabled={!n || run.isPending} data-testid="risk-model-sim-run">
          {run.isPending ? t("rmd.sim.running") : t("rmd.sim.run")}
        </Button>
      </div>
      <ErrorBox error={run.error ?? save.error} />
      <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs" data-testid="risk-model-sim-presets">
        <span className="text-slate-500">{t("rmd.sim.presets")}</span>
        {SIM_PRESETS.map((p) => (
          <button key={p.key} type="button" onClick={() => load(p.overrides)} className="rounded-full bg-sky-50 px-2.5 py-0.5 font-medium text-sky-800 ring-1 ring-inset ring-sky-200 hover:bg-sky-100" data-testid={`risk-model-sim-preset-${p.key}`}>
            {t.dyn(`rmd.sim.preset.${p.key}`, p.key)}
          </button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {CAPABILITY_KEYS.map((k) => (
          <label key={k} className="flex items-center justify-between gap-2 text-xs text-slate-700">
            <span>
              {t.lbl(RISK_SCENARIO_LABELS.capability[k])}{" "}
              <span className="text-slate-400">({t.lbl(RISK_SCENARIO_LABELS.status[(current[k] ?? "unknown") as keyof typeof RISK_SCENARIO_LABELS.status]).toLowerCase()})</span>
            </span>
            <select className="rounded border border-slate-300 px-1.5 py-0.5 text-xs" value={ov[k] ?? ""} onChange={(e) => set(k, e.target.value)} data-testid={`risk-model-sim-${k}`}>
              <option value="">{t("rmd.sim.keep")}</option>
              {(["strong", "partial", "weak"] as const).map((s) => (
                <option key={s} value={s}>
                  {t.lbl(RISK_SCENARIO_LABELS.status[s])}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {res && (
        <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-sm" data-testid="risk-model-sim-result">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{t("rmd.sim.root")}:</span>
            <RiskLevelBadge level={res.root.base} /> → <RiskLevelBadge level={res.root.sim} />
            <span className="ml-2 text-xs text-slate-500" data-testid="risk-model-sim-counts">
              {t("rmd.sim.counts", { improved: res.counts.improved, resolved: res.counts.resolved, worsened: res.counts.worsened, unchanged: res.counts.unchanged })}
            </span>
          </div>
          <div className="flex flex-wrap gap-3 text-xs">
            {res.areas.map((a) => (
              <span key={a.area} className="inline-flex items-center gap-1">
                {t.lbl(RISK_MODEL_LABELS.area[a.area])}: <RiskLevelBadge level={a.base} /> → <RiskLevelBadge level={a.sim} />
              </span>
            ))}
          </div>
          {res.ale && <div className="text-xs text-slate-600">{t("rmd.sim.ale", { base: fmtCzk(Math.round(res.ale.base)), sim: fmtCzk(Math.round(res.ale.sim)), n: res.ale.risks })}</div>}
          {res.scenarios.length ? (
            <ul className="max-h-72 space-y-1 overflow-auto text-xs" data-testid="risk-model-sim-rows">
              {res.scenarios.map((r) => (
                <li key={`${r.templateKey}|${r.primaryAssetId}`} className="flex flex-wrap items-center gap-1.5">
                  <RiskLevelBadge level={r.base} /> → {r.resolved ? <span className="text-emerald-700">{t("rmd.sim.resolved")}</span> : <RiskLevelBadge level={r.sim} />}
                  {r.baseScore != null && r.simScore != null && r.base === r.sim && (
                    <span className="text-slate-400">
                      ({r.baseScore} → {r.simScore})
                    </span>
                  )}
                  {r.riskId ? (
                    <Link to="/risks/$riskId" params={{ riskId: r.riskId }} className="text-sky-700 hover:underline">
                      {r.name}
                    </Link>
                  ) : (
                    <span>{r.name}</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">{t("rmd.sim.none")}</p>
          )}
          <p className="text-xs text-slate-500">{t("rmd.sim.note")}</p>
          {can("risks:write") && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
              <input className="min-w-56 flex-1 rounded border border-slate-300 px-2 py-1 text-sm" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} placeholder={t("rmd.sim.saveName")} aria-label={t("rmd.sim.saveName")} data-testid="risk-model-sim-name" />
              <Button variant="secondary" onClick={() => save.mutate()} disabled={!name.trim() || !n || save.isPending} data-testid="risk-model-sim-save">
                {t("rmd.sim.save")}
              </Button>
            </div>
          )}
        </div>
      )}
      {(saved.data ?? []).length > 0 && (
        <div className="mt-3 border-t border-slate-100 pt-3" data-testid="risk-model-sim-saved">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{t("rmd.sim.savedTitle")}</div>
          <ul className="space-y-1 text-sm">
            {saved.data!.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-slate-800">{x.name}</span>
                <RiskLevelBadge level={x.root.base} /> → <RiskLevelBadge level={x.root.sim} />
                <span className="text-xs text-slate-500">
                  {t("rmd.sim.savedRow", { improved: x.counts.improved, resolved: x.counts.resolved, worsened: x.counts.worsened })} · {fmtDate(x.createdAt)}
                  {x.byName ? ` · ${x.byName}` : ""}
                </span>
                <button type="button" className="text-xs text-sky-700 hover:underline" onClick={() => load(x.overrides as Partial<Record<CapabilityKey, SimStatus>>)}>
                  {t("rmd.sim.load")}
                </button>
                {can("risks:write") && (
                  <button type="button" className="text-xs text-rose-700 hover:underline" onClick={() => del.mutate(x.id)}>
                    {t("rmd.sim.delete")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

/** Model dalšího systému řízení – ISO 9001 / 14001 / 45001 / 50001 (v1.179, ADR-266). */
function MsModelView({ system }: { system: MsModelSystem }) {
  const t = useT();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["risks", "ms-model", system], queryFn: () => api.risks.msModel(system) });
  const d = q.data;
  const nodes = useMemo(() => flattenModel(d?.root ?? null), [d]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [owner, setOwner] = useState<string | null>(null);
  const [result, setResult] = useState<RiskModelApplyResult | null>(null);
  // výchozí výběr: kořen, oblasti a zařazení existujících rizik; nepokryté hrozby katalogu vybírá uživatel
  useEffect(() => setSel(new Set(nodes.filter((n) => selectable(n) && (n.tier !== "operational" || n.action === "attach")).map((n) => n.key))), [nodes]);
  const can = useCan();
  const importCat = useMutation({
    mutationFn: () => api.risks.importManagementCatalog([system]),
    onSuccess: (r) => (toast(t("rmd.ms.imported", { n: r.added })), qc.invalidateQueries({ queryKey: ["risks", "ms-model", system] })),
  });
  const apply = useMutation({
    mutationFn: () => api.risks.applyMsModel({ system, keys: [...sel], ownerPositionId: owner }),
    onSuccess: async (r) => {
      setResult(r);
      await qc.invalidateQueries({ queryKey: ["risks"] });
    },
  });
  const toggle = (n: ModelNode, on: boolean) => {
    const next = new Set(sel);
    const walkDown = (x: ModelNode) => (next.delete(x.key), x.children.forEach(walkDown));
    if (on) {
      next.add(n.key);
      for (const p of nodes) if (p.children.some((c) => c.key === n.key || c.children.some((g) => g.key === n.key)) && selectable(p)) next.add(p.key);
    } else walkDown(n);
    setSel(next);
  };
  return (
    <>
      <ErrorBox error={q.error ?? apply.error ?? importCat.error} />
      {d && !d.catalogImported && (
        <Card className="mb-4 p-4 text-sm text-slate-700" data-testid="risk-ms-model-nocatalog">
          <div>{t("rmd.ms.noCatalog")}</div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {can("risks:catalog") && (
              <Button onClick={() => importCat.mutate()} disabled={importCat.isPending} data-testid="risk-ms-model-import">
                {t("rmd.ms.import")}
              </Button>
            )}
            <Link to="/risks/catalog" className="text-sky-700 hover:underline">
              {t("rmd.ms.toCatalog")}
            </Link>
          </div>
        </Card>
      )}
      {d && (
        <div className="mb-3 text-xs text-slate-500" data-testid="risk-ms-model-counts">
          {t("rmd.counts", { create: d.counts.create, attach: d.counts.attach, keep: d.counts.keep })} · {t("rmd.ms.uncovered", { n: d.uncovered })}
        </div>
      )}
      {q.isLoading ? (
        <p className="text-sm text-slate-500">{t("common.loading")}</p>
      ) : !d?.root ? (
        <Card className="p-6">
          <EmptyState>{t("rmd.ms.empty")}</EmptyState>
        </Card>
      ) : (
        <>
          <Card className="p-3" data-testid="risk-ms-model-tree">
            <ModelTree n={d.root} depth={0} sel={sel} onToggle={toggle} />
          </Card>
          <p className="mt-2 text-xs text-slate-500">{t("rmd.ms.note")}</p>
          <Card className="mt-4 flex flex-wrap items-end justify-between gap-3 p-4">
            <div className="min-w-64">
              <div className="mb-1 text-xs font-medium text-slate-600">{t("rmd.owner")}</div>
              <PositionSelect value={owner} onChange={setOwner} ariaLabel={t("rmd.owner")} emptyLabel={t("rmd.ownerNone")} />
            </div>
            <Button onClick={() => apply.mutate()} disabled={!sel.size || apply.isPending || q.isFetching} data-testid="risk-ms-model-apply">
              {t("rmd.apply", { n: sel.size })}
            </Button>
          </Card>
          {result && (
            <Card className="mt-4 p-4 text-sm" data-testid="risk-ms-model-result">
              <div className="font-medium text-slate-800">{t("rmd.result", { created: result.created.length, attached: result.attached.length })}</div>
              {result.skipped.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-xs text-amber-800">
                  {result.skipped.map((s) => (
                    <li key={s.key}>
                      {nodes.find((n) => n.key === s.key)?.name ?? s.key}: {t.lbl(s.reason)}
                    </li>
                  ))}
                </ul>
              )}
              <Link to="/risks/hierarchy" className="mt-2 inline-block text-sky-700 hover:underline">
                {t("rmd.toHierarchy")}
              </Link>
            </Card>
          )}
        </>
      )}
    </>
  );
}
