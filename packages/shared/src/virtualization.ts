import { z } from "zod";

/* ============================================================
 * Virtualizace a kapacita (v1.210, ADR-286): KVM/libvirt hostitelé z agenta CONTIX 0.7.
 * Agent posílá konfiguraci (modul `kvm` stavu agenta – hostitel, VM, pooly) a každých 5 minut kapacitní vzorek
 * ve zprávě hello. Zde je výpočet kapacity, trendu a nálezů – čisté funkce, stejné v API, webu i testech.
 * Datový model je nezávislý na libvirtu (později Proxmox přes API).
 * ============================================================ */

const n = z.coerce.number().finite().catch(0);
const str = (max: number) => z.string().max(max).catch("");

export const VirtSample = z.object({
  host: z
    .object({ memTotalKiB: n, memAvailableKiB: n, swapTotalKiB: n, swapFreeKiB: n, ksmSharedPages: n, load1: n, load5: n, cpus: n })
    .partial()
    .default({}),
  domains: z
    .array(
      z
        .object({
          name: str(200),
          state: str(20),
          cpuTimeNs: n,
          vcpus: n,
          balloonCurrentKiB: n,
          balloonMaxKiB: n,
          rssKiB: n,
          guestAvailableKiB: n,
          guestUnusedKiB: n,
          guestUsableKiB: n,
          swapInKiB: n,
          swapOutKiB: n,
          majorFaults: n,
          diskAllocationBytes: n,
          diskCapacityBytes: n,
        })
        .partial()
        .extend({ name: str(200) }),
    )
    .max(500)
    .catch([]),
  pools: z
    .array(z.object({ name: str(200), target: str(500), capacityBytes: n, allocationBytes: n, availableBytes: n }).partial().extend({ name: str(200) }))
    .max(100)
    .catch([]),
});
export type VirtSample = z.infer<typeof VirtSample>;

/** Konfigurace z modulu `kvm` stavu agenta. */
export interface VirtInventory {
  host: { cpus: number; sockets: number; coresPerSocket: number; threadsPerCore: number; memoryKiB: number; model: string } | null;
  vms: { key: string; name: string; uuid: string; state: string; autostart: boolean; persistent: boolean; vcpus: number; maxMemoryKiB: number; macs: string[]; disks: { target: string; device: string; source: string }[]; graphics: { type: string; listen: string }[]; guestAgent: boolean; security: string }[];
  pools: { name: string; state: string; autostart: boolean; type: string; target: string; capacityBytes: number }[];
}

const o = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const s = (v: unknown, max = 500) => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const arr = (v: unknown) => (Array.isArray(v) ? v : []);

/** Modul `kvm` stavu agenta → konfigurace (null = hostitel není KVM). */
export function virtInventoryFromModule(mod: Record<string, unknown> | undefined | null): VirtInventory | null {
  if (!mod || !Object.keys(mod).length) return null;
  const h = o(mod.host);
  const inv: VirtInventory = {
    host: Object.keys(h).length ? { cpus: num(h.cpus), sockets: num(h.sockets), coresPerSocket: num(h.coresPerSocket), threadsPerCore: num(h.threadsPerCore), memoryKiB: num(h.memoryKiB), model: s(h.model, 100) } : null,
    vms: [],
    pools: [],
  };
  for (const [k, raw] of Object.entries(mod)) {
    const v = o(raw);
    if (k.startsWith("vm:"))
      inv.vms.push({
        key: k.slice(3, 200),
        name: s(v.name, 200),
        uuid: s(v.uuid, 64),
        state: s(v.state, 20) || "unknown",
        autostart: v.autostart === true,
        persistent: v.persistent === true,
        vcpus: num(v.vcpus),
        maxMemoryKiB: num(v.maxMemoryKiB),
        macs: arr(v.macs).map((m) => s(m, 32).toLowerCase()).filter(Boolean).slice(0, 32),
        disks: arr(v.disks).slice(0, 64).map((d) => ({ target: s(o(d).target, 40), device: s(o(d).device, 20), source: s(o(d).source, 500) })),
        graphics: arr(v.graphics).slice(0, 8).map((g) => ({ type: s(o(g).type, 20), listen: s(o(g).listen, 100) })),
        guestAgent: v.guestAgent === true,
        security: s(v.security, 40),
      });
    else if (k.startsWith("pool:")) inv.pools.push({ name: s(v.name, 200) || k.slice(5), state: s(v.state, 20), autostart: v.autostart === true, type: s(v.type, 20), target: s(v.target, 500), capacityBytes: num(v.capacityBytes) });
  }
  inv.vms.sort((a, b) => a.name.localeCompare(b.name));
  inv.pools.sort((a, b) => a.name.localeCompare(b.name));
  return inv;
}

/* ---------- prahy ---------- */

