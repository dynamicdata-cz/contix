import { HostList } from "@/components/hostInventory";
import { useCompanyName, useGroupView } from "@/components/company";
import { assetsNav } from "@/components/moduleNav";
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Input, Kpi, PageHeader, Skeleton, SuccessBox } from "@/components/ui";
import { Tabs, useTab } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useUrlParam } from "@/lib/urlState";
import { cn } from "@/lib/utils";
import { HARDENING_CATEGORY_LABELS, HARDENING_FIX_SLA_DAYS, type HardeningBundle } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, Package } from "lucide-react";
import { useState } from "react";

/**
 * Hardening zařízení (v1.198): servery, stanice a notebooky hlášené sběrači a agenty CONTIX – záložka Aktiv.
 * V1.196 to byla samostatná položka menu „Servery“; adresa /servers přesměruje sem.
 * Balíčky oprav a metriky opravy (v1.238, ADR-310).
 */
export function AssetHardeningPage() {
  const t = useT();
  const [tab, setTab] = useTab(["devices", "bundles"] as const, "devices");
  return (
    <>
      <PageHeader
        nav={assetsNav(t)}
        title={t("ahd.title")}
        subtitle={t("ahd.subtitle")}
        actions={
          <Link to="/discovery/map" className="text-sm text-brand-700 hover:underline">
            {t("imap.open")} →
          </Link>
        }
      />
      <Tabs
        label={t("ahd.title")}
        value={tab}
        onChange={setTab}
        items={[
          { key: "devices", label: t("hfb.tab.devices") },
          { key: "bundles", label: t("hfb.tab.bundles") },
        ]}
      />
      {tab === "devices" ? <HostList /> : <FixBundles />}
    </>
  );
}

const SEV_TONE = { high: "red", medium: "amber", low: "slate" } as const;
/** Český tvar podle počtu: 1 server / 2–4 servery / 5 serverů (angličtina má pro few a many stejný text). */
const pluralKey = (base: string, n: number) => `${base}.${n === 1 ? "one" : n >= 2 && n <= 4 ? "few" : "many"}`;

/** Balíčky oprav: stejná nesplněná kontrola napříč servery, úkol garantům, ověření agentem, metriky. */
function FixBundles() {
  const t = useT();
  const q = useQuery({ queryKey: ["hosts", "hardening-bundles"], queryFn: api.hosts.hardeningBundles });
  if (q.error) return <ErrorBox error={q.error} />;
  if (!q.data) return <Skeleton className="h-64" />;
  const { bundles, metrics: m } = q.data;
  return (
    <div className="space-y-4" data-testid="hfb">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={t("hfb.m.open")} value={m.open} note={m.openOverdue ? t("hfb.m.overdue", { n: m.openOverdue }) : t("hfb.m.noOverdue")} noteTone={m.openOverdue ? "red" : "slate"} />
        <Kpi label={t("hfb.m.fixed", { days: m.days })} value={m.fixed} />
        <Kpi label={t("hfb.m.median")} value={m.medianDays == null ? "—" : t("hfb.m.days", { n: String(m.medianDays).replace(".", ",") })} note={t("hfb.m.medianNote")} />
        <Kpi label={t("hfb.m.sla")} value={m.withinSlaPct == null ? "—" : `${m.withinSlaPct} %`} note={t("hfb.m.slaNote", { h: HARDENING_FIX_SLA_DAYS.high, m: HARDENING_FIX_SLA_DAYS.medium })} tone={m.withinSlaPct != null && m.withinSlaPct < 70 ? "amber" : "slate"} />
      </div>
      <Card className="overflow-hidden">
        <CardHeader title={t("hfb.title")} subtitle={t("hfb.subtitle")} />
        {bundles.length === 0 ? (
          <div className="p-5">
            <EmptyState>{t("hfb.empty")}</EmptyState>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {bundles.map((b) => (
              <BundleRow key={`${b.companyId}:${b.checkId}`} b={b} />
            ))}
          </ul>
        )}
      </Card>
      <p className="text-xs text-slate-500">{t("hfb.foot")}</p>
    </div>
  );
}

