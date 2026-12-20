import { z } from "zod";

/* ============================================================
 * Virtualizace a kapacita (v1.210, ADR-286): KVM/libvirt hostitelé z agenta CONTIX 0.7.
 * Agent posílá konfiguraci (modul `kvm` stavu agenta – hostitel, VM, pooly) a každých 5 minut kapacitní vzorek
 * ve zprávě hello. Zde je výpočet kapacity, trendu a nálezů – čisté funkce, stejné v API, webu i testech.
 * Datový model je nezávislý na libvirtu (později Proxmox přes API).
 * v1.211 (ADR-288, agent 0.8): snapshoty VM, obrazy disků v poolech (plýtvání místem, tenké disky), přehled
 * všech hostitelů, umístění nového VM a test výpadku hostitele (N+1).
 * v1.213 (ADR-289, agent 0.9): pokrytí VM zálohami (checkpointy virtnbdbackup nebo vazba „zálohováno na“), práva
 * obrazů disků a VM bez izolace sVirt; nastavení libvirtu hodnotí katalog hardeningu (kategorie virtualization).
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
  /** Obrazy disků v adresářích poolů (agent 0.8) – ukládají se jen u nejnovějšího vzorku. */
  volumes: z
    .array(z.object({ pool: str(200), path: str(500), format: str(20), virtualBytes: n, allocatedBytes: n, backing: str(500), modifiedAt: str(40), mode: str(8) }).partial().extend({ path: str(500) }))
    .max(1000)
    .optional()
    .catch(undefined),
});
export type VirtSample = z.infer<typeof VirtSample>;

/** Konfigurace z modulu `kvm` stavu agenta. */
export interface VirtInventory {
  host: { cpus: number; sockets: number; coresPerSocket: number; threadsPerCore: number; memoryKiB: number; model: string } | null;
  vms: { key: string; name: string; uuid: string; state: string; autostart: boolean; persistent: boolean; vcpus: number; maxMemoryKiB: number; macs: string[]; disks: { target: string; device: string; source: string }[]; graphics: { type: string; listen: string }[]; guestAgent: boolean; security: string; snapshots: { name: string; createdAt: string; state: string }[]; checkpoints: { name: string; createdAt: string }[] }[];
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
        snapshots: arr(v.snapshots).slice(0, 100).map((x) => ({ name: s(o(x).name, 200), createdAt: s(o(x).createdAt, 40), state: s(o(x).state, 20) })),
        checkpoints: arr(v.checkpoints).slice(-30).map((x) => ({ name: s(o(x).name, 200), createdAt: s(o(x).createdAt, 40) })),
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
  /** Stáří snapshotu (dny) a počet snapshotů jednoho VM. */
  snapshotAgeWarn: 7,
  snapshotCountWarn: 3,
  /** Nepřipojené obrazy disků – nález od této velikosti (B). */
  orphanMinBytes: 1073741824,
  /** Poslední záloha VM (checkpoint) starší než toto (dny) = zastaralá. */
  backupMaxAgeDays: 2,
} as const;

/**
 * Pravidla umístění VM (v1.211). Běžné umístění nechává rezervu; při výpadku hostitele (N+1) se VM rozmisťují
 * nouzově – paměť do 100 % RAM, vCPU do 6 : 1, úložiště do 95 %.
 */
export const VIRT_PLACEMENT = {
  normal: { memCommitMax: 90, memAvailMinPct: 10, vcpuRatioMax: 4, storageMaxPct: 80 },
  failover: { memCommitMax: 100, memAvailMinPct: 5, vcpuRatioMax: 6, storageMaxPct: 95 },
  /** Data hostitele starší než toto (h) se do výpočtu nepoužijí. */
  staleHours: 2,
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
  /** Součet virtuálních velikostí obrazů disků v úložišti (tenké disky mohou narůst až sem; null = agent < 0.8). */
  provisionedBytes: number | null;
}

/** Obraz disku v poolu (agent 0.8). */
export interface VirtVolume {
  pool: string;
  path: string;
  format: string;
  virtualBytes: number;
  allocatedBytes: number;
  backing: string;
  modifiedAt: string;
  /** VM, které obraz používají (disk nebo základní obraz jejich disku). */
  usedBy: string[];
  /** Práva souboru (agent 0.9), např. 0600. */
  mode: string;
}

