import { hostServiceRoles, type HostInventory, type ZoneRoleSuggestionDto, zoneCrossing, MONITORING_INFO, DEFAULT_ZONES, cidrCovered, cidrRangeAny, matchZone, parseIp, subnetOf, suggestZoneKind, zoneFlowLevel, type SecurityZoneDto, type ZoneKind, type ZoneMapDto, type ZoneSuggestionDto } from "@contix/shared";
import { and, asc, eq, inArray, ne, notInArray, sql } from "drizzle-orm";
import type { Db } from "../../db/client";
import { assetDependencies, assets, hostInventories, monitoringFindings, netSegments, securityZones, zoneFlowControls } from "../../db/schema";
import { monitoringOf } from "../identity/computers";
import { locationsOf, subtreeOf } from "../premises/service";
import { applyMonitoringFindings, type MonitoringDesired } from "../integrations/monitoringFindings";
import { agentDtos, concentratorDtos } from "../agents/service";

/* ============================================================
 * Bezpečnostní zóny (v1.97, ADR-191): katalog zón společnosti, zařazení aktiv podle IP, vrstvená mapa s vazbami
 * přes hranice zón a kontroly zón jako nálezy monitoringu (zdroj „Monitoring a zóny“).
 * ============================================================ */

const ACTIVE = ["planned", "active", "maintenance"] as const;
type ZoneRow = typeof securityZones.$inferSelect;

export async function zonesOf(db: Db, companyId: string) {
  return db.select().from(securityZones).where(eq(securityZones.companyId, companyId)).orderBy(asc(securityZones.trust), asc(securityZones.sortOrder), asc(securityZones.name));
}

/** Výchozí katalog – jen zóny, jejichž druh ve společnosti ještě není. */
export async function seedDefaultZones(db: Db, companyId: string) {
  const have = new Set((await zonesOf(db, companyId)).map((z) => z.kind));
  const add = DEFAULT_ZONES.filter((z) => !have.has(z.kind)).map((z, i) => ({ ...z, companyId, sortOrder: (i + 1) * 10 }));
  if (add.length) await db.insert(securityZones).values(add);
  return add.length;
}

/** Zařazení aktiv podle IP (jen aktiva bez ručně zvolené zóny). Vrací počet změněných. */
export async function assignZones(db: Db, companyId: string) {
  const zones = await zonesOf(db, companyId);
  const rows = await db
    .select({ id: assets.id, ips: assets.ipAddresses, zoneId: assets.zoneId })
    .from(assets)
    .where(and(eq(assets.companyId, companyId), eq(assets.zoneManual, false)));
  let changed = 0;
  for (const r of rows) {
    const z = matchZone(r.ips ?? [], zones);
    const next = z?.id ?? null;
    if (next !== r.zoneId) {
      await db.update(assets).set({ zoneId: next }).where(eq(assets.id, r.id));
      changed++;
    }
  }
  return changed;
}

async function zoneAssets(db: Db, companyId: string) {
  const rows = await db
    .select({ id: assets.id, name: assets.name, assetType: assets.assetType, zoneId: assets.zoneId, manual: assets.zoneManual, health: assets.healthStatus, internetFacing: assets.internetFacing, criticality: assets.criticality, ips: assets.ipAddresses })
    .from(assets)
    .where(and(eq(assets.companyId, companyId), inArray(assets.lifecycleStatus, [...ACTIVE])))
    .orderBy(asc(assets.name));
  const mon = await monitoringOf(db, rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, monitored: !!mon.get(r.id)?.size }));
}

export async function zoneDtos(db: Db, companyId: string): Promise<SecurityZoneDto[]> {
  const [zones, list, open, locs] = await Promise.all([
    zonesOf(db, companyId),
    zoneAssets(db, companyId),
    db
      .select({ key: monitoringFindings.key, assetId: monitoringFindings.assetId })
      .from(monitoringFindings)
      .where(and(eq(monitoringFindings.companyId, companyId), eq(monitoringFindings.status, "open"), sql`${monitoringFindings.code} like 'zone\\_%'`)),
    locationsOf(db, companyId),
  ]);
  const locPath = new Map(locs.nodes.map((n) => [n.id, [...n.path.map((p) => p.name), n.name].join(" › ")]));
  return zones.map((z) => {
    const mine = list.filter((a) => a.zoneId === z.id);
    const ids = new Set(mine.map((a) => a.id));
    return {
      id: z.id,
      companyId: z.companyId,
      name: z.name,
      kind: z.kind as ZoneKind,
      trust: z.trust,
      color: z.color,
      description: z.description,
      cidrs: z.cidrs ?? [],
      sortOrder: z.sortOrder,
      locationId: z.locationId ?? null,
      locationPath: z.locationId ? (locPath.get(z.locationId) ?? null) : null,
      assets: mine.length,
      monitored: mine.filter((a) => a.monitored).length,
      servers: mine.filter((a) => a.assetType === "server").length,
      workstations: mine.filter((a) => a.assetType === "workstation" || a.assetType === "laptop").length,
      internetFacing: mine.filter((a) => a.internetFacing).length,
      openFindings: open.filter((f) => (f.assetId && ids.has(f.assetId)) || f.key === `zonez:${z.id}`).length,
    };
  });
}