function BundleRow({ b }: { b: HardeningBundle }) {
  const t = useT();
  const qc = useQueryClient();
  const group = useGroupView();
  const coName = useCompanyName();
  const [focus] = useUrlParam("bundle", "");
  const [open, setOpen] = useState(() => !!focus && b.tasks.some((x) => x.bundleId === focus));
  const [due, setDue] = useState("");
  const run = useMutation({
    mutationFn: () => api.hosts.hardeningBundleTasks({ companyId: b.companyId, checkId: b.checkId, dueDate: due || null }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["hosts"] }),
  });
  return (
    <li data-testid="hfb-row">
      <button type="button" className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-slate-50" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? <ChevronDown size={15} className="text-slate-400" /> : <ChevronRight size={15} className="text-slate-400" />}
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-slate-800">{t.lbl(b.title)}</div>
          <div className="text-xs text-slate-500">
            {b.category ? t.lbl(HARDENING_CATEGORY_LABELS[b.category].cs) : b.checkId}
            {group && ` · ${coName(b.companyId)}`}
          </div>
        </div>
        <Badge tone={SEV_TONE[b.severity]}>{t(`hd.sev.${b.severity}`)}</Badge>
        <span className="w-24 text-right text-sm tabular-nums text-slate-700">{t(pluralKey("hfb.hosts", b.hosts.length) as never, { n: b.hosts.length })}</span>
        <span className="hidden w-28 text-right text-xs tabular-nums text-slate-500 sm:block">{b.avgScoreGain == null ? "" : t("hfb.gain", { n: String(b.avgScoreGain).replace(".", ",") })}</span>
        <span className="hidden w-24 text-right text-xs tabular-nums text-slate-500 md:block">{t("hfb.oldest", { n: b.oldestDays })}</span>
        <span className="w-28 text-right">
          {b.tasks.length > 0 ? (
            <Badge tone="blue">
              <Package size={11} className="mr-1 inline" />
              {t("hfb.inBundle", { fixed: b.tasks.reduce((s, x) => s + x.fixed, 0), total: b.tasks.reduce((s, x) => s + x.hosts, 0) })}
            </Badge>
          ) : null}
        </span>
      </button>
      {open && (
        <div className="space-y-3 bg-slate-50/60 px-5 pb-4 pt-1" data-testid="hfb-detail">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr>
                <th className="py-1 font-medium">{t("hfb.col.host")}</th>
                <th className="py-1 font-medium">{t("hfb.col.garant")}</th>
                <th className="py-1 text-right font-medium">{t("hfb.col.age")}</th>
                <th className="py-1 text-right font-medium">{t("hfb.col.gain")}</th>
                <th className="py-1 text-right font-medium">{t("hfb.col.state")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {b.hosts.map((h) => (
                <tr key={h.findingId}>
                  <td className="py-1.5">
                    <Link to="/discovery/hosts/$hostId" params={{ hostId: h.inventoryId }} search={{ tab: "hardening", check: b.checkId } as never} className="text-brand-700 hover:underline">
                      {h.hostname}
                    </Link>
                    {h.assetName && <span className="text-xs text-slate-500"> · {h.assetName}</span>}
                  </td>
                  <td className={cn("py-1.5", !h.garantName && "text-amber-700")}>{h.garantName ?? t("hfb.noGarant")}</td>
                  <td className="py-1.5 text-right tabular-nums">{t("hfb.days", { n: h.ageDays })}</td>
                  <td className="py-1.5 text-right tabular-nums">{h.scoreGain == null ? "—" : `+${String(h.scoreGain).replace(".", ",")}`}</td>
                  <td className="py-1.5 text-right text-xs">{h.bundleId ? t("hfb.st.bundled") : t("hfb.st.open")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {b.tasks.length > 0 && (
            <ul className="space-y-1 text-xs text-slate-600" data-testid="hfb-tasks">
              {b.tasks.map((x) => (
                <li key={x.bundleId}>
                  {x.taskId ? (
                    <Link to="/actions" search={{ task: x.taskId } as never} className="text-brand-700 hover:underline">
                      {x.taskCode ?? t("hfb.task")}
                    </Link>
                  ) : (
                    t("hfb.task")
                  )}{" "}
                  · {x.assigneeName ?? t("hfb.noGarant")} · {t("hfb.progress", { fixed: x.fixed, total: x.hosts })}
                  {x.dueDate && ` · ${t("hfb.due")} ${x.dueDate}`}
                </li>
              ))}
            </ul>
          )}
          {b.unbundled > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Input type="date" className="w-44" value={due} onChange={(e) => setDue(e.target.value)} aria-label={t("hfb.due")} />
              <Button data-testid="hfb-create" disabled={run.isPending} onClick={() => run.mutate()}>
                <Package size={15} /> {t(pluralKey("hfb.create", b.unbundled) as never, { n: b.unbundled })}
              </Button>
              <span className="text-xs text-slate-500">{t("hfb.createHint")}</span>
            </div>
          )}
          <ErrorBox error={run.error} />
          {run.data && (
            <div data-testid="hfb-result">
              <SuccessBox>{t("hfb.result", { created: run.data.created, hosts: run.data.hosts, merged: run.data.merged })}{run.data.unassigned ? ` ${t("hfb.unassigned", { n: run.data.unassigned })}` : ""}</SuccessBox>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
