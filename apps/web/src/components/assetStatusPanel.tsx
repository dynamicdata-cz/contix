import { Badge, Card, type Tone } from "@/components/ui";
import { HealthIndicator, VulnCounts } from "@/components/health";
import { KevBadge, PriorityBadge } from "@/components/vulnPriority";
import { RiskLevelBadge } from "@/components/risk";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { cn, fmtDate, fmtDay } from "@/lib/utils";
import { FINDING_LABELS, hostFindingLabel, hostFindingSubject, INCIDENT_LABELS, LABELS, type AssetStatusDto, type AssetStatusKevDto, type LogCoverageItemDto, type LogCoverageState, type HealthStatus, type SourceType, type StatusTone } from "@contix/shared";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";

type TileKey = "agent" | "hardening" | "logging" | "vulns" | "kev" | "findings" | "incidents" | "risks" | "governance";
type TabKey = "overview" | "vulns" | "governance" | "security" | "tasks";

const BORDER: Record<StatusTone, string> = {
  green: "border-l-emerald-500",
  amber: "border-l-amber-500",
  red: "border-l-red-500",
  slate: "border-l-slate-300",
};
const TEXT: Record<StatusTone, string> = { green: "text-emerald-700", amber: "text-amber-700", red: "text-red-700", slate: "text-slate-700" };
const BANNER: Record<HealthStatus, string> = {
  red: "border-red-200 bg-red-50",
  orange: "border-orange-200 bg-orange-50",
  green: "border-emerald-200 bg-emerald-50",
  unknown: "border-slate-200 bg-slate-50",
};
const SEV_TONE: Record<string, Tone> = { high: "red", medium: "amber", low: "slate" };

interface AssetLike {
  id: string;
  healthStatus: HealthStatus;
  healthReasons: { level: string; text: string }[];
  vulnCritical: number;
  vulnHigh: number;
  vulnMedium: number;
  vulnLow: number;
}

/**
 * Panel „Stav aktiva“ (v1.188, ADR-275): celkový semafor a dlaždice agent, hardening, zranitelnosti, KEV, incidenty,
 * rizikovost a úplnost záznamu. Dlaždice bez dat se nezobrazí; klik rozbalí detail pod dlaždicemi.
 */