export const VIRT_THRESHOLDS = {
  /** Přidělená paměť běžících VM vůči fyzické RAM (%). */
  memCommitWarn: 100,
  /** Dostupná paměť hostitele (%). */
  memAvailWarn: 20,
  memAvailCrit: 10,
  /** Využitý swap hostitele (%). */
  swapWarn: 25,
  /** Obsazení úložiště (%). */
  storageWarn: 80,
  storageCrit: 90,
  /** Odhad zaplnění (dny). */
  forecastWarn: 30,
  forecastCrit: 7,
  /** Poměr vCPU běžících VM k logickým CPU. */
  vcpuRatioWarn: 4,
} as const;

/* ---------- výpočet ---------- */

export interface VirtStorage {
  /** Pooly na stejném místě (cílová cesta) se počítají jednou – `boot` a `default` bývají tentýž adresář. */
  key: string;
  pools: string[];
  target: string;
  capacityBytes: number;
  allocationBytes: number;
  availableBytes: number;
  usedPct: number;
  /** Odhad dnů do zaplnění z trendu (null = neroste nebo málo dat). */
  daysToFull: number | null;
  /** Růst za den (B) z lineárního trendu. */
  growthPerDay: number | null;
}

export interface VirtVm {
  key: string;
  name: string;
  state: string;
  autostart: boolean;
  vcpus: number;
  maxMemoryKiB: number;
  currentMemoryKiB: number | null;
  rssKiB: number | null;
  /** Využití CPU VM v % jednoho vCPU × počet vCPU (100 % = všechny vCPU naplno), z rozdílu dvou vzorků. */
  cpuPct: number | null;
  guestFreePct: number | null;
  swapOutKiB: number | null;
  diskAllocationBytes: number | null;
  diskCapacityBytes: number | null;
  macs: string[];
  /** Konzole naslouchá mimo localhost/soket. */
  exposedConsole: boolean;
}

