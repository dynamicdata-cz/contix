/** Pokrytí MITRE ATT&CK (v1.143, ADR-233): matice taktik a technik – zachyceno detekcí, hlídáno huntem, jen playbook, slepé místo. */
import { Badge, Card, CardHeader, EmptyState, ErrorBox, Kpi, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { cn, fmtDay } from "@/lib/utils";
import type { AttackCoverageCell, AttackCoverageState } from "@contix/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ControlStatusBadge } from "@/components/compliance";
import type { ControlStatus } from "@contix/shared";

const STATE_CLASS: Record<AttackCoverageState, string> = {
  detected: "border-emerald-300 bg-emerald-50 text-emerald-900",
  rule: "border-teal-300 bg-teal-50/60 text-teal-900",
  hunted: "border-sky-300 bg-sky-50 text-sky-900",
  response: "border-amber-300 bg-amber-50 text-amber-900",
  gap: "border-slate-200 bg-white text-slate-500",
};
const STATES: AttackCoverageState[] = ["detected", "rule", "hunted", "response", "gap"];

export function CoverageTab() {
  const t = useT();
  const [days, setDays] = useState(90);
  const [sel, setSel] = useState<AttackCoverageCell | null>(null);
  const [refresh, setRefresh] = useState(0);
  const q = useQuery({ queryKey: ["soc", "coverage", days, refresh], queryFn: () => api.soc.coverage(days, refresh > 0) });
  const d = q.data;
  return (
    <div className="mb-6 space-y-6" data-testid="soc-coverage">
      <div className="flex flex-wrap items-center gap-3">
        <Select className="w-48" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label={t("soc.cov.period")}>
          {[30, 90, 180, 365].map((n) => (
            <option key={n} value={n}>
              {t("soc.perf.days", { n })}
            </option>
          ))}
        </Select>
        <span className="text-xs text-slate-500">{t("soc.cov.hint")}</span>
      </div>
      <ErrorBox error={q.error} />
      {!d ? (
        <EmptyState>{t("common.loading")}</EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600" data-testid="soc-coverage-rules">
            {d.ruleSources.length === 0 ? (
              <span>{t("soc.cov.noRules")}</span>
            ) : (
              d.ruleSources.map((s) => (
                <span key={s.name} className={s.error ? "text-red-700" : undefined}>
                  {s.error ? t("soc.cov.ruleError", { name: s.name, e: s.error }) : t("soc.cov.ruleSource", { name: s.name, n: s.rules, m: s.mapped, l: s.minLevel })}
                </span>
              ))
            )}
            {d.ruleSources.length > 0 && (
              <button type="button" className="text-blue-700 hover:underline" disabled={q.isFetching} onClick={() => setRefresh(refresh + 1)}>
                {t("soc.cov.ruleRefresh")}
              </button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Kpi label={t("soc.cov.detected")} value={`${d.summary.detected} / ${d.summary.techniques}`} note={t("soc.cov.detectedNote", { n: d.alerts })} tone={d.summary.detected ? "green" : "slate"} />
            <Kpi label={t("soc.cov.rule")} value={String(d.summary.rule)} note={t("soc.cov.ruleNote")} />
            <Kpi label={t("soc.cov.hunted")} value={String(d.summary.hunted)} note={t("soc.cov.huntedNote")} />
            <Kpi label={t("soc.cov.gaps")} value={String(d.summary.gaps)} note={t("soc.cov.gapsNote", { r: d.summary.response })} tone={d.summary.gaps ? "amber" : "green"} />
            <Kpi label={t("soc.cov.unmapped")} value={String(d.unmapped)} note={t("soc.cov.unmappedNote")} tone={d.unmapped ? "amber" : "slate"} />
          </div>
          <div className="flex flex-wrap gap-3 text-xs">
            {STATES.map((s) => (
              <span key={s} className={cn("rounded border px-2 py-0.5", STATE_CLASS[s])}>
                {t(`soc.cov.state.${s}`)}
              </span>
            ))}
          </div>
          <Card className="overflow-x-auto p-3">
            <div className="flex min-w-max gap-2">
              {d.tactics.map((ta) => (
                <div key={ta.id} className="w-40 shrink-0">
                  <div className="mb-1.5 border-b border-slate-200 pb-1">
                    <div className="text-xs font-semibold leading-tight text-slate-800">{t.locale === "cs" ? ta.cs : ta.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {ta.id} · {t("soc.cov.tacticCovered", { c: ta.covered, n: ta.total })}
                    </div>
                  </div>
                  <div className="space-y-1">
                    {ta.techniques.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSel(c)}
                        className={cn("block w-full rounded border px-1.5 py-1 text-left text-[11px] leading-tight hover:ring-2 hover:ring-slate-300", STATE_CLASS[c.state], sel?.id === c.id && "ring-2 ring-slate-500")}
                        title={`${c.id} ${c.name}`}
                      >
                        <span className="font-mono">{c.id}</span> {c.name}
                        {c.alerts > 0 && <span className="ml-1 font-semibold tabular-nums">({c.alerts})</span>}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
          {sel && (
            <Card data-testid="soc-coverage-detail">
              <CardHeader
                title={`${sel.id} ${sel.name}`}
                subtitle={t(`soc.cov.state.${sel.state}`)}
                action={
                  <a href={`https://attack.mitre.org/techniques/${sel.id}/`} target="_blank" rel="noreferrer" className="text-sm text-blue-700 hover:underline">
                    attack.mitre.org
                  </a>
                }
              />
              <dl className="grid gap-3 px-5 pb-5 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-xs uppercase text-slate-500">{t("soc.cov.rulesCol")}</dt>
                  <dd>{sel.rules || <span className="text-slate-400">—</span>}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase text-slate-500">{t("soc.cov.alerts")}</dt>
                  <dd>
                    {t("soc.cov.alertsDetail", { n: sel.alerts, a: sel.attacks })}
                    {sel.lastSeen && <div className="text-xs text-slate-500">{t("soc.cov.lastSeen", { d: fmtDay(sel.lastSeen) })}</div>}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase text-slate-500">{t("soc.cov.huntsCol")}</dt>
                  <dd>{sel.hunts.length ? sel.hunts.map((h) => <div key={h.id}>{h.name}</div>) : <span className="text-slate-400">—</span>}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase text-slate-500">{t("soc.cov.playbooksCol")}</dt>
                  <dd>{sel.playbooks.length ? sel.playbooks.map((p) => <div key={p.key}>{p.name}</div>) : <span className="text-slate-400">—</span>}</dd>
                </div>
              </dl>
              <TechniqueMitigations technique={sel.id} />
            </Card>
          )}
          {d.other.length > 0 && (
            <Card>
              <CardHeader title={t("soc.cov.other")} subtitle={t("soc.cov.otherSub")} />
              <div className="flex flex-wrap gap-2 px-5 pb-5">
                {d.other.map((o) => (
                  <Badge key={o.id} tone="slate">
                    {o.id} ({o.alerts})
                  </Badge>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

/** Protiopatření MITRE techniky a opatření organizace, která je naplňují (ADR-236). */
function TechniqueMitigations({ technique }: { technique: string }) {
  const t = useT();
  const q = useQuery({ queryKey: ["soc", "coverage", "technique", technique], queryFn: () => api.soc.coverageTechnique(technique) });
  const d = q.data;
  return (
    <div className="border-t border-slate-100 px-5 py-4" data-testid="soc-coverage-mitigations">
      <div className="mb-2 text-xs uppercase text-slate-500">{t("soc.cov.mitigations")}</div>
      <ErrorBox error={q.error} />
      {!d ? null : d.mitigations.length === 0 ? (
        <p className="text-sm text-slate-500">{t("soc.cov.noMitigations")}</p>
      ) : (
        <ul className="space-y-3">
          {d.mitigations.map((m) => (
            <li key={m.id} className="text-sm">
              <div>
                <a href={`https://attack.mitre.org/mitigations/${m.id}/`} target="_blank" rel="noreferrer" className="font-mono text-blue-700 hover:underline">
                  {m.id}
                </a>{" "}
                {m.name} <span className="text-xs text-slate-500">· ISO 27001 {m.iso.join(", ")}</span>
              </div>
              {m.d3fend.length > 0 && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5" data-testid="soc-coverage-d3fend">
                  <span className="text-[11px] text-slate-500">{t("soc.cov.d3fend")}:</span>
                  {m.d3fend.map((x) => (
                    <a
                      key={x.id}
                      href={x.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded border border-indigo-100 bg-indigo-50 px-1.5 py-0.5 text-xs text-indigo-800 hover:border-indigo-300"
                      title={`${x.id} · ${x.tactic}`}
                    >
                      <span className="font-mono text-[10px]">{x.id}</span>
                      {x.name}
                      <span className="text-[10px] text-indigo-500">{x.tactic}</span>
                    </a>
                  ))}
                </div>
              )}
              {m.controls.length === 0 ? (
                <div className="mt-1 text-xs text-amber-700">{t("soc.cov.noControl")}</div>
              ) : (
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {m.controls.slice(0, 12).map((c) => (
                    <Link
                      key={c.id}
                      to="/controls/$controlId"
                      params={{ controlId: c.id }}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 px-1.5 py-0.5 text-xs hover:border-brand-300"
                      title={c.match === "iso" ? t("soc.cov.matchIso") : t("soc.cov.matchDecree")}
                    >
                      {c.code ? `${c.code} ` : ""}
                      {c.name}
                      {c.match === "decree" && <span className="text-[10px] text-slate-500">{t("soc.cov.decree")}</span>}
                      <ControlStatusBadge s={c.status as ControlStatus} />
                    </Link>
                  ))}
                  {m.controls.length > 12 && <span className="text-xs text-slate-500">{t("soc.cov.more", { n: m.controls.length - 12 })}</span>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {d && <p className="mt-3 text-[11px] text-slate-500">{t("soc.cov.mitigationsNote", { v: d.version })}</p>}
      {d && <p className="mt-1 text-[11px] text-slate-500">{t("soc.cov.d3fendNote", { v: d.d3fendVersion })}</p>}
    </div>
  );
}