export interface VirtSnapshot {
  vm: string;
  name: string;
  createdAt: string;
  state: string;
  ageDays: number | null;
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
  /** Izolace sVirt (apparmor, selinux; none = bez izolace; prázdné = neznámo). */
  security: string;
  /**
   * Pokrytí zálohami (v1.213; null = agent < 0.9 checkpointy neposílá): poslední checkpoint libvirtu (virtnbdbackup),
   * počet checkpointů a cíle vazby „zálohováno na“ spárovaného aktiva.
   */
  backup: { lastAt: string | null; checkpoints: number; targets: string[]; state: "ok" | "stale" | "missing" } | null;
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
  /** Obrazy disků (null = agent bez seznamu obrazů, < 0.8). */
  volumes: VirtVolume[] | null;
  /** Obrazy nepřipojené k žádnému VM (bez ISO) a jejich obsazené místo. */
  orphanBytes: number;
  snapshots: VirtSnapshot[];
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
export function computeVirtCapacity(
  inv: VirtInventory | null,
  last: { ts: string; sample: VirtSample } | null,
  prev: { ts: string; sample: VirtSample } | null = null,
  history: { ts: string; sample: VirtSample }[] = [],
  now: number = Date.now(),
  /** v1.213: agent posílá checkpointy (≥ 0.9) a cíle vazby „zálohováno na“ podle klíče VM. */
  backup: { known: boolean; targets?: Record<string, string[]> } = { known: false },
  t: { backupMaxAgeDays: number } = VIRT_THRESHOLDS,
): VirtCapacity {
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
    let bk: VirtVm["backup"] = null;
    if (backup.known) {
      const targets = backup.targets?.[v.key] ?? [];
      const lastAt = v.checkpoints.reduce<string | null>((a, x) => (x.createdAt && (!a || x.createdAt > a) ? x.createdAt : a), null);
      const fresh = lastAt !== null && now - Date.parse(lastAt) <= t.backupMaxAgeDays * 86_400_000;
      bk = { lastAt, checkpoints: v.checkpoints.length, targets, state: fresh || targets.length ? "ok" : lastAt ? "stale" : "missing" };
    }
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
      security: v.security,
      backup: bk,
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
    groups.set(key, { key, pools: [p.name], target: p.target, capacityBytes: num(m.capacityBytes), allocationBytes: num(m.allocationBytes), availableBytes: num(m.availableBytes), usedPct: pct(num(m.allocationBytes), num(m.capacityBytes)) ?? 0, daysToFull: null, growthPerDay: null, provisionedBytes: null });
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

  // obrazy disků: kdo je používá (disk VM i základní obraz jeho řetězu), tenké disky po úložištích
  let volumes: VirtVolume[] | null = null;
  let orphanBytes = 0;
  if (smp?.volumes) {
    const byPath = new Map<string, VirtVolume>();
    for (const v of smp.volumes)
      if (v.path)
        byPath.set(v.path, { pool: v.pool ?? "", path: v.path, format: v.format || "raw", virtualBytes: num(v.virtualBytes), allocatedBytes: num(v.allocatedBytes), backing: v.backing ?? "", modifiedAt: v.modifiedAt ?? "", usedBy: [], mode: v.mode ?? "" });
    for (const vm of inv?.vms ?? [])
      for (const d of vm.disks) {
        let cur = byPath.get(d.source);
        for (let depth = 0; cur && depth < 16; depth++) {
          if (!cur.usedBy.includes(vm.name)) cur.usedBy.push(vm.name);
          cur = cur.backing ? byPath.get(cur.backing) : undefined;
        }
      }
    volumes = [...byPath.values()].sort((a, b) => b.allocatedBytes - a.allocatedBytes);
    orphanBytes = volumes.filter((v) => !v.usedBy.length && v.format !== "iso").reduce((a, v) => a + v.allocatedBytes, 0);
    for (const g of groups.values()) {
      if (!g.target) continue;
      const dir = g.target.endsWith("/") ? g.target : `${g.target}/`;
      g.provisionedBytes = volumes.filter((v) => v.format !== "iso" && v.path.startsWith(dir) && !v.path.slice(dir.length).includes("/")).reduce((a, v) => a + Math.max(v.virtualBytes, v.allocatedBytes), 0);
    }
  }
  const snapshots: VirtSnapshot[] = (inv?.vms ?? []).flatMap((vm) =>
    vm.snapshots.map((x) => {
      const t = Date.parse(x.createdAt);
      return { vm: vm.name, name: x.name, createdAt: x.createdAt, state: x.state, ageDays: Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / 86_400_000)) : null };
    }),
  );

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
    volumes,
    orphanBytes,
    snapshots,
  };
}

