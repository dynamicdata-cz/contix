import { assetsNav } from "@/components/moduleNav";
import { Badge, Card, CardHeader, EmptyState, ErrorBox, PageHeader, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { fmtDate } from "@/lib/utils";
import type { VirtHostDto, VirtSeriesPoint } from "@contix/shared";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

/* Virtualizace a kapacita (v1.210, ADR-286): KVM hostitelé z agenta CONTIX – kapacita, VM, trendy, nálezy. */

const gib = (kib: number | null | undefined) => (kib == null ? "–" : `${(kib / 1048576).toFixed(1)} GiB`);
const gibB = (b: number | null | undefined) => (b == null ? "–" : `${(b / 1073741824).toFixed(0)} GiB`);
const pct = (v: number | null | undefined) => (v == null ? "–" : `${v} %`);
const tone = (v: number | null, warn: number, crit: number, invert = false) => {
  if (v == null) return "slate" as const;
  const bad = invert ? v < crit : v >= crit;
  const mid = invert ? v < warn : v >= warn;
  return bad ? ("red" as const) : mid ? ("amber" as const) : ("green" as const);
};

/** Jednoduchý čárový graf (SVG) – hodnoty 0–100 %. */
function MiniChart({ points, keys }: { points: VirtSeriesPoint[]; keys: { k: keyof VirtSeriesPoint; label: string; color: string }[] }) {
  const w = 640;
  const h = 140;
  if (points.length < 2) return null;
  const t0 = new Date(points[0]!.ts).getTime();
  const t1 = new Date(points[points.length - 1]!.ts).getTime() || t0 + 1;
  const x = (ts: string) => ((new Date(ts).getTime() - t0) / (t1 - t0 || 1)) * (w - 10) + 5;
  const y = (v: number) => h - 5 - (Math.max(0, Math.min(100, v)) / 100) * (h - 10);
  return (
    <figure>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-36 w-full" role="img" aria-label={keys.map((k) => k.label).join(", ")}>
        {[25, 50, 75].map((g) => (
          <line key={g} x1={0} x2={w} y1={y(g)} y2={y(g)} stroke="#e2e8f0" strokeDasharray="3 3" />
        ))}
        {keys.map((k) => {
          const d = points
            .filter((p) => typeof p[k.k] === "number")
            .map((p, i) => `${i ? "L" : "M"}${x(p.ts).toFixed(1)},${y(p[k.k] as number).toFixed(1)}`)
            .join(" ");
          return d ? <path key={String(k.k)} d={d} fill="none" stroke={k.color} strokeWidth={2} /> : null;
        })}
      </svg>
      <figcaption className="flex flex-wrap gap-3 text-xs text-slate-600">
        {keys.map((k) => (
          <span key={String(k.k)} className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-3 rounded" style={{ background: k.color }} />
            {k.label}
          </span>
        ))}
        <span className="ml-auto">
          {fmtDate(points[0]!.ts)} – {fmtDate(points[points.length - 1]!.ts)}
        </span>
      </figcaption>
    </figure>
  );
}

function HostDetail({ h }: { h: VirtHostDto }) {
  const t = useT();
  const [days, setDays] = useState(7);
  const series = useQuery({ queryKey: ["virt-series", h.agentId, days], queryFn: () => api.virtualization.series(h.agentId, days) });
  const c = h.capacity;
  return (
    <div className="space-y-4 border-t border-slate-100 px-5 py-4 text-sm" data-testid="virt-host-detail">
      {h.findings.length > 0 && (
        <ul className="space-y-1">
          {h.findings.map((f) => (
            <li key={f.code + f.text}>
              <Badge tone={f.level === "red" ? "red" : "amber"}>{f.level === "red" ? t("virt.crit") : t("virt.warn")}</Badge> {f.text}
            </li>
          ))}
        </ul>
      )}
      <div>
        <div className="mb-1 flex items-center gap-2">
          <h3 className="font-medium">{t("virt.trend")}</h3>
          <select className="rounded border border-slate-300 px-2 py-0.5 text-xs" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label={t("virt.period")}>
            {[1, 7, 30].map((d) => (
              <option key={d} value={d}>
                {t("virt.days", { n: d })}
              </option>
            ))}
          </select>
        </div>
        {series.data && series.data.length > 1 ? (
          <MiniChart
            points={series.data}
            keys={[
              { k: "memAvailablePct", label: t("virt.memAvail"), color: "#2563eb" },
              { k: "storageUsedPct", label: t("virt.storageUsed"), color: "#d97706" },
              { k: "swapUsedPct", label: t("virt.swap"), color: "#dc2626" },
            ]}
          />
        ) : (
          <p className="text-slate-500">{t("virt.noTrend")}</p>
        )}
      </div>
      <div>
        <h3 className="mb-1 font-medium">{t("virt.storage")}</h3>
        <ul className="space-y-0.5">
          {c.storage.map((s) => (
            <li key={s.key}>
              <span className="font-mono">{s.pools.join(", ")}</span> {s.target && <span className="text-slate-500">({s.target})</span>}: {gibB(s.allocationBytes)} / {gibB(s.capacityBytes)}{" "}
              <Badge tone={tone(s.usedPct, 80, 90)}>{pct(s.usedPct)}</Badge>
              {s.daysToFull != null && <span className="text-slate-600"> · {t("virt.full", { n: Math.ceil(s.daysToFull) })}</span>}
            </li>
          ))}
        </ul>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-slate-500">
            <tr>
              <th className="py-1 pr-3">{t("virt.vm")}</th>
              <th className="pr-3">{t("virt.state")}</th>
              <th className="pr-3">vCPU</th>
              <th className="pr-3">{t("virt.cpu")}</th>
              <th className="pr-3">{t("virt.memMax")}</th>
              <th className="pr-3">{t("virt.rss")}</th>
              <th className="pr-3">{t("virt.disk")}</th>
              <th className="pr-3">{t("virt.autostart")}</th>
              <th>{t("virt.asset")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {c.vms.map((v) => {
              const asset = h.vmAssets[v.key];
              return (
                <tr key={v.key} data-testid={`virt-vm-${v.name}`}>
                  <td className="py-1 pr-3 font-medium">{v.name}</td>
                  <td className="pr-3">
                    <Badge tone={v.state === "running" ? "green" : v.state === "crashed" ? "red" : v.state === "paused" ? "amber" : "slate"}>{v.state}</Badge>
                  </td>
                  <td className="pr-3">{v.vcpus}</td>
                  <td className="pr-3">{pct(v.cpuPct)}</td>
                  <td className="pr-3">{gib(v.maxMemoryKiB)}</td>
                  <td className="pr-3">{gib(v.rssKiB)}</td>
                  <td className="pr-3">
                    {gibB(v.diskAllocationBytes)} / {gibB(v.diskCapacityBytes)}
                  </td>
                  <td className="pr-3">{v.autostart ? "✓" : <Badge tone={v.state === "running" ? "amber" : "slate"}>{t("virt.no")}</Badge>}</td>
                  <td>
                    {asset ? (
                      <Link to="/assets/$assetId" params={{ assetId: asset.id }} className="text-brand-700 hover:underline">
                        {asset.name}
                      </Link>
                    ) : (
                      <span className="text-slate-400">{t("virt.unmatched")}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function VirtualizationPage() {
  const t = useT();
  const q = useQuery({ queryKey: ["virt-hosts"], queryFn: api.virtualization.hosts, refetchInterval: 5 * 60_000 });
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <PageHeader nav={assetsNav(t)} title={t("virt.title")} subtitle={t("virt.subtitle")} />
      <ErrorBox error={q.error} />
      {q.isLoading ? (
        <Skeleton className="h-40" />
      ) : !q.data?.length ? (
        <EmptyState>{t("virt.empty")}</EmptyState>
      ) : (
        <Card data-testid="virt-hosts">
          <CardHeader title={t("virt.hosts", { n: q.data.length })} />
          <ul className="divide-y divide-slate-100">
            {q.data.map((h) => {
              const c = h.capacity;
              const red = h.findings.filter((f) => f.level === "red").length;
              return (
                <li key={h.agentId} data-testid={`virt-host-${h.hostname}`}>
                  <button type="button" className="flex w-full flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3 text-left text-sm hover:bg-slate-50" aria-expanded={open === h.agentId} onClick={() => setOpen(open === h.agentId ? null : h.agentId)}>
                    <span className="min-w-40 font-medium">
                      {h.assetId ? (
                        <Link to="/assets/$assetId" params={{ assetId: h.assetId }} className="text-brand-700 hover:underline" onClick={(e) => e.stopPropagation()}>
                          {h.assetName ?? h.hostname}
                        </Link>
                      ) : (
                        h.hostname
                      )}
                    </span>
                    <span>
                      {t("virt.vms")}: {c.vmRunning}/{c.vmCount}
                    </span>
                    <span>
                      vCPU {c.vcpusRunning}/{c.cpus} {c.vcpuRatio != null && <Badge tone={tone(c.vcpuRatio, 3, 4.01)}>{c.vcpuRatio}:1</Badge>}
                    </span>
                    <span>
                      {t("virt.memCommit")} <Badge tone={tone(c.memCommitPct, 90, 100.01)}>{pct(c.memCommitPct)}</Badge>
                    </span>
                    <span>
                      {t("virt.memAvail")} <Badge tone={tone(c.memAvailablePct, 20, 10, true)}>{pct(c.memAvailablePct)}</Badge>
                    </span>
                    <span>
                      {t("virt.storageUsed")} <Badge tone={tone(Math.max(0, ...c.storage.map((s) => s.usedPct)), 80, 90)}>{pct(c.storage.length ? Math.max(...c.storage.map((s) => s.usedPct)) : null)}</Badge>
                    </span>
                    <span className="ml-auto text-xs text-slate-500">
                      {red ? <Badge tone="red">{t("virt.findings", { n: h.findings.length })}</Badge> : h.findings.length ? <Badge tone="amber">{t("virt.findings", { n: h.findings.length })}</Badge> : null} {c.sampledAt ? fmtDate(c.sampledAt) : t("virt.noSample")}
                    </span>
                  </button>
                  {open === h.agentId && <HostDetail h={h} />}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
