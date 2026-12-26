import { z } from "zod";

/* ============================================================
 * Pokrytí logováním (v1.217, ADR-293).
 * Logy zůstávají ve Wazuhu: CONTIX z něj bere jen souhrny (poslední událost a počty u agentů Wazuhu a zdrojů syslogu)
 * a z agenta CONTIX výsledky kontrol hardeningu (trvalý žurnál, auditd). Vyhodnocuje se proti očekávanému logování
 * podle typu a kritičnosti aktiva, které jde u aktiva upravit. Jen čisté funkce – volá je API i testy.
 * ============================================================ */

export const LOG_COVERAGE_STATES = ["covered", "partial", "not_covered", "stale", "unknown", "na"] as const;
export type LogCoverageState = (typeof LOG_COVERAGE_STATES)[number];

/** central = události se dostávají do Wazuhu (agent Wazuhu nebo syslog), journald = trvalý žurnál, auditd = auditní log jádra. */
export const LOG_REQUIREMENTS = ["central", "journald", "auditd"] as const;
export type LogRequirement = (typeof LOG_REQUIREMENTS)[number];

/** Výchozí nejdelší odstup poslední události (h); syslog, který mlčí déle, je zastaralý. */
export const LOG_DEFAULT_MAX_GAP_HOURS = 24;

export interface LoggingProfile {
  required: LogRequirement[];
  maxGapHours: number;
  /** default = podle typu a kritičnosti, manual = upraveno u aktiva. */
  source: "default" | "manual";
}

/** Úprava u aktiva (attributes.logging). na = logování se na aktivum nevztahuje. */
export const LoggingOverride = z
  .object({
    na: z.boolean().optional(),
    required: z.array(z.enum(LOG_REQUIREMENTS)).max(3).optional(),
    maxGapHours: z.number().int().min(1).max(720).optional(),
  })
  .strict();
export type LoggingOverride = z.infer<typeof LoggingOverride>;

const SERVER_TYPES = new Set(["server", "virtual_machine", "database"]);
const SYSLOG_TYPES = new Set(["network_device", "security_device", "storage"]);
const ENDPOINT_TYPES = new Set(["workstation", "laptop"]);
const HIGH = new Set(["high", "critical"]);

/**
 * Očekávané logování podle typu a kritičnosti (null = nevztahuje se). Servery: centrální sběr a trvalý žurnál,
 * u vysoké a kritické kritičnosti i auditd. Síťové a bezpečnostní prvky, NAS: syslog do SIEM. Stanice: agent Wazuhu
 * jen u vysoké a kritické kritičnosti. Ostatní typy (aplikace, cloud, kontejnery, tiskárny…) zatím ne.
 */
export function defaultLoggingProfile(assetType: string, criticality: string | null | undefined): LoggingProfile | null {
  const high = HIGH.has(criticality ?? "");
  if (SERVER_TYPES.has(assetType)) return { required: high ? ["central", "journald", "auditd"] : ["central", "journald"], maxGapHours: LOG_DEFAULT_MAX_GAP_HOURS, source: "default" };
  if (SYSLOG_TYPES.has(assetType)) return { required: ["central"], maxGapHours: LOG_DEFAULT_MAX_GAP_HOURS, source: "default" };
  if (ENDPOINT_TYPES.has(assetType) && high) return { required: ["central"], maxGapHours: 72, source: "default" };
  return null;
}

/** Profil aktiva: výchozí podle typu, přepsaný úpravou u aktiva (null = nevztahuje se). */
export function loggingProfile(assetType: string, criticality: string | null | undefined, override: unknown): LoggingProfile | null {
  const o = LoggingOverride.safeParse(override ?? {});
  const ov = o.success ? o.data : {};
  if (ov.na) return null;
  const base = defaultLoggingProfile(assetType, criticality);
  if (!ov.required && !ov.maxGapHours) return base;
  const required = ov.required ?? base?.required ?? ["central"];
  if (!required.length) return null;
  return { required: [...new Set(required)], maxGapHours: ov.maxGapHours ?? base?.maxGapHours ?? LOG_DEFAULT_MAX_GAP_HOURS, source: "manual" };
}

