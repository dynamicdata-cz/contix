/* Hierarchie rizik (v1.166, ADR-253): strom od strategických rizik dolů, souhrn zdola nahoru. */
import { useRiskNav } from "@/components/riskNav";
import { FrameworkBadge } from "@/components/frameworkBadge";
import { KriContext, RiskSchema, RiskTree, SimContext, systemShort } from "@/components/riskHierarchy";
import { RiskLevelBadge } from "@/components/risk";
import { Button, Card, EmptyState, ErrorBox, Modal, PageHeader } from "@/components/ui";
import { api, withCompany } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { toast } from "@/components/ui/overlay";
import { useT } from "@/lib/i18n";
import { useUrlParam } from "@/lib/urlState";
import { cn, fmtDate } from "@/lib/utils";
import { POLICY_LABELS, RISK_LEVELS, RISK_SYSTEMS, RISK_TIERS, flattenTree, simulateTree, treeDiff, type RiskLevel, type RiskSystem, type RiskTreeNode, type WhatIfOverrides } from "@contix/shared";
import { FileText, FlaskConical } from "lucide-react";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

export function RiskHierarchyPage() {
  const t = useT();
  const riskNav = useRiskNav();
  const [system, setSystem] = useUrlParam<RiskSystem | "">("system", "");
  const [view, setView] = useUrlParam<"schema" | "list">("view", "schema");
  const [schOpen, setSchOpen] = useState(false);
  const q = useQuery({ queryKey: ["risks", "hierarchy", system], queryFn: () => api.risks.hierarchy(system || undefined) });
  const d = q.data;
  // simulace „co kdyby“ (v1.168) – jen v prohlížeči, nic se neukládá
  const [simOn, setSimOn] = useState(false);
  const [overrides, setOverrides] = useState<WhatIfOverrides>({});
  const [pick, setPick] = useState<RiskTreeNode | null>(null);
  const simRoots = useMemo(() => (d && simOn ? simulateTree(flattenTree(d.roots), overrides) : null), [d, simOn, overrides]);
  const diff = useMemo(() => (d && simRoots ? treeDiff(d.roots, simRoots) : new Map()), [d, simRoots]);
  const shown = simRoots ?? d?.roots ?? [];
  const byId = useMemo(() => new Map(d ? flattenTree(d.roots).map((x) => [x.id, x]) : []), [d]);
  const countUnder = (ns: RiskTreeNode[]): number => ns.reduce((s, n) => s + (n.underrated ? 1 : 0) + countUnder(n.children), 0);
  const underrated = d ? countUnder(shown) : null; // v simulaci se přepočítá
  const strategicChanges = [...diff.entries()].filter(([id, ch]) => byId.get(id)?.tier === "strategic" && ch.worst[0] !== ch.worst[1]);
  return (
    <>
      <PageHeader
        nav={riskNav}
        badge={<FrameworkBadge />}
        title={t("rsk.h.title")}
        subtitle={t("rsk.h.subtitle")}
        actions={
          <div className="flex flex-wrap gap-2" data-testid="risk-strategic-report">
            <a href={withCompany("/api/risks/strategic-report/html")} target="_blank" rel="noopener">
              <Button variant="secondary">
                <FileText size={15} className="mr-1" />
                {t("rsk.h.report")}
              </Button>
            </a>
            <a href={withCompany("/api/risks/strategic-report/docx")}>
              <Button variant="secondary">{t("rsk.h.reportWord")}</Button>
            </a>
            {d?.pdfAvailable && (
              <a href={withCompany("/api/risks/strategic-report/pdf")}>
                <Button variant="secondary">PDF</Button>
              </a>
            )}
            <Button variant="secondary" onClick={() => setSchOpen(true)} data-testid="risk-report-schedule">
              {t("rsk.h.schedule")}
            </Button>
          </div>
        }
      />
      <ErrorBox error={q.error} />
      {schOpen && <ScheduleModal onClose={() => setSchOpen(false)} />}
      <div className="mb-4 grid gap-3 sm:grid-cols-5" data-testid="risk-hierarchy-tiers">
        {RISK_TIERS.map((tier) => (
          <Card key={tier} className="px-4 py-3">
            <div className="text-xs text-slate-500">{t(`rsk.tier.${tier}`)}</div>
            <div className="text-2xl font-semibold tabular-nums">{d?.tiers[tier] ?? "—"}</div>
          </Card>
        ))}
        <Card className="px-4 py-3">
          <div className="text-xs text-slate-500">{t("rsk.h.unlinked")}</div>
          <div className={cn("text-2xl font-semibold tabular-nums", d?.unlinked ? "text-amber-700" : "")}>{d?.unlinked ?? "—"}</div>
        </Card>
        <Card className="px-4 py-3" data-testid="risk-hierarchy-underrated">
          <div className="text-xs text-slate-500" title={t("rsk.under.hint")}>{t("rsk.under.count")}</div>
          <div className={cn("text-2xl font-semibold tabular-nums", underrated ? "text-amber-700" : "")}>{underrated ?? "—"}</div>
        </Card>
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-1.5 text-xs" data-testid="risk-hierarchy-systems">
        <span className="mr-1 text-slate-500">{t("rsk.h.system")}</span>
        {(["", ...RISK_SYSTEMS] as const).map((s) => (
          <button
            key={s || "all"}
            type="button"
            onClick={() => setSystem(s)}
            title={s ? t.lbl(POLICY_LABELS.system[s]) : undefined}
            className={cn("rounded-full border px-2.5 py-0.5", system === s ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-brand-300")}
          >
            {s ? systemShort(s) : t("rsk.h.allSystems")}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
      <Button variant={simOn ? "primary" : "secondary"} onClick={() => (setSimOn(!simOn), setOverrides({}))} data-testid="risk-sim-toggle">
        <FlaskConical size={14} /> {simOn ? t("rsk.sim.end") : t("rsk.sim.start")}
      </Button>
      <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 text-xs" role="group" aria-label={t("rsk.h.view")} data-testid="risk-hierarchy-view">
        {(["schema", "list"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn("px-3 py-1", view === v ? "bg-brand-600 text-white" : "bg-white text-slate-700 hover:bg-slate-50")}>
            {t(`rsk.h.view.${v}`)}
          </button>
        ))}
      </div>
      </div>
      </div>
      {simOn && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="risk-sim-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b>{t("rsk.sim.title")}</b>
            {Object.keys(overrides).length > 0 && (
              <button type="button" className="text-xs underline" onClick={() => setOverrides({})}>
                {t("rsk.sim.reset")}
              </button>
            )}
          </div>
          {!Object.keys(overrides).length ? (
            <p className="mt-1 text-xs">{t("rsk.sim.intro")}</p>
          ) : (
            <ul className="mt-2 space-y-1 text-xs">
              {Object.entries(overrides).map(([id, o]) => {
                const x = byId.get(id);
                return (
                  <li key={id} className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{x?.code ? `${x.code} ` : ""}{x?.name}</span>
                    <RiskLevelBadge level={x?.level ?? null} /> → <RiskLevelBadge level={o.level} />
                    <button type="button" className="underline" onClick={() => setOverrides(({ [id]: _, ...rest }) => rest)}>
                      {t("rsk.sim.undo")}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {Object.keys(overrides).length > 0 && (
            <p className="mt-2 text-xs" data-testid="risk-sim-result">
              {strategicChanges.length ? t("rsk.sim.strategicChanged", { n: strategicChanges.length }) : t("rsk.sim.strategicSame")}
            </p>
          )}
        </div>
      )}
      {d && !d.roots.length ? (
        <Card>
          <EmptyState>
            {t("rsk.h.empty")}{" "}
            <Link to="/risks/new" className="text-brand-700 hover:underline">
              {t("rsk.h.create")}
            </Link>
          </EmptyState>
        </Card>
      ) : (
        d && (
          <SimContext.Provider value={simOn ? { diff, onPick: setPick } : null}>
            <KriContext.Provider value={d.kri ?? {}}>{view === "schema" ? <RiskSchema roots={shown} /> : <RiskTree key={system} roots={shown} />}</KriContext.Provider>
          </SimContext.Provider>
        )
      )}
      <p className="mt-4 text-xs text-slate-500">{t("rsk.h.note")}</p>
      {pick && (
        <Modal open onClose={() => setPick(null)} title={t("rsk.sim.pickTitle", { name: `${pick.code ? `${pick.code} ` : ""}${pick.name}` })}>
          <div className="space-y-3 text-sm" data-testid="risk-sim-pick">
            <p className="text-slate-600">
              {t("rsk.sim.current")} <RiskLevelBadge level={byId.get(pick.id)?.level ?? null} />
            </p>
            <div className="flex flex-wrap gap-2">
              {([...RISK_LEVELS, null] as (RiskLevel | null)[]).map((l) => (
                <Button key={l ?? "none"} variant="secondary" onClick={() => (setOverrides((o) => ({ ...o, [pick.id]: { level: l } })), setPick(null))}>
                  {l ? t(`rsk.lvlShort.${l}`) : t("rsk.lvlShort.unassessed")}
                </Button>
              ))}
            </div>
            {byId.get(pick.id)?.residualLevel && (
              <Button onClick={() => (setOverrides((o) => ({ ...o, [pick.id]: { level: byId.get(pick.id)!.residualLevel } })), setPick(null))} data-testid="risk-sim-residual">
                {t("rsk.sim.residual", { level: t(`rsk.lvlShort.${byId.get(pick.id)!.residualLevel!}`) })}
              </Button>
            )}
            <p className="text-xs text-slate-500">{t("rsk.sim.pickHint")}</p>
          </div>
        </Modal>
      )}
    </>
  );
}

/** Rozesílání zprávy pro vedení e-mailem (v1.185, ADR-272). */
function ScheduleModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const can = useCan();
  const q = useQuery({ queryKey: ["risks", "report-schedule"], queryFn: api.risks.reportSchedule });
  const [f, setF] = useState<{ enabled: boolean; day: number; recipients: string; locale: "cs" | "en" } | null>(null);
  const d = q.data;
  const v = f ?? (d ? { enabled: d.enabled, day: d.day, recipients: d.recipients.join("\n"), locale: d.locale } : null);
  const input = () => ({ enabled: v!.enabled, day: v!.day, locale: v!.locale, recipients: v!.recipients.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean) });
  const save = useMutation({ mutationFn: () => api.risks.saveReportSchedule(input()), onSuccess: () => (toast(t("rsk.h.sch.saved")), q.refetch(), setF(null)) });
  const send = useMutation({ mutationFn: async () => (await api.risks.saveReportSchedule(input()), api.risks.sendReportNow()), onSuccess: (r) => (toast(r.status), q.refetch(), setF(null)) });
  const edit = can("risks:write");
  return (
    <Modal
      open
      onClose={onClose}
      title={t("rsk.h.sch.title")}
      footer={
        edit && v ? (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => send.mutate()} disabled={send.isPending || !d?.mailConfigured} data-testid="risk-report-send">
              {t("rsk.h.sch.sendNow")}
            </Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending} data-testid="risk-report-save">
              {t("rsk.h.sch.save")}
            </Button>
          </div>
        ) : null
      }
    >
      <ErrorBox error={q.error ?? save.error ?? send.error} />
      {!v ? (
        <p className="text-sm text-slate-500">{t("common.loading")}</p>
      ) : (
        <div className="space-y-3 text-sm" data-testid="risk-report-schedule-form">
          {!d!.mailConfigured && <p className="rounded bg-amber-50 p-2 text-amber-800">{t("rsk.h.sch.noMail")}</p>}
          <label className="flex items-center gap-2">
            <input type="checkbox" className="size-4" checked={v.enabled} disabled={!edit} onChange={(e) => setF({ ...v, enabled: e.target.checked })} />
            {t("rsk.h.sch.enabled")}
          </label>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2">
              {t("rsk.h.sch.day")}
              <input type="number" min={1} max={28} className="w-16 rounded border border-slate-300 px-2 py-1" value={v.day} disabled={!edit} onChange={(e) => setF({ ...v, day: Math.min(28, Math.max(1, Number(e.target.value) || 1)) })} />
            </label>
            <label className="flex items-center gap-2">
              {t("rsk.h.sch.locale")}
              <select className="rounded border border-slate-300 px-2 py-1" value={v.locale} disabled={!edit} onChange={(e) => setF({ ...v, locale: e.target.value as "cs" | "en" })}>
                <option value="cs">Čeština</option>
                <option value="en">English</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block">{t("rsk.h.sch.recipients")}</span>
            <textarea className="h-28 w-full rounded border border-slate-300 p-2 font-mono text-xs" value={v.recipients} disabled={!edit} onChange={(e) => setF({ ...v, recipients: e.target.value })} data-testid="risk-report-recipients" />
          </label>
          <p className="text-xs text-slate-500">{t("rsk.h.sch.attach", { pdf: d!.pdfAvailable ? t("rsk.h.sch.pdf") : "" })}</p>
          {d!.lastStatus && <p className="text-xs text-slate-600" data-testid="risk-report-last">{t("rsk.h.sch.last", { at: d!.lastSentAt ? fmtDate(d!.lastSentAt) : "–", status: d!.lastStatus })}</p>}
        </div>
      )}
    </Modal>
  );
}