export async function zoneMap(db: Db, companyId: string, locationId?: string | null): Promise<ZoneMapDto> {
  const [allZones, allAssets] = await Promise.all([zoneDtos(db, companyId), zoneAssets(db, companyId)]);
  // filtr podle lokality (budovy): zóny v jejím podstromu a jejich aktiva (v1.104)
  const within = locationId ? await subtreeOf(db, companyId, locationId) : null;
  const zones = within ? allZones.filter((z) => z.locationId && within.has(z.locationId)) : allZones;
  const zoneIds = new Set(zones.map((z) => z.id));
  const list = within ? allAssets.filter((a) => a.zoneId && zoneIds.has(a.zoneId)) : allAssets;
  const zm = new Map(zones.map((z) => [z.id, z]));
  const am = new Map(list.map((a) => [a.id, a]));
  const ids = list.map((a) => a.id);
  const [deps, ctrls] = ids.length
    ? await Promise.all([
        // „umístěno v“ není síťový tok – fyzické umístění nepřekračuje hranici zón (v1.104)
        db
          .select({ fromId: assetDependencies.fromId, toId: assetDependencies.toId })
          .from(assetDependencies)
          .where(and(inArray(assetDependencies.fromId, ids), ne(assetDependencies.kind, "located_in"))),
        db.select().from(zoneFlowControls).where(inArray(zoneFlowControls.fromId, ids)),
      ])
    : [[], []];
  const viaIds = [...new Set(ctrls.map((x) => x.viaAssetId).filter((x): x is string => !!x))];
  const viaNames = new Map(viaIds.length ? (await db.select({ id: assets.id, name: assets.name }).from(assets).where(inArray(assets.id, viaIds))).map((x) => [x.id, x.name]) : []);
  const ctrlOf = new Map(ctrls.map((x) => [`${x.fromId}:${x.toId}`, { viaAssetId: x.viaAssetId, viaName: x.viaAssetId ? (viaNames.get(x.viaAssetId) ?? null) : null, note: x.note }]));
  const flows: ZoneMapDto["flows"] = [];
  for (const d of deps) {
    const a = am.get(d.fromId);
    const b = am.get(d.toId);
    if (!a?.zoneId || !b?.zoneId || a.zoneId === b.zoneId) continue;
    const za = zm.get(a.zoneId);
    const zb = zm.get(b.zoneId);
    if (!za || !zb) continue;
    flows.push({ fromId: a.id, toId: b.id, fromZone: za.id, toZone: zb.id, level: zoneFlowLevel(za, zb), control: ctrlOf.get(`${a.id}:${b.id}`) ?? null });
  }
  // koncentrátory v zónách společnosti a přes který koncentrátor hlásí servery s agentem (v1.204, ADR-284)
  const [konc, ags] = await Promise.all([concentratorDtos(db), agentDtos(db)]);
  const kById = new Map(konc.map((k) => [k.id, k]));
  const agentOf: NonNullable<ZoneMapDto["collection"]>["agentOf"] = {};
  for (const a of ags) {
    if (a.status !== "approved" || !a.assetId || !am.has(a.assetId)) continue;
    const k = kById.get(a.concentratorId);
    if (k) agentOf[a.assetId] = { concentratorId: k.id, concentratorName: k.name, cross: zoneCrossing(a.securityZone, k.securityZone) };
  }
  const concentrators = konc
    .filter((k) => k.securityZone && zoneIds.has(k.securityZone.id))
    .map((k) => {
      const mine = ags.filter((a) => a.concentratorId === k.id && a.status === "approved");
      return { id: k.id, name: k.name, zoneId: k.securityZone!.id, agents: mine.length, crossing: mine.filter((a) => zoneCrossing(a.securityZone, k.securityZone)).length };
    });
  return {
    zones,
    assets: list.map((a) => ({ id: a.id, name: a.name, assetType: a.assetType, zoneId: a.zoneId, manual: a.manual, health: a.health, monitored: a.monitored, internetFacing: a.internetFacing, criticality: a.criticality })),
    flows,
    unassigned: within ? 0 : list.filter((a) => !a.zoneId && (a.ips ?? []).length > 0).length,
    locationId: locationId ?? null,
    collection: { concentrators, agentOf },
  };
}