/** Co o logování aktiva víme. Časy ISO, null = neznámo. */
export interface LogEvidence {
  /** Agent Wazuhu spárovaný s aktivem (stav z poslední synchronizace agentů). */
  wazuhAgent: { agentId: string; state: string | null; lastKeepAlive: string | null; lastEventAt: string | null; events24h: number | null } | null;
  /** Zdroje syslogu přiřazené k aktivu podle IP odesílatele (agent 000). */
  syslog: { ip: string; lastEventAt: string | null; events24h: number }[];
  /** Výsledek kontroly hardeningu log.journald / log.auditd, u Windows zásady auditu (null = bez inventáře agenta CONTIX). */
  journald: "pass" | "fail" | "na" | null;
  auditd: "pass" | "fail" | "na" | null;
}

export type LogItemState = "ok" | "stale" | "missing" | "unknown";

export interface LogCoverageReason {
  code:
    | "central_missing"
    | "wazuh_disconnected"
    | "wazuh_never"
    | "syslog_stale"
    | "journald_volatile"
    | "auditd_missing"
    | "local_unknown";
  level: "red" | "orange" | "info";
  params?: Record<string, string | number>;
}

export interface LogCoverageResult {
  status: LogCoverageState;
  items: Partial<Record<LogRequirement, LogItemState>>;
  /** Kudy jdou události do Wazuhu (agent / syslog / obojí / nic). */
  centralVia: ("wazuh" | "syslog")[];
  lastEventAt: string | null;
  reasons: LogCoverageReason[];
}

const ms = (s: string | null | undefined) => {
  const t = s ? Date.parse(s) : NaN;
  return Number.isFinite(t) && !s!.startsWith("9999") ? t : null;
};
const hoursAgo = (t: number, now: number) => Math.floor((now - t) / 3_600_000);

/** Vyhodnocení pokrytí aktiva proti profilu. */
export function evaluateLogCoverage(profile: LoggingProfile | null, ev: LogEvidence, now: number = Date.now()): LogCoverageResult {
  const lastTimes = [ev.wazuhAgent?.lastEventAt, ...ev.syslog.map((s) => s.lastEventAt)].map(ms).filter((x): x is number => x != null);
  const lastEventAt = lastTimes.length ? new Date(Math.max(...lastTimes)).toISOString() : null;
  if (!profile) return { status: "na", items: {}, centralVia: [], lastEventAt, reasons: [] };
  const gap = profile.maxGapHours * 3_600_000;
  const items: Partial<Record<LogRequirement, LogItemState>> = {};
  const reasons: LogCoverageReason[] = [];
  const via: ("wazuh" | "syslog")[] = [];

  if (profile.required.includes("central")) {
    // agent Wazuhu: aktivní = logy se sbírají (alerty můžou na klidném serveru dlouho chybět), jinak podle posledního spojení
    let wazuh: LogItemState = "missing";
    const w = ev.wazuhAgent;
    if (w) {
      const ka = ms(w.lastKeepAlive);
      if (w.state === "active") wazuh = "ok";
      else if (ka != null && now - ka <= gap) wazuh = "ok";
      else wazuh = "stale";
      via.push("wazuh");
      if (wazuh === "stale") {
        if (ka != null) reasons.push({ code: "wazuh_disconnected", level: "orange", params: { agent: w.agentId, hours: hoursAgo(ka, now) } });
        else reasons.push({ code: "wazuh_never", level: "orange", params: { agent: w.agentId } });
      }
    }
    // syslog: podle poslední uložené události (alertu) z IP zařízení
    let sys: LogItemState = "missing";
    if (ev.syslog.length) {
      via.push("syslog");
      const t = Math.max(...ev.syslog.map((s) => ms(s.lastEventAt) ?? 0));
      sys = t && now - t <= gap ? "ok" : "stale";
      if (sys === "stale") reasons.push({ code: "syslog_stale", level: "orange", params: { hours: t ? hoursAgo(t, now) : -1, ip: ev.syslog.map((s) => s.ip).join(", ") } });
    }
    items.central = wazuh === "ok" || sys === "ok" ? "ok" : wazuh === "stale" || sys === "stale" ? "stale" : "missing";
    if (items.central === "missing") reasons.push({ code: "central_missing", level: "red" });
  }
  const local = (req: "journald" | "auditd", v: LogEvidence["journald"]) => {
    if (!profile.required.includes(req)) return;
    // na = kontrola se na systém nevztahuje (Windows nemá journald, protokol událostí je trvalý)
    items[req] = v === "pass" || v === "na" ? "ok" : v === "fail" ? "missing" : "unknown";
    if (v === "fail") reasons.push({ code: req === "journald" ? "journald_volatile" : "auditd_missing", level: "orange" });
  };
  local("journald", ev.journald);
  local("auditd", ev.auditd);
  if ((items.journald === "unknown" || items.auditd === "unknown") && !reasons.some((r) => r.code === "local_unknown")) reasons.push({ code: "local_unknown", level: "info" });

  const states = Object.values(items);
  let status: LogCoverageState;
  if (states.every((s) => s === "ok")) status = "covered";
  else if (states.every((s) => s === "unknown")) status = "unknown";
  else if (items.central === "missing" && !states.includes("ok")) status = "not_covered";
  else if (items.central === "stale" && !states.includes("missing")) status = "stale";
  else status = "partial";
  return { status, items, centralVia: via, lastEventAt, reasons };
}