export interface VirtFinding {
  code:
    | "kvm_mem_commit"
    | "kvm_mem_low"
    | "kvm_swap"
    | "kvm_storage"
    | "kvm_storage_forecast"
    | "kvm_vcpu_ratio"
    | "kvm_vm_failed"
    | "kvm_vm_no_autostart"
    | "kvm_console_exposed"
    | "kvm_restore_space"
    | "kvm_orphan_disks"
    | "kvm_storage_overprovision"
    | "kvm_snapshot_old"
    | "kvm_snapshot_many"
    | "kvm_backup_missing"
    | "kvm_backup_stale"
    | "kvm_image_readable"
    | "kvm_vm_no_seclabel";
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
  // v1.211: plýtvání místem a snapshoty
  if (c.volumes && c.orphanBytes >= t.orphanMinBytes) {
    const orphans = c.volumes.filter((v) => !v.usedBy.length && v.format !== "iso");
    f.push({ level: "orange", code: "kvm_orphan_disks", text: `${orphans.length}× obraz disku nepřipojený k žádnému VM zabírá ${gibB(c.orphanBytes)}: ${orphans.slice(0, 5).map((v) => v.path.split("/").pop()).join(", ")}${orphans.length > 5 ? "…" : ""}` });
  }
  for (const g of c.storage)
    if (g.provisionedBytes !== null && g.capacityBytes > 0 && g.provisionedBytes > g.capacityBytes)
      f.push({ level: "orange", code: "kvm_storage_overprovision", text: `Disky VM v úložišti ${g.pools.join(", ")} mohou narůst na ${gibB(g.provisionedBytes)}, úložiště má ${gibB(g.capacityBytes)}` });
  const old = c.snapshots.filter((x) => x.ageDays !== null && x.ageDays > t.snapshotAgeWarn);
  if (old.length)
    f.push({ level: "orange", code: "kvm_snapshot_old", text: `Snapshoty starší než ${t.snapshotAgeWarn} dní (zpomalují disk, zabírají místo a nejsou zálohou): ${old.slice(0, 5).map((x) => `${x.vm} „${x.name}“ (${x.ageDays} d)`).join(", ")}${old.length > 5 ? "…" : ""}` });
  const counts = new Map<string, number>();
  for (const x of c.snapshots) counts.set(x.vm, (counts.get(x.vm) ?? 0) + 1);
  const many = [...counts].filter(([, k]) => k > t.snapshotCountWarn);
  if (many.length) f.push({ level: "orange", code: "kvm_snapshot_many", text: `Víc než ${t.snapshotCountWarn} snapshoty u VM: ${many.map(([vm, k]) => `${vm} (${k})`).join(", ")}` });
  // v1.213: zálohy, práva obrazů, izolace sVirt
  const persistentVms = c.vms.filter((v) => v.backup);
  const missing = persistentVms.filter((v) => v.backup!.state === "missing" && v.state === "running");
  if (missing.length) f.push({ level: "orange", code: "kvm_backup_missing", text: `Běžící VM bez zálohy (žádný checkpoint virtnbdbackup ani vazba „zálohováno na“): ${missing.map((v) => v.name).join(", ")}` });
  const stale = persistentVms.filter((v) => v.backup!.state === "stale" && v.state === "running");
  if (stale.length)
    f.push({ level: "orange", code: "kvm_backup_stale", text: `Poslední záloha VM starší než ${t.backupMaxAgeDays} dny: ${stale.map((v) => `${v.name} (${v.backup!.lastAt!.slice(0, 10)})`).join(", ")}` });
  const readable = (c.volumes ?? []).filter((v) => v.format !== "iso" && /^0?[0-7]{3,4}$/.test(v.mode) && (parseInt(v.mode, 8) & 0o004) !== 0);
  if (readable.length) f.push({ level: "orange", code: "kvm_image_readable", text: `Obrazy disků čitelné pro všechny uživatele hostitele: ${readable.slice(0, 5).map((v) => `${v.path.split("/").pop()} (${v.mode})`).join(", ")}${readable.length > 5 ? "…" : ""}` });
  const noSec = c.vms.filter((v) => v.security === "none");
  if (noSec.length) f.push({ level: "orange", code: "kvm_vm_no_seclabel", text: `VM bez izolace AppArmor/SELinux (sVirt): ${noSec.map((v) => v.name).join(", ")}` });
  return f;
}