/** Kontroly zón → nálezy monitoringu (kódy zone_*) pro společnosti, které mají zóny. */
export async function syncZoneFindings(db: Db, companyIds?: string[], now = new Date()) {
  const cos = companyIds ?? [...new Set((await db.selectDistinct({ c: securityZones.companyId }).from(securityZones)).map((x) => x.c))];
  const res = { opened: 0, fixed: 0, reopened: 0 };
  for (const companyId of cos) {
    const m = await zoneMap(db, companyId);
    const zm = new Map(m.zones.map((z) => [z.id, z]));
    const am = new Map(m.assets.map((a) => [a.id, a]));
    const desired: MonitoringDesired[] = [];
    const base = { companyId, connectionId: null };
    for (const a of m.assets) {
      const z = a.zoneId ? zm.get(a.zoneId) : undefined;
      if ((z?.kind === "dmz" || a.internetFacing) && !a.monitored && ["server", "network_device", "application", "virtual_machine"].includes(a.assetType))
        desired.push({ ...base, assetId: a.id, key: `zone:${a.id}`, code: "zone_exposed_unmonitored", severity: a.internetFacing ? "high" : "medium", subject: a.name, detail: `${MONITORING_INFO.zone_exposed_unmonitored.title}: ${a.name}${z ? ` (zóna ${z.name})` : ""}.` });
      if (z && (z.kind === "server" || z.kind === "management") && (a.assetType === "workstation" || a.assetType === "laptop"))
        desired.push({ ...base, assetId: a.id, key: `zone:${a.id}`, code: "zone_workstation_in_server", severity: "medium", subject: a.name, detail: `${a.name} je v zóně ${z.name}.` });
    }
    // vazba přes řízený přechod (firewall, proxy, jump server) nález nezakládá (v1.101)
    for (const f of m.flows.filter((x) => x.level === "high" && !x.control)) {
      const a = am.get(f.fromId)!;
      const b = am.get(f.toId)!;
      desired.push({ ...base, assetId: b.id, key: `flow:${a.id}:${b.id}`, code: "zone_boundary_flow", severity: "high", subject: `${a.name} → ${b.name}`.slice(0, 500), detail: `${a.name} (${zm.get(f.fromZone)?.name}) používá ${b.name} (${zm.get(f.toZone)?.name}).` });
    }
    // agent posílá data přes koncentrátor v méně důvěryhodné zóně nebo přes rizikovou hranici (v1.206, ADR-284)
    for (const [assetId, via] of Object.entries(m.collection?.agentOf ?? {}))
      if (via.cross === "warn" && am.has(assetId)) {
        const a = am.get(assetId)!;
        desired.push({ ...base, assetId, key: `kcross:${assetId}`, code: "zone_agent_crossing", severity: "medium", subject: a.name, detail: `${a.name} (zóna ${a.zoneId ? (zm.get(a.zoneId)?.name ?? "?") : "?"}) posílá data přes koncentrátor ${via.concentratorName}.` });
      }
    for (const z of m.zones)
      if (z.assets > 0 && z.monitored === 0 && z.kind !== "internet" && z.kind !== "guest")
        desired.push({ ...base, assetId: null, key: `zonez:${z.id}`, code: "zone_unmonitored", severity: "low", subject: z.name, detail: `Zóna ${z.name}: ${z.assets} aktiv, žádné se sběrem dat.` });
    const r = await applyMonitoringFindings(db, desired, and(eq(monitoringFindings.companyId, companyId), sql`${monitoringFindings.code} like 'zone\\_%'`)!, now);
    res.opened += r.opened;
    res.fixed += r.fixed;
    res.reopened += r.reopened;
  }
  // společnosti bez zón: případné staré nálezy zón uzavřít
  const stale = await db
    .update(monitoringFindings)
    .set({ status: "fixed", fixedAt: now, updatedAt: now })
    .where(and(inArray(monitoringFindings.status, ["open", "accepted"]), sql`${monitoringFindings.code} like 'zone\\_%'`, cos.length ? notInArray(monitoringFindings.companyId, cos) : undefined))
    .returning({ id: monitoringFindings.id });
  res.fixed += stale.length;
  return res;
}

export type { ZoneRow };


/* ---------- návrh rozsahů zón (v1.101, ADR-195) ---------- */