export interface LogCoverageItemDto {
  asset: { id: string; name: string; assetType: string; criticality: string; ipAddresses: string[] };
  profile: LoggingProfile | null;
  /** Úprava u aktiva (null = výchozí profil). */
  override: LoggingOverride | null;
  evidence: LogEvidence;
  result: LogCoverageResult;
}

export interface LogCoverageDto {
  items: LogCoverageItemDto[];
  summary: Record<LogCoverageState, number>;
  /** Poslední načtení souhrnů z Wazuh Indexeru (null = indexer nenastaven nebo ještě neproběhlo). */
  sourcesSyncedAt: string | null;
  /** Zdroje syslogu, které nejde přiřadit k žádnému aktivu (IP bez aktiva nebo u víc aktiv). */
  unmatchedSyslog: { ip: string; lastEventAt: string | null; events24h: number }[];
}

export const emptyLogSummary = (): Record<LogCoverageState, number> => Object.fromEntries(LOG_COVERAGE_STATES.map((s) => [s, 0])) as Record<LogCoverageState, number>;

type HStatus = "pass" | "fail" | "na";
/**
 * Místní logování z výsledků hardeningu agenta CONTIX. Linux: log.journald a log.auditd. Windows: auditd = zásady auditu
 * (win.audit_*, všechny musí projít), journald se nevztahuje. Bez výsledků null (neznámo).
 */
export function localLoggingFromHardening(results: { id: string; status: HStatus }[] | null | undefined): { journald: HStatus | null; auditd: HStatus | null } {
  if (!results?.length) return { journald: null, auditd: null };
  const by = new Map(results.map((r) => [r.id, r.status]));
  const win = results.filter((r) => r.id.startsWith("win.audit_"));
  if (win.length) return { journald: "na", auditd: win.some((r) => r.status === "fail") ? "fail" : win.every((r) => r.status === "na") ? "na" : "pass" };
  return { journald: by.get("log.journald") ?? null, auditd: by.get("log.auditd") ?? null };
}

/** Český text důvodu (záznamy monitorů a nálezů na serveru; UI používá překlady lc.reason.*). */
export function logReasonTextCs(r: LogCoverageReason): string {
  const p = r.params ?? {};
  switch (r.code) {
    case "central_missing":
      return "žádné události ve Wazuhu";
    case "wazuh_disconnected":
      return `agent Wazuhu ${p.agent} bez spojení ${p.hours} h`;
    case "wazuh_never":
      return `agent Wazuhu ${p.agent} se nikdy nepřipojil`;
    case "syslog_stale":
      return Number(p.hours) >= 0 ? `syslog z ${p.ip} mlčí ${p.hours} h` : `syslog z ${p.ip} bez události`;
    case "journald_volatile":
      return "žurnál se neukládá trvale";
    case "auditd_missing":
      return "auditní log neběží";
    case "local_unknown":
      return "místní logování neověřeno (bez agenta CONTIX)";
  }
}
