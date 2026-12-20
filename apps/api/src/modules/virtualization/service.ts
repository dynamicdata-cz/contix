import {
  computeVirtCapacity,
  VIRT_RETENTION_DAYS,
  VirtSample,
  virtFindings,
  virtInventoryFromModule,
  virtSeriesPoint,
  versionLess,
  virtFailover,
  virtFleetSummary,
  virtPlacement,
  type VirtFleetDto,
  type VirtFleetHost,
  type VirtPlacementRequest,
  type VirtPlacementResult,
  type VirtFinding,
  type VirtHostDto,
  type VirtSeriesPoint,
} from "@contix/shared";
import { and, desc, eq, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import type { Db } from "../../db/client";
import { agents, assetDependencies, assets, hostInventories, virtSamples } from "../../db/schema";
import { getSettings } from "../../auth/service";

/* ============================================================
 * Virtualizace a kapacita (v1.210, ADR-286): vzorky z hello agenta, kapacita hostitele, nálezy do semaforu
 * aktiva hostitele a automatická vazba VM „běží na“ hostitel (podle MAC adres VM z libvirtu).
 * ============================================================ */

/** Poznámka automatické vazby – podle ní se vazba pozná a při přesunu VM na jiného hostitele přepíše. */
export const VIRT_DEP_NOTE = "KVM: automaticky z agenta CONTIX";

type AgentRow = typeof agents.$inferSelect;
type Smp = { ts: string; sample: VirtSample };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

async function moduleOn(db: Db) {
  return (await getSettings(db)).enabledModules.includes("virtualization");
}

async function assetOfInventory(db: Db, inventoryId: string | null): Promise<string | null> {
  if (!inventoryId) return null;
  const [r] = await db.select({ assetId: hostInventories.assetId }).from(hostInventories).where(eq(hostInventories.id, inventoryId));
  return r?.assetId ?? null;
}

/** Poslední vzorky agenta (nejnovější první). */
async function lastSamples(db: Db, agentId: string, limit = 2): Promise<Smp[]> {
  const rows = await db.select({ ts: virtSamples.ts, data: virtSamples.data }).from(virtSamples).where(eq(virtSamples.agentId, agentId)).orderBy(desc(virtSamples.ts)).limit(limit);
  return rows.map((r) => ({ ts: r.ts.toISOString(), sample: VirtSample.parse(r.data) }));
}

/** Hodinové vzorky za posledních `days` dní (nejstarší první) – trend úložiště a graf. */
async function hourlySamples(db: Db, agentId: string, days: number): Promise<Smp[]> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const rows = await db.execute<{ ts: Date | string; data: Record<string, unknown> }>(sql`
    select distinct on (date_trunc('hour', ${virtSamples.ts})) ${virtSamples.ts} as ts, ${virtSamples.data} as data
    from ${virtSamples}
    where ${virtSamples.agentId} = ${agentId} and ${virtSamples.ts} >= ${since}::timestamptz
    order by date_trunc('hour', ${virtSamples.ts}), ${virtSamples.ts} desc`);
  const list = (Array.isArray(rows) ? rows : ((rows as unknown as { rows: unknown[] }).rows ?? [])) as { ts: Date | string; data: Record<string, unknown> }[];
  return list.map((r) => ({ ts: new Date(r.ts).toISOString(), sample: VirtSample.parse(r.data) }));
}

/** Cíle vazby „zálohováno na“ (v1.213) pro VM podle klíče VM. */
async function backupTargets(db: Db, vmAssets: Record<string, { id: string; name: string } | null>): Promise<Record<string, string[]>> {
  const ids = [...new Set(Object.values(vmAssets).filter((x): x is { id: string; name: string } => !!x).map((x) => x.id))];
  if (!ids.length) return {};
  const rows = await db
    .select({ fromId: assetDependencies.fromId, name: assets.name })
    .from(assetDependencies)
    .innerJoin(assets, eq(assets.id, assetDependencies.toId))
    .where(and(inArray(assetDependencies.fromId, ids), eq(assetDependencies.kind, "backup")));
  const out: Record<string, string[]> = {};
  for (const [key, a] of Object.entries(vmAssets)) if (a) out[key] = rows.filter((r) => r.fromId === a.id).map((r) => r.name);
  return out;
}

/** Agent posílá checkpointy libvirtu (zálohy virtnbdbackup) od verze 0.9. */
const sendsCheckpoints = (version: string | null | undefined) => !!version && !versionLess(version, "0.9.0");