/* ---------- přehled hostitelů, umístění VM, test výpadku (v1.211) ---------- */

export interface VirtFleetHost {
  agentId: string;
  name: string;
  lastSeenAt: string | null;
  capacity: VirtCapacity;
}

export interface VirtFleetSummary {
  hosts: number;
  hostsStale: number;
  vmCount: number;
  vmRunning: number;
  cpus: number;
  vcpusRunning: number;
  vcpuRatio: number | null;
  memTotalKiB: number;
  memAssignedKiB: number;
  memCommitPct: number | null;
  memAvailableKiB: number;
  storageCapacityBytes: number;
  storageFreeBytes: number;
  storageUsedPct: number | null;
  orphanBytes: number;
  snapshots: number;
  /** Pokrytí zálohami (v1.213): VM s údaji o zálohách, z nich zálohované (ok) – null = žádný hostitel s agentem 0.9. */
  backup: { known: number; ok: number } | null;
}

/** Hostitel bez dat za posledních `staleHours` hodin. */
export function virtHostStale(h: VirtFleetHost, now = Date.now()): boolean {
  const t = Date.parse(h.capacity.sampledAt ?? "");
  return !Number.isFinite(t) || now - t > VIRT_PLACEMENT.staleHours * 3600_000;
}

/** Součty přes všechny hostitele (úložiště každého hostitele po skupinách stejného cíle). */
export function virtFleetSummary(hosts: VirtFleetHost[], now = Date.now()): VirtFleetSummary {
  const sum = (f: (c: VirtCapacity) => number) => hosts.reduce((a, h) => a + f(h.capacity), 0);
  const cpus = sum((c) => c.cpus);
  const vcpus = sum((c) => c.vcpusRunning);
  const memTotal = sum((c) => c.memTotalKiB);
  const memAssigned = sum((c) => c.memAssignedKiB);
  const cap = sum((c) => c.storage.reduce((a, g) => a + g.capacityBytes, 0));
  const used = sum((c) => c.storage.reduce((a, g) => a + g.allocationBytes, 0));
  return {
    hosts: hosts.length,
    hostsStale: hosts.filter((h) => virtHostStale(h, now)).length,
    vmCount: sum((c) => c.vmCount),
    vmRunning: sum((c) => c.vmRunning),
    cpus,
    vcpusRunning: vcpus,
    vcpuRatio: cpus ? Math.round((vcpus / cpus) * 10) / 10 : null,
    memTotalKiB: memTotal,
    memAssignedKiB: memAssigned,
    memCommitPct: pct(memAssigned, memTotal),
    memAvailableKiB: sum((c) => c.memAvailableKiB ?? 0),
    storageCapacityBytes: cap,
    storageFreeBytes: sum((c) => c.storage.reduce((a, g) => a + g.availableBytes, 0)),
    storageUsedPct: pct(used, cap),
    orphanBytes: sum((c) => c.orphanBytes),
    snapshots: sum((c) => c.snapshots.length),
    backup: (() => {
      const vms = hosts.flatMap((h) => h.capacity.vms.filter((v) => v.backup));
      return vms.length ? { known: vms.length, ok: vms.filter((v) => v.backup!.state === "ok").length } : null;
    })(),
  };
}

export interface VirtPlacementRequest {
  vcpus: number;
  memoryKiB: number;
  diskBytes: number;
}