export interface VirtCapacity {
  sampledAt: string | null;
  cpus: number;
  vcpusRunning: number;
  vcpuRatio: number | null;
  memTotalKiB: number;
  memAssignedKiB: number;
  memCommitPct: number | null;
  memAvailableKiB: number | null;
  memAvailablePct: number | null;
  swapUsedPct: number | null;
  load5: number | null;
  vmCount: number;
  vmRunning: number;
  storage: VirtStorage[];
  vms: VirtVm[];
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

/** Lineární trend (nejmenší čtverce) – sklon v jednotkách za den. */
export function trendPerDay(points: { t: number; v: number }[]): number | null {
  if (points.length < 2) return null;
  const span = points[points.length - 1]!.t - points[0]!.t;
  if (span < 6 * 3600_000) return null; // méně než 6 hodin dat
  const mt = points.reduce((a, p) => a + p.t, 0) / points.length;
  const mv = points.reduce((a, p) => a + p.v, 0) / points.length;
  let num_ = 0;
  let den = 0;
  for (const p of points) {
    num_ += (p.t - mt) * (p.v - mv);
    den += (p.t - mt) ** 2;
  }
  if (!den) return null;
  return (num_ / den) * 86_400_000;
}

const isLocalListen = (l: string) => !l || l === "none" || l === "socket" || l.startsWith("127.") || l === "::1" || l === "localhost";

/**
 * Kapacita hostitele z konfigurace, posledního vzorku, předchozího vzorku (využití CPU) a historie (trend úložiště).
 * `history` = vzorky seřazené od nejstaršího (stačí pooly).
 */
export function computeVirtCapacity(inv: VirtInventory | null, last: { ts: string; sample: VirtSample } | null, prev: { ts: string; sample: VirtSample } | null = null, history: { ts: string; sample: VirtSample }[] = []): VirtCapacity {
  const smp = last?.sample;
  const cpus = inv?.host?.cpus || num(smp?.host.cpus);
  const memTotal = num(smp?.host.memTotalKiB) || inv?.host?.memoryKiB || 0;
  const byName = new Map((smp?.domains ?? []).map((d) => [d.name, d]));
  const prevByName = new Map((prev?.sample.domains ?? []).map((d) => [d.name, d]));
  const dtNs = last && prev ? (new Date(last.ts).getTime() - new Date(prev.ts).getTime()) * 1e6 : 0;
  const vms: VirtVm[] = (inv?.vms ?? []).map((v) => {
    const m = byName.get(v.name);
    const p = prevByName.get(v.name);
    const state = m?.state || v.state;
    const vcpus = num(m?.vcpus) || v.vcpus;
    const cpuPct = m && p && dtNs > 0 && vcpus > 0 && num(m.cpuTimeNs) >= num(p.cpuTimeNs) ? Math.round(((num(m.cpuTimeNs) - num(p.cpuTimeNs)) / dtNs / vcpus) * 1000) / 10 : null;
    return {
      key: v.key,
      name: v.name,
      state,
      autostart: v.autostart,
      vcpus,
      maxMemoryKiB: v.maxMemoryKiB,
      currentMemoryKiB: m ? num(m.balloonCurrentKiB) || null : null,
      rssKiB: m ? num(m.rssKiB) || null : null,
      cpuPct,
      guestFreePct: m && num(m.guestAvailableKiB) ? pct(num(m.guestUsableKiB) || num(m.guestUnusedKiB), num(m.guestAvailableKiB)) : null,
      swapOutKiB: m ? num(m.swapOutKiB) : null,
      diskAllocationBytes: m ? num(m.diskAllocationBytes) || null : null,
      diskCapacityBytes: m ? num(m.diskCapacityBytes) || null : null,
      macs: v.macs,
      exposedConsole: v.graphics.some((g) => !isLocalListen(g.listen)),
    };
  });
  const running = vms.filter((v) => v.state === "running");
  const vcpusRunning = running.reduce((a, v) => a + v.vcpus, 0);
  const memAssigned = running.reduce((a, v) => a + (v.maxMemoryKiB || 0), 0);
  const memAvail = smp ? num(smp.host.memAvailableKiB) : null;
  const swapTotal = num(smp?.host.swapTotalKiB);

  // úložiště: pooly se stejným cílem jednou
  const groups = new Map<string, VirtStorage>();
  const poolMetrics = new Map((smp?.pools ?? []).map((p) => [p.name, p]));
  const poolsSrc = inv?.pools.length ? inv.pools.map((p) => ({ name: p.name, target: p.target || poolMetrics.get(p.name)?.target || "" })) : (smp?.pools ?? []).map((p) => ({ name: p.name, target: p.target ?? "" }));
  for (const p of poolsSrc) {
    const m = poolMetrics.get(p.name);
    if (!m) continue;
    const key = p.target || `pool:${p.name}`;
    const g = groups.get(key);
    if (g) {
      g.pools.push(p.name);
      continue;
    }
    groups.set(key, { key, pools: [p.name], target: p.target, capacityBytes: num(m.capacityBytes), allocationBytes: num(m.allocationBytes), availableBytes: num(m.availableBytes), usedPct: pct(num(m.allocationBytes), num(m.capacityBytes)) ?? 0, daysToFull: null, growthPerDay: null });
  }
  for (const g of groups.values()) {
    const pts = history
      .map((h) => {
        const pm = h.sample.pools.find((x) => x.name === g.pools[0]);
        return pm ? { t: new Date(h.ts).getTime(), v: num(pm.allocationBytes) } : null;
      })
      .filter((x): x is { t: number; v: number } => !!x);
    const slope = trendPerDay(pts);
    g.growthPerDay = slope === null ? null : Math.round(slope);
    g.daysToFull = slope !== null && slope > 0 && g.availableBytes > 0 ? Math.round((g.availableBytes / slope) * 10) / 10 : null;
  }

  return {
    sampledAt: last?.ts ?? null,
    cpus,
    vcpusRunning,
    vcpuRatio: cpus ? Math.round((vcpusRunning / cpus) * 10) / 10 : null,
    memTotalKiB: memTotal,
    memAssignedKiB: memAssigned,
    memCommitPct: pct(memAssigned, memTotal),
    memAvailableKiB: memAvail,
    memAvailablePct: memAvail !== null ? pct(memAvail, memTotal) : null,
    swapUsedPct: swapTotal ? pct(swapTotal - num(smp?.host.swapFreeKiB), swapTotal) : null,
    load5: smp ? num(smp.host.load5) : null,
    vmCount: vms.length,
    vmRunning: running.length,
    storage: [...groups.values()],
    vms,
  };
}

export interface VirtFinding {
  code: "kvm_mem_commit" | "kvm_mem_low" | "kvm_swap" | "kvm_storage" | "kvm_storage_forecast" | "kvm_vcpu_ratio" | "kvm_vm_failed" | "kvm_vm_no_autostart" | "kvm_console_exposed" | "kvm_restore_space";
  level: "red" | "orange";
  text: string;
}

const gib = (kib: number) => `${Math.round((kib / 1048576) * 10) / 10} GiB`;
const gibB = (b: number) => `${Math.round((b / 1073741824) * 10) / 10} GiB`;

/** Nálezy kapacity a konfigurace hostitele (texty česky – stejně jako ostatní důvody semaforu). */
export function virtFindings(c: VirtCapacity, t = VIRT_THRESHOLDS): VirtFinding[] {
  const f: VirtFinding[] = [];
  if (c.memCommitPct !== null && c.memCommitPct > t.memCommitWarn) f.push({ level: "orange", code: "kvm_mem_commit", text: `Běžícím VM je přiděleno ${gib(c.memAssignedKiB)} paměti, tj. ${c.memCommitPct} % fyzické RAM (${gib(c.memTotalKiB)})` });
  if (c.memAvailablePct !== null && c.memAvailablePct < t.memAvailWarn)
    f.push({ level: c.memAvailablePct < t.memAvailCrit ? "red" : "orange", code: "kvm_mem_low", text: `Hostiteli zbývá ${c.memAvailablePct} % dostupné paměti (${gib(c.memAvailableKiB ?? 0)})` });
  if (c.swapUsedPct !== null && c.swapUsedPct > t.swapWarn) f.push({ level: "orange", code: "kvm_swap", text: `Hostitel používá ${c.swapUsedPct} % swapu – paměť VM se odkládá na disk` });
  for (const g of c.storage) {
    if (g.usedPct >= t.storageWarn) f.push({ level: g.usedPct >= t.storageCrit ? "red" : "orange", code: "kvm_storage", text: `Úložiště ${g.pools.join(", ")}${g.target ? ` (${g.target})` : ""} obsazeno na ${g.usedPct} %` });
    if (g.daysToFull !== null && g.daysToFull < t.forecastWarn) f.push({ level: g.daysToFull < t.forecastCrit ? "red" : "orange", code: "kvm_storage_forecast", text: `Úložiště ${g.pools.join(", ")} se při současném růstu zaplní asi za ${Math.ceil(g.daysToFull)} dní` });
  }
  if (c.vcpuRatio !== null && c.vcpuRatio > t.vcpuRatioWarn) f.push({ level: "orange", code: "kvm_vcpu_ratio", text: `Běžící VM mají ${c.vcpusRunning} vCPU na ${c.cpus} CPU hostitele (poměr ${c.vcpuRatio}:1)` });
  const failed = c.vms.filter((v) => v.state === "crashed" || v.state === "paused" || v.state === "blocked");
  if (failed.length) f.push({ level: failed.some((v) => v.state === "crashed") ? "red" : "orange", code: "kvm_vm_failed", text: `VM v chybovém stavu: ${failed.map((v) => `${v.name} (${v.state})`).join(", ")}` });
  const noAuto = c.vms.filter((v) => v.state === "running" && !v.autostart);
  if (noAuto.length) f.push({ level: "orange", code: "kvm_vm_no_autostart", text: `Po restartu hostitele nenaběhne ${noAuto.length}× běžící VM bez autostartu: ${noAuto.map((v) => v.name).join(", ")}` });
  const exposed = c.vms.filter((v) => v.exposedConsole);
  if (exposed.length) f.push({ level: "orange", code: "kvm_console_exposed", text: `Konzole VNC/SPICE naslouchá na síti (ne jen na localhostu): ${exposed.map((v) => v.name).join(", ")}` });
  const biggest = c.vms.reduce((m, v) => Math.max(m, v.diskAllocationBytes ?? 0), 0);
  const free = c.storage.reduce((m, g) => Math.max(m, g.availableBytes), 0);
  if (c.storage.length && biggest > 0 && free < biggest) f.push({ level: "orange", code: "kvm_restore_space", text: `Na hostiteli není místo pro obnovu největšího VM ze zálohy (potřeba ${gibB(biggest)}, volno ${gibB(free)})` });
  return f;
}

/* ---------- DTO ---------- */

export interface VirtHostDto {
  agentId: string;
  assetId: string | null;
  assetName: string | null;
  hostname: string;
  companyId: string;
  lastSeenAt: string | null;
  capacity: VirtCapacity;
  findings: VirtFinding[];
  /** VM → aktivum podle MAC adresy (null = nespárováno). */
  vmAssets: Record<string, { id: string; name: string } | null>;
}

export interface VirtSeriesPoint {
  ts: string;
  memAvailablePct: number | null;
  memUsedKiB: number | null;
  swapUsedPct: number | null;
  load5: number | null;
  storageUsedPct: number | null;
}

/** Bod časové řady z jednoho vzorku. */
export function virtSeriesPoint(ts: string, smp: VirtSample): VirtSeriesPoint {
  const tot = num(smp.host.memTotalKiB);
  const av = num(smp.host.memAvailableKiB);
  const sw = num(smp.host.swapTotalKiB);
  const seen = new Set<string>();
  let cap = 0;
  let alloc = 0;
  for (const p of smp.pools) {
    const k = p.target || p.name;
    if (seen.has(k)) continue;
    seen.add(k);
    cap += num(p.capacityBytes);
    alloc += num(p.allocationBytes);
  }
  return { ts, memAvailablePct: pct(av, tot), memUsedKiB: tot ? tot - av : null, swapUsedPct: sw ? pct(sw - num(smp.host.swapFreeKiB), sw) : null, load5: num(smp.host.load5), storageUsedPct: pct(alloc, cap) };
}

/** Retence vzorků (dny). */
export const VIRT_RETENTION_DAYS = 30;