/** Kapacita a nálezy hostitele z aktuálního stavu agenta (i spárování VM s aktivy a jejich zálohy). */
export async function hostCapacity(db: Db, a: AgentRow) {
  const inv = virtInventoryFromModule(obj(obj(a.state).modules).kvm as Record<string, unknown> | undefined);
  const [last, prev] = await lastSamples(db, a.id, 2);
  const history = await hourlySamples(db, a.id, 14);
  const assetId = await assetOfInventory(db, a.inventoryId);
  const vmAssets = inv ? await vmAssetsByMac(db, a.companyId, assetId, inv.vms) : {};
  const known = sendsCheckpoints(a.version);
  const capacity = computeVirtCapacity(inv, last ?? null, prev ?? null, history, Date.now(), { known, targets: known ? await backupTargets(db, vmAssets) : {} });
  return { inv, capacity, findings: virtFindings(capacity), vmAssets, assetId };
}

/** VM → aktivum podle MAC (aktivum ve stejné společnosti, ne sám hostitel). */
async function vmAssetsByMac(db: Db, companyId: string, hostAssetId: string | null, vms: { key: string; macs: string[] }[]) {
  const macs = [...new Set(vms.flatMap((v) => v.macs))];
  const out: Record<string, { id: string; name: string } | null> = {};
  for (const v of vms) out[v.key] = null;
  if (!macs.length) return out;
  const rows = await db
    .select({ id: assets.id, name: assets.name, macs: assets.macAddresses })
    .from(assets)
    .where(and(eq(assets.companyId, companyId), sql`${assets.macAddresses} && ARRAY[${sql.join(
          macs.map((m) => sql`${m}`),
          sql`, `,
        )}]::text[]`, hostAssetId ? ne(assets.id, hostAssetId) : undefined));
  for (const v of vms) {
    const hits = rows.filter((r) => r.macs.some((m) => v.macs.includes(m.toLowerCase())));
    // dvě aktiva se stejnou MAC – nepárovat naslepo
    if (hits.length === 1) out[v.key] = { id: hits[0]!.id, name: hits[0]!.name };
  }
  return out;
}

/** Automatické vazby VM „běží na“ hostitel; vazby z jiného hostitele (přesun VM) se přepíšou. Ruční vazby se nemění. */
async function syncRunsOn(db: Db, hostAssetId: string, vmAssetIds: string[]) {
  if (!vmAssetIds.length) return;
  await db
    .delete(assetDependencies)
    .where(and(inArray(assetDependencies.fromId, vmAssetIds), eq(assetDependencies.kind, "runs_on"), eq(assetDependencies.note, VIRT_DEP_NOTE), ne(assetDependencies.toId, hostAssetId)));
  await db
    .insert(assetDependencies)
    .values(vmAssetIds.map((id) => ({ fromId: id, toId: hostAssetId, kind: "runs_on", note: VIRT_DEP_NOTE })))
    .onConflictDoNothing();
}

/**
 * Uloží kapacitní vzorky ze zpráv hello agenta a obnoví nálezy hostitele (atribut `virt` aktiva) a vazby VM.
 * Vrací true, když se změnily nálezy (volající pak přepočítá semafor).
 */