export interface VirtPlacementResult {
  agentId: string;
  name: string;
  fits: boolean;
  /** Nejmenší zbývající rezerva po umístění (0–1) přes paměť, vCPU a úložiště – vyšší je lepší. */
  score: number;
  /** Proč se nevejde (prázdné = vejde se). */
  reasons: string[];
  /** Úložiště, kam by šel disk. */
  storage: string | null;
  after: { memCommitPct: number | null; vcpuRatio: number | null; storageUsedPct: number | null };
}

type Limits = { memCommitMax: number; memAvailMinPct: number; vcpuRatioMax: number; storageMaxPct: number };
type HostState = { memTotal: number; memAssigned: number; memAvail: number | null; cpus: number; vcpus: number; storage: { key: string; label: string; cap: number; used: number }[] };

const hostState = (c: VirtCapacity): HostState => ({
  memTotal: c.memTotalKiB,
  memAssigned: c.memAssignedKiB,
  memAvail: c.memAvailableKiB,
  cpus: c.cpus,
  vcpus: c.vcpusRunning,
  storage: c.storage.map((g) => ({ key: g.key, label: g.pools.join(", "), cap: g.capacityBytes, used: g.allocationBytes })),
});

/** Vejde se VM na hostitele v daném stavu? Vrací důvody nevhodnosti, rezervu a zvolené úložiště. */
function tryPlace(h: HostState, r: VirtPlacementRequest, l: Limits) {
  const reasons: string[] = [];
  const memAfter = h.memAssigned + r.memoryKiB;
  const commitAfter = h.memTotal ? (memAfter / h.memTotal) * 100 : Infinity;
  if (!h.memTotal) reasons.push("chybí údaje o paměti hostitele");
  else if (commitAfter > l.memCommitMax) reasons.push(`paměť: přiděleno by bylo ${Math.round(commitAfter)} % RAM (limit ${l.memCommitMax} %)`);
  if (h.memAvail !== null && h.memTotal && ((h.memAvail - r.memoryKiB) / h.memTotal) * 100 < l.memAvailMinPct)
    reasons.push(`paměť: hostiteli by zbylo ${gib(Math.max(0, h.memAvail - r.memoryKiB))} dostupné paměti (minimum ${l.memAvailMinPct} %)`);
  const ratioAfter = h.cpus ? (h.vcpus + r.vcpus) / h.cpus : Infinity;
  if (!h.cpus) reasons.push("chybí údaje o CPU hostitele");
  else if (r.vcpus > h.cpus) reasons.push(`CPU: VM má víc vCPU (${r.vcpus}) než hostitel logických CPU (${h.cpus})`);
  else if (ratioAfter > l.vcpuRatioMax) reasons.push(`CPU: poměr vCPU by byl ${Math.round(ratioAfter * 10) / 10} : 1 (limit ${l.vcpuRatioMax} : 1)`);
  let best: { key: string; label: string; pctAfter: number } | null = null;
  if (r.diskBytes > 0) {
    for (const g of h.storage) {
      if (!g.cap) continue;
      const pctAfter = ((g.used + r.diskBytes) / g.cap) * 100;
      if (pctAfter <= l.storageMaxPct && (!best || pctAfter < best.pctAfter)) best = { key: g.key, label: g.label, pctAfter };
    }
    if (!best) {
      const free = h.storage.reduce((m, g) => Math.max(m, g.cap * (l.storageMaxPct / 100) - g.used), 0);
      reasons.push(`úložiště: disk ${gibB(r.diskBytes)} se nevejde (do ${l.storageMaxPct} % zbývá nejvýš ${gibB(Math.max(0, free))})`);
    }
  }
  const headroom = Math.min(
    h.memTotal ? 1 - commitAfter / l.memCommitMax : 0,
    h.cpus ? 1 - ratioAfter / l.vcpuRatioMax : 0,
    r.diskBytes > 0 ? (best ? 1 - best.pctAfter / l.storageMaxPct : 0) : 1,
  );
  return { reasons, score: Math.max(0, Math.round(headroom * 1000) / 1000), storage: best, commitAfter, ratioAfter };
}

