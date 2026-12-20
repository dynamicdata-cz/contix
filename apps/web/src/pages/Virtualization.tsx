import { assetsNav } from "@/components/moduleNav";
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Field, Input, PageHeader, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { fmtDate } from "@/lib/utils";
import type { VirtFleetDto, VirtHostDto, VirtPlacementResult, VirtSeriesPoint } from "@contix/shared";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

/* Virtualizace a kapacita (v1.210, ADR-286): KVM hostitelé z agenta CONTIX – kapacita, VM, trendy, nálezy.
 * v1.211 (ADR-288): přehled hostitelů, test výpadku N+1, umístění nového VM, snapshoty a obrazy disků. */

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
  const series = useQuery({
    queryKey: ["virt-series", h.agentId, days],
    queryFn: () => api.virtualization.series(h.agentId, days),
  });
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
              {
                k: "memAvailablePct",
                label: t("virt.memAvail"),
                color: "#2563eb",
              },
              {
                k: "storageUsedPct",
                label: t("virt.storageUsed"),
                color: "#d97706",
              },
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
              {s.provisionedBytes != null && s.provisionedBytes > 0 && (
                <span className="text-slate-600"> · {s.provisionedBytes > s.capacityBytes ? <Badge tone="amber">{t("virt.provisioned", { v: gibB(s.provisionedBytes) })}</Badge> : t("virt.provisioned", { v: gibB(s.provisionedBytes) })}</span>
              )}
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
              <th className="pr-3">{t("virt.backup")}</th>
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
                  <td className="pr-3" data-testid={`virt-backup-${v.name}`}>
                    {v.backup == null ? (
                      "–"
                    ) : v.backup.state === "ok" ? (
                      <Badge tone="green">{v.backup.lastAt ? fmtDate(v.backup.lastAt) : t("virt.backup.via", { v: v.backup.targets.join(", ") })}</Badge>
                    ) : v.backup.state === "stale" ? (
                      <Badge tone="amber">{fmtDate(v.backup.lastAt!)}</Badge>
                    ) : (
                      <Badge tone={v.state === "running" ? "red" : "slate"}>{t("virt.backup.none")}</Badge>
                    )}
                  </td>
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
      {c.snapshots.length > 0 && (
        <div className="overflow-x-auto" data-testid="virt-snapshots">
          <h3 className="mb-1 font-medium">{t("virt.snapshots", { n: c.snapshots.length })}</h3>
          <p className="mb-1 text-xs text-slate-500">{t("virt.snap.note")}</p>
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="py-1 pr-3">{t("virt.vm")}</th>
                <th className="pr-3">{t("virt.snap.name")}</th>
                <th className="pr-3">{t("virt.snap.created")}</th>
                <th className="pr-3">{t("virt.snap.age")}</th>
                <th>{t("virt.state")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {c.snapshots.map((x) => (
                <tr key={x.vm + x.name}>
                  <td className="py-1 pr-3">{x.vm}</td>
                  <td className="pr-3 font-mono">{x.name}</td>
                  <td className="pr-3">{x.createdAt ? fmtDate(x.createdAt) : "–"}</td>
                  <td className="pr-3">{x.ageDays == null ? "–" : <Badge tone={x.ageDays > 7 ? "amber" : "slate"}>{t("virt.snap.ageDays", { n: x.ageDays })}</Badge>}</td>
                  <td>{x.state}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="overflow-x-auto" data-testid="virt-volumes">
        <h3 className="mb-1 font-medium">{t("virt.waste")}</h3>
        {c.volumes == null ? (
          <p className="text-slate-500">{t("virt.waste.none")}</p>
        ) : (
          <>
            {c.orphanBytes > 0 && <p className="mb-1 text-sm text-amber-700">{t("virt.waste.total", { v: gibB(c.orphanBytes) })}</p>}
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-1 pr-3">{t("virt.waste.file")}</th>
                  <th className="pr-3">{t("virt.waste.format")}</th>
                  <th className="pr-3">{t("virt.waste.size")}</th>
                  <th className="pr-3">{t("virt.waste.usedBy")}</th>
                  <th className="pr-3">{t("virt.waste.mode")}</th>
                  <th>{t("virt.waste.modified")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {c.volumes.map((v) => (
                  <tr key={v.path} data-testid={`virt-volume-${v.path.split("/").pop()}`}>
                    <td className="py-1 pr-3 font-mono" title={v.backing ? `backing: ${v.backing}` : v.path}>
                      {v.path.split("/").pop()}
                    </td>
                    <td className="pr-3">{v.format}</td>
                    <td className="pr-3">
                      {gibB(v.allocatedBytes)} / {gibB(v.virtualBytes)}
                    </td>
                    <td className="pr-3">{v.usedBy.length ? v.usedBy.join(", ") : <Badge tone={v.format === "iso" ? "slate" : "amber"}>{v.format === "iso" ? t("virt.waste.iso") : t("virt.waste.orphan")}</Badge>}</td>
                    <td className="pr-3">{v.mode ? <Badge tone={v.format !== "iso" && (parseInt(v.mode, 8) & 4) !== 0 ? "amber" : "slate"}>{v.mode}</Badge> : "–"}</td>
                    <td>{v.modifiedAt ? fmtDate(v.modifiedAt) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}

/** Přehled všech hostitelů + test výpadku N+1 (v1.211). */
function FleetCard({ f }: { f: VirtFleetDto }) {
  const t = useT();
  const s = f.summary;
  const n1 = f.failover;
  return (
    <Card data-testid="virt-fleet">
      <CardHeader title={t("virt.fleet")} />
      <div className="grid gap-4 px-5 pb-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
        <div>
          <div className="text-xs text-slate-500">{t("virt.fleet.hosts")}</div>
          <div className="text-lg font-semibold">{s.hosts}</div>
          {s.hostsStale > 0 && <Badge tone="amber">{t("virt.fleet.stale", { n: s.hostsStale })}</Badge>}
        </div>
        <div>
          <div className="text-xs text-slate-500">{t("virt.vms")}</div>
          <div className="text-lg font-semibold">
            {s.vmRunning}/{s.vmCount}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">vCPU</div>
          <div className="text-lg font-semibold">
            {s.vcpusRunning}/{s.cpus}
          </div>
          {s.vcpuRatio != null && <Badge tone={tone(s.vcpuRatio, 3, 4.01)}>{s.vcpuRatio}:1</Badge>}
        </div>
        <div>
          <div className="text-xs text-slate-500">{t("virt.fleet.mem")}</div>
          <div className="text-lg font-semibold">
            {gib(s.memAssignedKiB)} / {gib(s.memTotalKiB)}
          </div>
          <Badge tone={tone(s.memCommitPct, 90, 100.01)}>{pct(s.memCommitPct)}</Badge>
        </div>
        <div>
          <div className="text-xs text-slate-500">{t("virt.fleet.storage")}</div>
          <div className="text-lg font-semibold">{gibB(s.storageCapacityBytes)}</div>
          <Badge tone={tone(s.storageUsedPct, 80, 90)}>{pct(s.storageUsedPct)}</Badge> <span className="text-xs text-slate-500">{t("virt.fleet.free", { v: gibB(s.storageFreeBytes) })}</span>
        </div>
        <div>
          <div className="text-xs text-slate-500">
            {t("virt.fleet.waste")} · {t("virt.fleet.snapshots")}
          </div>
          <div className="text-lg font-semibold">
            {gibB(s.orphanBytes)} · {s.snapshots}
          </div>
          {s.backup && (
            <div className="mt-1 text-xs" data-testid="virt-fleet-backup">
              {t("virt.fleet.backup")} <Badge tone={s.backup.ok === s.backup.known ? "green" : "amber"}>{s.backup.ok}/{s.backup.known}</Badge>
            </div>
          )}
        </div>
      </div>
      <div className="border-t border-slate-100 px-5 py-4 text-sm" data-testid="virt-n1">
        <h3 className="mb-1 font-medium">{t("virt.n1")}</h3>
        {n1.singleHost ? (
          <p className="text-amber-700">{t("virt.n1.single")}</p>
        ) : (
          <>
            <p className={n1.ok ? "text-green-700" : "text-amber-700"}>{n1.ok ? t("virt.n1.ok") : t("virt.n1.fail")}</p>
            <ul className="mt-2 space-y-2">
              {n1.results.map((r) => (
                <li key={r.agentId}>
                  <Badge tone={r.ok ? "green" : "red"}>{r.ok ? "OK" : t("virt.n1.unplaced")}</Badge>{" "}
                  {t("virt.n1.host", {
                    name: r.name,
                    n: r.vmRunning,
                    mem: gib(r.memRunningKiB),
                  })}
                  {r.placed.length > 0 && (
                    <div className="text-xs text-slate-600">
                      {t("virt.n1.placed", {
                        list: r.placed.map((p) => `${p.vm} → ${p.to}`).join(", "),
                      })}
                    </div>
                  )}
                  {r.unplaced.map((u) => (
                    <div key={u.vm} className="text-xs text-red-700">
                      {u.vm}: {u.reason}
                    </div>
                  ))}
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="mt-2 text-xs text-slate-500">{t("virt.n1.note")}</p>
      </div>
    </Card>
  );
}

/** Umístění nového VM (v1.211) – jen výpočet nad posledními daty, nic se nemění. */
function PlacementCard() {
  const t = useT();
  const [form, setForm] = useState({
    vcpus: "2",
    memoryGiB: "4",
    diskGiB: "50",
  });
  const [res, setRes] = useState<VirtPlacementResult[] | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setErr(null);
    try {
      setRes(
        await api.virtualization.placement({
          vcpus: Number(form.vcpus) || 1,
          memoryGiB: Number(form.memoryGiB) || 1,
          diskGiB: Number(form.diskGiB) || 0,
        }),
      );
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card data-testid="virt-placement">
      <CardHeader title={t("virt.place")} />
      <form
        className="flex flex-wrap items-end gap-3 px-5 pb-3 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <Field label={t("virt.place.vcpus")}>
          <Input type="number" min={1} max={512} value={form.vcpus} onChange={(e) => setForm({ ...form, vcpus: e.target.value })} className="w-24" data-testid="virt-place-vcpus" />
        </Field>
        <Field label={t("virt.place.mem")}>
          <Input type="number" min={0.25} step={0.25} value={form.memoryGiB} onChange={(e) => setForm({ ...form, memoryGiB: e.target.value })} className="w-28" data-testid="virt-place-mem" />
        </Field>
        <Field label={t("virt.place.disk")}>
          <Input type="number" min={0} value={form.diskGiB} onChange={(e) => setForm({ ...form, diskGiB: e.target.value })} className="w-28" data-testid="virt-place-disk" />
        </Field>
        <Button type="submit" disabled={busy} data-testid="virt-place-run">
          {t("virt.place.run")}
        </Button>
      </form>
      <div className="px-5 pb-4 text-sm">
        <ErrorBox error={err} />
        {res && (
          <ul className="space-y-2" data-testid="virt-place-results">
            {!res.some((r) => r.fits) && <li className="text-amber-700">{t("virt.place.none")}</li>}
            {res.map((r) => (
              <li key={r.agentId}>
                <Badge tone={r.fits ? "green" : "slate"}>{r.fits ? t("virt.place.fits") : t("virt.place.nofit")}</Badge> <span className="font-medium">{r.name}</span>
                {r.fits ? (
                  <span className="text-slate-600">
                    {" "}
                    ·{" "}
                    {t("virt.place.after", {
                      mem: pct(r.after.memCommitPct),
                      cpu: r.after.vcpuRatio == null ? "–" : `${r.after.vcpuRatio}:1`,
                      sto: r.storage ? `${pct(r.after.storageUsedPct)} (${r.storage})` : "–",
                    })}
                  </span>
                ) : (
                  r.reasons.map((x) => (
                    <div key={x} className="text-xs text-slate-600">
                      {x}
                    </div>
                  ))
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-slate-500">{t("virt.place.note")}</p>
      </div>
    </Card>
  );
}

export function VirtualizationPage() {
  const t = useT();
  const q = useQuery({
    queryKey: ["virt-hosts"],
    queryFn: api.virtualization.hosts,
    refetchInterval: 5 * 60_000,
  });
  const fleet = useQuery({
    queryKey: ["virt-fleet"],
    queryFn: api.virtualization.fleet,
    refetchInterval: 5 * 60_000,
    enabled: !!q.data?.length,
  });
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
        <div className="space-y-6">
          {fleet.data && <FleetCard f={fleet.data} />}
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
                        {red ? <Badge tone="red">{t("virt.findings", { n: h.findings.length })}</Badge> : h.findings.length ? <Badge tone="amber">{t("virt.findings", { n: h.findings.length })}</Badge> : null}{" "}
                        {c.sampledAt ? fmtDate(c.sampledAt) : t("virt.noSample")}
                      </span>
                    </button>
                    {open === h.agentId && <HostDetail h={h} />}
                  </li>
                );
              })}
            </ul>
          </Card>
          <PlacementCard />
        </div>
      )}
    </>
  );
}