/**
 * Návrhy rozsahů pro zóny: síťové segmenty skenů a podsítě (IPv4 /24, IPv6 /64) z IP adres aktiv, které zatím
 * nepokrývá žádná zóna. U každého návrhu druh zóny podle typů aktiv v rozsahu a existující zóna toho druhu.
 */
/**
 * Návrh zařazení podle role serveru (v1.207): server, který inventář (agent CONTIX / sběrač) ukazuje jako řadič domény
 * nebo monitoring / SIEM, patří do zóny správy – jeho kompromitace ovládne celou síť (Tier 0). Jen když zóna správy
 * existuje a aktivum v ní ještě není; rozhoduje správce (ruční zóna aktiva).
 */
export async function zoneRoleSuggestions(db: Db, companyId: string): Promise<ZoneRoleSuggestionDto[]> {
  const zones = await zonesOf(db, companyId);
  const mgmt = zones.find((z) => z.kind === "management");
  if (!mgmt) return [];
  const rows = await db
    .select({ id: assets.id, name: assets.name, zoneId: assets.zoneId, manual: assets.zoneManual, data: hostInventories.data })
    .from(hostInventories)
    .innerJoin(assets, eq(assets.id, hostInventories.assetId))
    .where(and(eq(assets.companyId, companyId), inArray(assets.lifecycleStatus, [...ACTIVE])));
  const zn = new Map(zones.map((z) => [z.id, z.name]));
  const out = new Map<string, ZoneRoleSuggestionDto>();
  for (const r of rows) {
    if (r.zoneId === mgmt.id) continue;
    const roles = hostServiceRoles(r.data as unknown as HostInventory).filter((x): x is "directory" | "monitoring" => x === "directory" || x === "monitoring");
    if (!roles.length) continue;
    const prev = out.get(r.id);
    out.set(r.id, {
      assetId: r.id,
      name: r.name,
      currentZoneId: r.zoneId,
      currentZoneName: r.zoneId ? (zn.get(r.zoneId) ?? null) : null,
      manual: r.manual,
      suggestedZoneId: mgmt.id,
      suggestedZoneName: mgmt.name,
      roles: [...new Set([...(prev?.roles ?? []), ...roles])],
    });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function zoneSuggestions(db: Db, companyId: string): Promise<ZoneSuggestionDto[]> {
  const [zones, segs, list] = await Promise.all([
    zonesOf(db, companyId),
    db.select({ name: netSegments.name, cidrs: netSegments.cidrs }).from(netSegments).where(eq(netSegments.companyId, companyId)),
    db
      .select({ name: assets.name, assetType: assets.assetType, ips: assets.ipAddresses, internetFacing: assets.internetFacing, zoneId: assets.zoneId })
      .from(assets)
      .where(and(eq(assets.companyId, companyId), inArray(assets.lifecycleStatus, [...ACTIVE]))),
  ]);
  const covered = zones.flatMap((z) => z.cidrs ?? []);
  const cands = new Map<string, ZoneSuggestionDto["source"]>();
  for (const sg of segs) for (const c of sg.cidrs ?? []) if (cidrRangeAny(c) && !cidrCovered(c, covered)) cands.set(c, { kind: "segment", name: sg.name });
  for (const a of list) {
    if (a.zoneId) continue;
    for (const ip of a.ips ?? []) {
      const sn = subnetOf(ip);
      // podsíť uvnitř navrženého segmentu už má návrh za segment
      if (sn && !cidrCovered(sn, covered) && !cands.has(sn) && ![...cands.keys()].some((c) => cidrCovered(sn, [c]))) cands.set(sn, { kind: "assets" });
    }
  }
  const out: ZoneSuggestionDto[] = [];
  for (const [cidr, source] of cands) {
    const r = cidrRangeAny(cidr)!;
    const inside = list.filter((a) => !a.zoneId && (a.ips ?? []).some((ip) => {
      const p = parseIp(ip);
      return !!p && p.fam === r.fam && p.v >= r.start && p.v <= r.end;
    }));
    if (!inside.length && source.kind === "assets") continue;
    const types: Record<string, number> = {};
    for (const a of inside) types[a.assetType] = (types[a.assetType] ?? 0) + 1;
    const kind = suggestZoneKind(types, inside.filter((a) => a.internetFacing).length);
    out.push({
      cidr,
      source,
      assets: inside.length,
      sample: inside.map((a) => a.name).sort().slice(0, 5),
      types,
      suggestedKind: kind,
      suggestedZoneId: zones.find((z) => z.kind === kind)?.id ?? null,
    });
  }
  return out.sort((a, b) => b.assets - a.assets || a.cidr.localeCompare(b.cidr)).slice(0, 200);
}