/** Pořadí hostitelů pro nový VM (vhodní první, podle největší zbývající rezervy). */
export function virtPlacement(hosts: VirtFleetHost[], r: VirtPlacementRequest, now = Date.now()): VirtPlacementResult[] {
  return hosts
    .map((h) => {
      if (virtHostStale(h, now))
        return { agentId: h.agentId, name: h.name, fits: false, score: 0, reasons: ["bez aktuálních dat z agenta"], storage: null, after: { memCommitPct: null, vcpuRatio: null, storageUsedPct: null } };
      const p = tryPlace(hostState(h.capacity), r, VIRT_PLACEMENT.normal);
      return {
        agentId: h.agentId,
        name: h.name,
        fits: !p.reasons.length,
        score: p.reasons.length ? 0 : p.score,
        reasons: p.reasons,
        storage: p.storage?.label ?? null,
        after: { memCommitPct: Number.isFinite(p.commitAfter) ? Math.round(p.commitAfter * 10) / 10 : null, vcpuRatio: Number.isFinite(p.ratioAfter) ? Math.round(p.ratioAfter * 10) / 10 : null, storageUsedPct: p.storage ? Math.round(p.storage.pctAfter * 10) / 10 : null },
      };
    })
    .sort((a, b) => Number(b.fits) - Number(a.fits) || b.score - a.score || a.name.localeCompare(b.name));
}

export interface VirtFailoverResult {
  agentId: string;
  name: string;
  vmRunning: number;
  memRunningKiB: number;
  ok: boolean;
  placed: { vm: string; to: string }[];
  unplaced: { vm: string; reason: string }[];
}

export interface VirtFailover {
  /** Jen jeden použitelný hostitel – výpadek znamená výpadek všech jeho VM. */
  singleHost: boolean;
  ok: boolean;
  results: VirtFailoverResult[];
}

/**
 * Test výpadku (N+1): pro každého hostitele se jeho běžící VM (od největší paměti) rozmístí na ostatní hostitele
 * s nouzovými limity. Disk se počítá celou obsazenou velikostí – u lokálních úložišť jde o obnovu ze zálohy
 * na jiném hostiteli, ne o živou migraci.
 */
export function virtFailover(hosts: VirtFleetHost[], now = Date.now()): VirtFailover {
  const usable = hosts.filter((h) => !virtHostStale(h, now));
  const results: VirtFailoverResult[] = usable.map((down) => {
    const others = usable.filter((h) => h.agentId !== down.agentId).map((h) => ({ h, st: hostState(h.capacity) }));
    const vms = down.capacity.vms.filter((v) => v.state === "running").sort((a, b) => b.maxMemoryKiB - a.maxMemoryKiB);
    const placed: { vm: string; to: string }[] = [];
    const unplaced: { vm: string; reason: string }[] = [];
    for (const vm of vms) {
      const req = { vcpus: vm.vcpus, memoryKiB: vm.maxMemoryKiB, diskBytes: vm.diskAllocationBytes ?? 0 };
      let best: { o: (typeof others)[number]; score: number; storage: string | null } | null = null;
      let firstReason = "";
      for (const o of others) {
        const p = tryPlace(o.st, req, VIRT_PLACEMENT.failover);
        if (p.reasons.length) {
          if (!firstReason) firstReason = `${o.h.name}: ${p.reasons[0]}`;
          continue;
        }
        if (!best || p.score > best.score) best = { o, score: p.score, storage: p.storage?.key ?? null };
      }
      if (!best) {
        unplaced.push({ vm: vm.name, reason: others.length ? firstReason : "žádný jiný hostitel" });
        continue;
      }
      best.o.st.memAssigned += req.memoryKiB;
      if (best.o.st.memAvail !== null) best.o.st.memAvail -= req.memoryKiB;
      best.o.st.vcpus += req.vcpus;
      const g = best.o.st.storage.find((x) => x.key === best!.storage);
      if (g) g.used += req.diskBytes;
      placed.push({ vm: vm.name, to: best.o.h.name });
    }
    return { agentId: down.agentId, name: down.name, vmRunning: vms.length, memRunningKiB: vms.reduce((a, v) => a + v.maxMemoryKiB, 0), ok: !unplaced.length, placed, unplaced };
  });
  return { singleHost: usable.length < 2, ok: usable.length >= 2 && results.every((r) => r.ok), results };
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

/** Přehled všech KVM hostitelů aktivní společnosti (v1.211). */
export interface VirtFleetDto {
  summary: VirtFleetSummary;
  failover: VirtFailover;
}