export function AssetStatusPanel({ asset, onTab }: { asset: AssetLike; onTab: (tab: TabKey) => void }) {
  const t = useT();
  const q = useQuery({ queryKey: ["asset", asset.id, "status"], queryFn: () => api.assets.status(asset.id) });
  const [open, setOpen] = useState<TileKey | null>(null);
  const s = q.data;
  // pokrytí logováním (v1.217) – vlastní dotaz, dlaždice jen u aktiv, na která se logování vztahuje
  const lq = useQuery({ queryKey: ["log-coverage", asset.id], queryFn: () => api.logCoverage.list(asset.id) });
  const lc = lq.data?.items[0];
  const toggle = (k: TileKey) => setOpen((o) => (o === k ? null : k));

  const tiles: { key: TileKey; tone: StatusTone; title: string; value: ReactNode; sub: ReactNode }[] = [];
  if (s?.agent) {
    const a = s.agent;
    const okN = a.feeds.filter((f) => f.ok === true).length;
    const judged = a.feeds.filter((f) => f.ok !== null).length;
    tiles.push({
      key: "agent",
      tone: a.tone,
      title: t("astat.agent"),
      value: judged === 0 ? t("astat.agent.noAgent") : okN === judged ? t("astat.agent.online") : okN === 0 ? t("astat.agent.offline") : t("astat.agent.partialN", { ok: okN, n: judged }),
      sub: [...new Set(a.feeds.map((f) => t(`astat.feed.${f.kind}`)))].join(" · ") || t("astat.agent.sourcesOnly"),
    });
  }
  const hard = s?.hardening[0];
  if (hard)
    tiles.push({
      key: "hardening",
      tone: hard.tone,
      title: t("astat.hardening"),
      value: hard.score == null ? t("astat.hardening.noData") : `${hard.score} %`,
      sub: hard.score == null ? t("astat.hardening.needAgent") : hard.fail ? t("astat.hardening.fail", { n: hard.fail }) : t("astat.hardening.ok"),
    });
  if (lc && lc.result.status !== "na")
    tiles.push({
      key: "logging",
      tone: LC_TONE[lc.result.status],
      title: t("lc.tile"),
      value: t(`lc.state.${lc.result.status}`),
      sub: lc.result.lastEventAt ? `${t("lc.col.last")}: ${fmtDate(lc.result.lastEventAt)}` : (lc.profile?.required ?? []).map((r) => t(`lc.req.${r}`)).join(" · "),
    });
  if (s?.vulns) {
    const v = s.vulns;
    tiles.push({
      key: "vulns",
      tone: v.tone,
      title: t("astat.vulns"),
      value: v.open,
      sub: (
        <>
          <VulnCounts c={{ critical: v.critical, high: v.high, medium: v.medium, low: v.low }} />
          {v.pending > 0 && <span className="mt-0.5 block">{t("astat.vulns.pending", { n: v.pending })}</span>}
        </>
      ),
    });
    if (v.kev > 0)
      tiles.push({
        key: "kev",
        tone: "red",
        title: t("astat.kev"),
        value: v.kev,
        sub: [v.ransomware ? t("astat.kev.ransomware", { n: v.ransomware }) : t("astat.kev.sub"), v.exploitAlerts ? t("astat.kev.alerts", { n: v.exploitAlerts }) : null].filter(Boolean).join(" · "),
      });
  }
  if (s?.findings) {
    const f = s.findings;
    tiles.push({
      key: "findings",
      tone: f.tone,
      title: t("astat.findings"),
      value: f.open,
      sub: <VulnCounts c={{ critical: f.critical, high: f.high, medium: f.medium, low: f.low }} />,
    });
  }
  if (s?.incidents)
    tiles.push({
      key: "incidents",
      tone: s.incidents.tone,
      title: t("astat.incidents"),
      value: s.incidents.open,
      sub: t("astat.incidents.sub", { n: s.incidents.last12m }),
    });
  if (s?.risks)
    tiles.push({
      key: "risks",
      tone: s.risks.tone,
      title: t("astat.risks"),
      value: s.risks.count ? <RiskLevelBadge level={s.risks.worst} /> : "0",
      sub: s.risks.count ? (s.risks.overAppetite ? t("astat.risks.over", { n: s.risks.overAppetite, count: s.risks.count }) : t("astat.risks.sub", { count: s.risks.count })) : t("astat.risks.none"),
    });
  if (s) {
    const g = s.governance;
    tiles.push({
      key: "governance",
      tone: g.tone,
      title: t("astat.gov"),
      value: `${g.completeness} %`,
      sub: [g.gaps.length ? t("astat.gov.gaps", { n: g.gaps.length }) : t("astat.gov.complete"), g.docs ? t("astat.gov.docs", { n: g.docs.count }) : null, g.tasks?.open ? t("astat.gov.tasks", { n: g.tasks.open }) : null]
        .filter(Boolean)
        .join(" · "),
    });
  }

  return (
    <Card className={cn("mb-6 border", BANNER[asset.healthStatus])} data-testid="asset-status-panel">
      <div className="flex flex-wrap items-start justify-between gap-4 px-5 pt-4">
        <div>
          <HealthIndicator status={asset.healthStatus} withLabel size={22} />
          {asset.healthReasons.length > 0 ? (
            <ul className="mt-2 space-y-0.5 text-sm text-slate-700">
              {asset.healthReasons.map((r, i) => (
                <li key={i}>
                  {r.level === "red" ? "●" : "○"} {r.text}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-slate-600">{asset.healthStatus === "green" ? t("ast.zadneOtevreneVysokeAniKriticke") : t("ast.proTotoAktivumZatimNejsou")}</p>
          )}
        </div>
        <VulnCounts className="text-sm" c={{ critical: asset.vulnCritical, high: asset.vulnHigh, medium: asset.vulnMedium, low: asset.vulnLow }} />
      </div>
      <div className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-4" data-testid="asset-status-tiles">
        {tiles.map((x) => (
          <button
            key={x.key}
            type="button"
            onClick={() => toggle(x.key)}
            aria-expanded={open === x.key}
            data-testid={`asset-status-${x.key}`}
            className={cn("rounded-md border border-l-4 border-slate-200 bg-white px-4 py-3 text-left shadow-sm transition hover:border-slate-300", BORDER[x.tone], open === x.key && "ring-2 ring-brand-500")}
          >
            <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wide text-slate-500">
              {x.title}
              {open === x.key ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </div>
            <div className={cn("mt-1 text-xl font-semibold", TEXT[x.tone])}>{x.value}</div>
            <div className="mt-0.5 text-xs text-slate-600">{x.sub}</div>
          </button>
        ))}
        {q.isLoading && <div className="h-20 animate-pulse rounded-md bg-white/60 sm:col-span-2 xl:col-span-4" />}
      </div>
      {s && open && (
        <div className="border-t border-slate-200 bg-white px-5 py-4 text-sm" data-testid={`asset-status-detail-${open}`}>
          {open === "agent" && <AgentDetail s={s} />}
          {open === "hardening" && <HardeningDetail s={s} />}
          {open === "logging" && lc && <LoggingDetail i={lc} />}
          {open === "vulns" && <VulnsDetail s={s} onTab={onTab} />}
          {open === "kev" && <KevList items={s.vulns?.kevItems ?? []} />}
          {open === "findings" && <FindingsDetail s={s} onTab={onTab} />}
          {open === "incidents" && <IncidentsDetail s={s} />}
          {open === "risks" && <RisksDetail s={s} onTab={onTab} />}
          {open === "governance" && <GovernanceDetail s={s} onTab={onTab} />}
        </div>
      )}
    </Card>
  );
}

const LC_TONE: Record<LogCoverageState, StatusTone> = { covered: "green", partial: "amber", stale: "amber", not_covered: "red", unknown: "slate", na: "slate" };

function LoggingDetail({ i }: { i: LogCoverageItemDto }) {
  const t = useT();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">
        {(i.profile?.required ?? []).map((r) => (
          <Badge key={r} tone={i.result.items[r] === "ok" ? "green" : i.result.items[r] === "missing" ? "red" : i.result.items[r] === "stale" ? "amber" : "slate"}>
            {t(`lc.req.${r}`)}: {t(`lc.item.${i.result.items[r] ?? "unknown"}`)}
          </Badge>
        ))}
      </div>
      {i.result.reasons.length > 0 && (
        <ul className="space-y-0.5 text-slate-700">
          {i.result.reasons.map((r) => (
            <li key={r.code}>{t(`lc.reason.${r.code}`, Object.fromEntries(Object.entries(r.params ?? {}).map(([k, v]) => [k, String(v)])))}</li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-500">{t("lc.limit")}</p>
      <Link to="/assets/logging" className="text-brand-700 hover:underline">
        {t("lc.title")} →
      </Link>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-3 py-1">
      <span className="w-48 shrink-0 text-slate-500">{label}</span>
      <span className="min-w-0 flex-1 text-slate-800">{children}</span>
    </div>
  );
}

function AgentDetail({ s }: { s: AssetStatusDto }) {
  const t = useT();
  const a = s.agent!;
  return (
    <div>
      <ul className="divide-y divide-slate-100">
        {a.feeds.map((f, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2 py-1.5">
            <span className="w-44 shrink-0 font-medium text-slate-800">{t(`astat.feed.${f.kind}`)}</span>
            {f.ok !== null && <Badge tone={f.ok ? "green" : "red"}>{f.ok ? t("astat.agent.online") : t("astat.agent.offline")}</Badge>}
            {f.connection && <span className="text-slate-600">{t(f.kind === "agent" ? "astat.feed.via" : "astat.feed.conn", { name: f.connection })}</span>}
            {f.detail && <span className="text-slate-600">· {f.detail}</span>}
            {f.at && <span className="text-xs text-slate-500">· {t("astat.agent.lastSeen", { at: fmtDate(f.at) })}</span>}
            {f.hostId && (
              <Link to="/discovery/hosts/$hostId" params={{ hostId: f.hostId }} className="ml-auto text-brand-700 hover:underline">
                {t("astat.feed.server")}
              </Link>
            )}
          </li>
        ))}
      </ul>
      {!a.feeds.some((f) => f.kind === "agent") && <p className="mt-2 text-xs text-slate-500">{t("astat.agent.hint")}</p>}
    </div>
  );
}

function HardeningDetail({ s }: { s: AssetStatusDto }) {
  const t = useT();
  return (
    <div className="space-y-3">
      {s.hardening.map((h) => (
        <div key={h.hostId}>
          <p className="text-slate-600">{h.score == null ? t("astat.hardening.needAgentLong") : t("astat.hardening.summary", { score: h.score, pass: h.pass, fail: h.fail })}</p>
          {h.failed.length > 0 && (
            <ul className="mt-2 space-y-1">
              {h.failed.map((f) => (
                <li key={f.id} className="flex items-center gap-2">
                  <Badge tone={SEV_TONE[f.sev]}>{t(`astat.sev.${f.sev}`)}</Badge> {f.title}
                </li>
              ))}
            </ul>
          )}
          <Link to="/discovery/hosts/$hostId" params={{ hostId: h.hostId }} search={{ tab: "hardening" } as never} className="mt-2 inline-block text-brand-700 hover:underline">
            {t("astat.hardening.all")}
          </Link>
        </div>
      ))}
    </div>
  );
}

function VulnsDetail({ s, onTab }: { s: AssetStatusDto; onTab: (tab: TabKey) => void }) {
  const t = useT();
  const v = s.vulns!;
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        {(["p1", "p2", "p3", "p4"] as const).map((p) => v.byPriority[p] > 0 && <span key={p} className="flex items-center gap-1"><PriorityBadge p={p} /> {v.byPriority[p]}</span>)}
        {v.overdue > 0 && <Badge tone="red">{t("astat.vulns.overdue", { n: v.overdue })}</Badge>}
        {v.maxEpss != null && <Badge tone={v.maxEpss >= 0.1 ? "red" : "slate"}>{t("astat.vulns.epss", { p: (v.maxEpss * 100).toFixed(1) })}</Badge>}
      </div>
      {v.top.length > 0 ? (
        <ul className="divide-y divide-slate-100">
          {v.top.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-2 py-1.5">
              <PriorityBadge p={x.priority} />
              <Link to="/vulnerabilities/cve/$cveId" params={{ cveId: x.cveId }} className="font-mono text-brand-700 hover:underline">
                {x.cveId}
              </Link>
              {x.kev && <KevBadge />}
              <span className="text-slate-600">{x.packageName}</span>
              {x.overdue && <Badge tone="red">{t("astat.vulns.late")}</Badge>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-slate-500">{t("astat.vulns.none")}</p>
      )}
      <button type="button" className="mt-2 text-brand-700 hover:underline" onClick={() => onTab("vulns")}>
        {t("astat.vulns.all")}
      </button>
    </div>
  );
}

/** Detail zranitelností z katalogu CISA KEV: co o útoku říká katalog a co k CVE zachytil SOC na tomto aktivu. */
export function KevList({ items }: { items: AssetStatusKevDto[] }) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(items[0]?.cveId ?? null);
  if (!items.length) return <p className="text-slate-500">{t("astat.kev.none")}</p>;
  return (
    <ul className="divide-y divide-slate-100" data-testid="asset-kev-list">
      {items.map((k) => (
        <li key={k.cveId} className="py-2">
          <button type="button" className="flex w-full flex-wrap items-center gap-2 text-left" onClick={() => setOpen((o) => (o === k.cveId ? null : k.cveId))} aria-expanded={open === k.cveId}>
            {open === k.cveId ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            <span className="font-mono font-medium">{k.cveId}</span>
            <KevBadge ransomware={k.ransomware} />
            <span className="text-slate-700">{k.name ?? [k.vendor, k.product].filter(Boolean).join(" ")}</span>
            {k.alerts && k.alerts.length > 0 && <Badge tone="red">{t("astat.kev.alertCount", { n: k.alerts.length })}</Badge>}
          </button>
          {open === k.cveId && (
            <div className="mt-2 grid gap-4 pl-6 lg:grid-cols-2">
              <div>
                <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{t("astat.kev.catalog")}</h4>
                {(k.vendor || k.product) && <Row label={t("astat.kev.product")}>{[k.vendor, k.product].filter(Boolean).join(" – ")}</Row>}
                {k.description ? <Row label={t("astat.kev.attack")}>{k.description}</Row> : <Row label={t("astat.kev.attack")}><span className="text-slate-500">{t("astat.kev.noDesc")}</span></Row>}
                <Row label={t("astat.kev.ransomwareLabel")}>{k.ransomware ? <span className="font-medium text-red-700">{t("astat.kev.ransomwareYes")}</span> : t("astat.kev.ransomwareUnknown")}</Row>
                {k.cwes.length > 0 && <Row label="CWE">{k.cwes.join(", ")}</Row>}
                {k.action && <Row label={t("astat.kev.action")}>{k.action}</Row>}
                <Row label={t("astat.kev.dates")}>
                  {t("astat.kev.added", { d: k.dateAdded ? fmtDay(k.dateAdded) : "—" })}
                  {k.kevDueDate && ` · ${t("astat.kev.cisaDue", { d: fmtDay(k.kevDueDate) })}`}
                </Row>
              </div>
              <div>
                <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{t("astat.kev.here")}</h4>
                <Row label={t("astat.kev.where")}>
                  {[k.packageName && `${k.packageName}${k.packageVersion ? ` ${k.packageVersion}` : ""}`, k.endpoint].filter(Boolean).join(" · ") || "—"}
                </Row>
                <Row label={t("astat.kev.fixBy")}>
                  {k.due ? <span className={k.overdue ? "font-medium text-red-700" : undefined}>{fmtDay(k.due)}{k.overdue && ` (${t("astat.vulns.late")})`}</span> : "—"}
                  {k.epss != null && ` · EPSS ${(k.epss * 100).toFixed(1)} %`}
                </Row>
                <Row label={t("astat.kev.soc")}>
                  {k.alerts == null ? (
                    <span className="text-slate-500">{t("astat.kev.socNoPerm")}</span>
                  ) : k.alerts.length ? (
                    <ul className="space-y-1">
                      {k.alerts.map((al) => (
                        <li key={al.id}>
                          <Link to="/soc/alerts/$alertId" params={{ alertId: al.id }} className="text-brand-700 hover:underline">
                            {al.title}
                          </Link>
                          <span className="text-xs text-slate-500">
                            {" "}
                            · {t("astat.kev.alertMeta", { level: al.ruleLevel, n: al.count, at: fmtDate(al.lastSeen) })}
                            {al.mitreIds.length > 0 && ` · ${al.mitreIds.slice(0, 3).join(", ")}`}
                          </span>
                          {al.exploit && (
                            <span className="ml-1">
                              <Badge tone="red">{t("astat.kev.exploit")}</Badge>
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-emerald-700">{t("astat.kev.socNone")}</span>
                  )}
                </Row>
                <Link to="/vulnerabilities/cve/$cveId" params={{ cveId: k.cveId }} className="mt-1 inline-block text-brand-700 hover:underline">
                  {t("astat.kev.cveDetail")}
                </Link>
              </div>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function FindingsDetail({ s, onTab }: { s: AssetStatusDto; onTab: (tab: TabKey) => void }) {
  const t = useT();
  const f = s.findings!;
  const tone = (sv: string): Tone => (sv === "critical" || sv === "high" ? "red" : sv === "medium" ? "amber" : "slate");
  return (
    <div>
      <p className="mb-2 text-slate-600">
        {t("astat.findings.split", { host: f.host })}
        {f.tests != null && ` · ${t("astat.findings.tests", { n: f.tests })}`}
      </p>
      <ul className="divide-y divide-slate-100">
        {f.items.map((x) => (
          <li key={x.kind + x.id} className="flex flex-wrap items-center gap-2 py-1.5">
            <Badge tone={tone(x.severity)}>{t.lbl(FINDING_LABELS.severity[x.severity as keyof typeof FINDING_LABELS.severity] ?? x.severity)}</Badge>
            <span className="text-slate-800">{x.kind === "host" ? t.lbl(hostFindingLabel(x)) : x.title}</span>
            {(x.kind === "test" ? x.subject : hostFindingSubject(x)) && <span className="font-mono text-xs text-slate-500">{x.kind === "test" ? x.subject : hostFindingSubject(x)}</span>}
            <span className="text-xs text-slate-500">{t(x.kind === "host" ? "astat.findings.fromHost" : "astat.findings.fromTest")}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="mt-2 text-brand-700 hover:underline" onClick={() => onTab("tasks")}>
        {t("astat.gov.openTasks")}
      </button>
    </div>
  );
}

function IncidentsDetail({ s }: { s: AssetStatusDto }) {
  const t = useT();
  const inc = s.incidents!;
  return (
    <ul className="divide-y divide-slate-100">
      {inc.items.map((i) => (
        <li key={i.id} className="flex flex-wrap items-center gap-2 py-1.5">
          <Link to="/incidents/$incidentId" params={{ incidentId: i.id }} className="text-brand-700 hover:underline">
            {i.code ? `${i.code} – ` : ""}
            {i.title}
          </Link>
          <Badge tone={i.status === "resolved" || i.status === "closed" ? "slate" : "red"}>{t.lbl(INCIDENT_LABELS.status[i.status as keyof typeof INCIDENT_LABELS.status] ?? i.status)}</Badge>
          <span className="text-xs text-slate-500">{fmtDay(i.detectedAt)}</span>
        </li>
      ))}
    </ul>
  );
}

function RisksDetail({ s, onTab }: { s: AssetStatusDto; onTab: (tab: TabKey) => void }) {
  const t = useT();
  const r = s.risks!;
  return (
    <div>
      {r.items.length ? (
        <ul className="divide-y divide-slate-100">
          {r.items.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-2 py-1.5">
              <RiskLevelBadge level={x.level} />
              <Link to="/risks/$riskId" params={{ riskId: x.id }} className="text-brand-700 hover:underline">
                {x.code ? `${x.code} – ` : ""}
                {x.name}
              </Link>
              {x.residualLevel && <span className="text-xs text-slate-500">{t("astat.risks.residual")} <RiskLevelBadge level={x.residualLevel} /></span>}
              {x.acceptable === false && <Badge tone="red">{t("astat.risks.overOne")}</Badge>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-slate-500">{t("astat.risks.noneHint")}</p>
      )}
      <button type="button" className="mt-2 text-brand-700 hover:underline" onClick={() => onTab("governance")}>
        {t("astat.risks.all")}
      </button>
    </div>
  );
}

function GovernanceDetail({ s, onTab }: { s: AssetStatusDto; onTab: (tab: TabKey) => void }) {
  const t = useT();
  const g = s.governance;
  return (
    <div>
      {g.gaps.length > 0 ? (
        <>
          <p className="mb-1 text-slate-600">{t("astat.gov.missing")}</p>
          <ul className="mb-3 list-inside list-disc text-slate-800">
            {g.gaps.map((x) => (
              <li key={x}>{t(`astat.gap.${x}`)}</li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mb-3 text-emerald-700">{t("astat.gov.completeText")}</p>
      )}
      {g.docs && (
        <Row label={t("astat.gov.docsLabel")}>
          {t("astat.gov.docsDetail", { n: g.docs.count })}
          {g.docs.draft > 0 && ` · ${t("astat.gov.drafts", { n: g.docs.draft })}`}
          {g.docs.overdueReview > 0 && <span className="text-red-700"> · {t("astat.gov.reviewOverdue", { n: g.docs.overdueReview })}</span>}
        </Row>
      )}
      {g.tasks && (
        <Row label={t("astat.gov.tasksLabel")}>
          {t("astat.gov.tasksDetail", { n: g.tasks.open })}
          {g.tasks.overdue > 0 && <span className="text-red-700"> · {t("astat.gov.tasksOverdue", { n: g.tasks.overdue })}</span>}
        </Row>
      )}
      <div className="mt-2 flex gap-4">
        <button type="button" className="text-brand-700 hover:underline" onClick={() => onTab("governance")}>
          {t("astat.gov.openGov")}
        </button>
        <button type="button" className="text-brand-700 hover:underline" onClick={() => onTab("tasks")}>
          {t("astat.gov.openTasks")}
        </button>
      </div>
    </div>
  );
}