export async function storeVirtSamples(db: Db, a: AgentRow, events: { ts: string; payload: Record<string, unknown> }[]): Promise<boolean> {
  const withKvm = events.filter((e) => e.payload.kvm && typeof e.payload.kvm === "object");
  if (!withKvm.length || !(await moduleOn(db))) return false;
  const assetId = await assetOfInventory(db, a.inventoryId);
  const rows = withKvm
    .map((e) => ({ e, p: VirtSample.safeParse(e.payload.kvm) }))
    .filter((x) => x.p.success)
    .map((x) => ({ agentId: a.id, companyId: a.companyId, assetId, ts: new Date(x.e.ts), data: x.p.data as unknown as Record<string, unknown> }));
  // obrazy disků (agent 0.8, až 1000 položek) jen u nejnovějšího vzorku – historie je nepotřebuje
  rows.sort((x, y) => x.ts.getTime() - y.ts.getTime());
  rows.forEach((r, i) => {
    if (i < rows.length - 1 && "volumes" in r.data) {
      const { volumes: _v, ...rest } = r.data;
      r.data = rest;
    }
  });
  for (let i = 0; i < rows.length; i += 200) await db.insert(virtSamples).values(rows.slice(i, i + 200)).onConflictDoNothing();
  const newest = rows[rows.length - 1];
  if (newest && "volumes" in newest.data)
    await db.execute(sql`update ${virtSamples} set data = data - 'volumes' where ${virtSamples.agentId} = ${a.id} and ${virtSamples.ts} < ${newest.ts.toISOString()}::timestamptz and (data -> 'volumes') is not null`);
  if (!assetId) return false;
  const { inv, capacity, findings, vmAssets: map } = await hostCapacity(db, a);
  if (inv) await syncRunsOn(db, assetId, [...new Set(Object.values(map).filter((x): x is { id: string; name: string } => !!x).map((x) => x.id))]);
  const [asset] = await db.select({ attributes: assets.attributes }).from(assets).where(eq(assets.id, assetId));
  const attrs = (asset?.attributes ?? {}) as Record<string, unknown>;
  const prev = JSON.stringify(obj(attrs.virt).findings ?? []);
  const virt = { at: capacity.sampledAt, agentId: a.id, findings, vmCount: capacity.vmCount, vmRunning: capacity.vmRunning, memCommitPct: capacity.memCommitPct, memAvailablePct: capacity.memAvailablePct };
  await db.update(assets).set({ attributes: { ...attrs, virt } }).where(eq(assets.id, assetId));
  return prev !== JSON.stringify(findings);
}

/** KVM hostitelé (agenti s neprázdným modulem kvm) ve viditelných společnostech. */
export async function listVirtHosts(db: Db, companyIds: string[] | null): Promise<VirtHostDto[]> {
  const rows = await db
    .select()
    .from(agents)
    .where(and(isNull(agents.retiredAt), eq(agents.status, "approved"), sql`coalesce(jsonb_typeof(${agents.state}->'modules'->'kvm'), '') = 'object'`, sql`${agents.state}->'modules'->'kvm' <> '{}'::jsonb`, companyIds ? inArray(agents.companyId, companyIds) : undefined));
  const out: VirtHostDto[] = [];
  for (const a of rows) out.push(await virtHostDto(db, a));
  return out.sort((x, y) => (x.assetName ?? x.hostname).localeCompare(y.assetName ?? y.hostname));
}

export async function virtHostDto(db: Db, a: AgentRow): Promise<VirtHostDto> {
  const { capacity, findings, vmAssets, assetId } = await hostCapacity(db, a);
  const [asset] = assetId ? await db.select({ name: assets.name }).from(assets).where(eq(assets.id, assetId)) : [];
  return {
    agentId: a.id,
    assetId,
    assetName: asset?.name ?? null,
    hostname: String(obj(obj(a.state).host).hostname ?? a.hostname ?? "").slice(0, 255),
    companyId: a.companyId,
    lastSeenAt: a.lastSeenAt?.toISOString() ?? null,
    capacity,
    findings,
    vmAssets,
  };
}

const fleetHost = (h: VirtHostDto): VirtFleetHost => ({ agentId: h.agentId, name: h.assetName ?? h.hostname, lastSeenAt: h.lastSeenAt, capacity: h.capacity });

/** Přehled všech KVM hostitelů společnosti a test výpadku N+1 (v1.211). */
export async function virtFleet(db: Db, companyId: string): Promise<VirtFleetDto> {
  const hosts = (await listVirtHosts(db, [companyId])).map(fleetHost);
  return { summary: virtFleetSummary(hosts), failover: virtFailover(hosts) };
}

/** Pořadí hostitelů pro nový VM (v1.211). */
export async function virtPlace(db: Db, companyId: string, req: VirtPlacementRequest): Promise<VirtPlacementResult[]> {
  return virtPlacement((await listVirtHosts(db, [companyId])).map(fleetHost), req);
}

/** Časová řada hostitele (hodinové body). */
export async function virtSeries(db: Db, agentId: string, days: number): Promise<VirtSeriesPoint[]> {
  return (await hourlySamples(db, agentId, Math.min(Math.max(days, 1), VIRT_RETENTION_DAYS))).map((s) => virtSeriesPoint(s.ts, s.sample));
}

/** Smaže vzorky starší než retence. */
export async function pruneVirtSamples(db: Db, now = new Date()): Promise<number> {
  const r = await db.delete(virtSamples).where(lt(virtSamples.ts, new Date(now.getTime() - VIRT_RETENTION_DAYS * 86_400_000))).returning({ id: virtSamples.id });
  return r.length;
}

