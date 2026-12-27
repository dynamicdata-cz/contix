import { z } from "zod";

/* ============================================================
 * Knihovna dotazů do Wazuhu (v1.219, ADR-294): pevné dotazy jen pro čtení nad alerty Wazuh Indexeru,
 * seřazené podle § 22 odst. 3 a 5 vyhlášky 409/2025 (a vazby na 410 a ISO 27001). Uživatel nevolí dotaz,
 * jen dotaz z katalogu, období a aktivum – žádný vlastní Lucene ani DSL. Výsledek: souhrn (počty podle aktiva,
 * dne a pravidla) a nejvýš 20 posledních záznamů jako ukázka. Skupiny pravidel (rule.groups) ověřené proti
 * výchozím pravidlům Wazuhu 4.14; ve Wazuhu 5 se převádějí adaptérem (`rule.groups` → `wazuh.rule.tags`).
 * ============================================================ */

export interface LogQueryDef {
  id: string;
  title: { cs: string; en: string };
  /** Co dotaz ukazuje (pro auditora). */
  purpose: { cs: string; en: string };
  /** Skupiny pravidel Wazuhu (OR). */
  groups: string[];
  /** ID pravidel Wazuhu navíc (OR se skupinami). */
  ruleIds?: string[];
  /** Jen alerty od této úrovně (bez skupin = všechny alerty od úrovně). */
  minLevel?: number;
  /** Požadavky, ke kterým dotaz dokládá zaznamenávání (ID katalogu rámců). */
  reqs: string[];
}

export const LOG_QUERIES: LogQueryDef[] = [
  {
    id: "auth",
    title: { cs: "Přihlášení a neúspěšné pokusy", en: "Logons and failed attempts" },
    purpose: { cs: "Úspěšná i neúspěšná přihlášení k účtům (SSH, Windows, PAM, aplikace se zapojenými pravidly).", en: "Successful and failed account logons (SSH, Windows, PAM, applications with rules)." },
    groups: ["authentication_success", "authentication_failed", "authentication_failures", "invalid_login", "login_denied"],
    reqs: ["cz409:22/3/a", "cz410:9/2/a", "iso27001:A.8.15"],
  },
  {
    id: "auth_failed",
    title: { cs: "Jen neúspěšná přihlášení", en: "Failed logons only" },
    purpose: { cs: "Neúspěšné pokusy o přihlášení a série pokusů – podklad pro hádání hesel a zablokované účty.", en: "Failed logon attempts and series of attempts – basis for password guessing and locked accounts." },
    groups: ["authentication_failed", "authentication_failures", "invalid_login", "login_denied"],
    reqs: ["cz409:22/3/a", "iso27001:A.8.15", "iso27001:A.8.16"],
  },
  {
    id: "privileged",
    title: { cs: "Privilegované činnosti (sudo, su)", en: "Privileged actions (sudo, su)" },
    purpose: { cs: "Provedení i neúspěšné pokusy o provedení příkazů s oprávněním správce.", en: "Executed and failed attempts at running commands with administrator rights." },
    groups: ["sudo", "su"],
    reqs: ["cz409:22/3/b", "iso27001:A.8.2", "iso27001:A.8.15"],
  },
  {
    id: "accounts",
    title: { cs: "Změny účtů, skupin a oprávnění", en: "Account, group and permission changes" },
    purpose: { cs: "Založení, změny a mazání účtů a skupin, změny členství a zásad (Linux i Windows).", en: "Creating, changing and deleting accounts and groups, membership and policy changes (Linux and Windows)." },
    groups: ["adduser", "account_changed", "group_changed", "group_created", "group_deleted", "win_group_changed", "win_group_created", "win_group_deleted", "policy_changed"],
    reqs: ["cz409:22/3/c", "iso27001:A.5.18", "iso27001:A.8.15"],
  },
  {
    id: "denied",
    title: { cs: "Odepřený přístup", en: "Access denied" },
    purpose: { cs: "Činnosti, které neproběhly kvůli chybějícím právům nebo oprávněním.", en: "Actions that failed due to missing rights or permissions." },
    groups: ["access_denied", "invalid_access", "login_denied"],
    reqs: ["cz409:22/3/d", "iso27001:A.5.15", "iso27001:A.8.15"],
  },
  {
    id: "lifecycle",
    title: { cs: "Spuštění a ukončení činnosti systémů", en: "System start and stop" },
    purpose: { cs: "Spuštění, vypnutí a restart systémů, služeb a agentů Wazuhu.", en: "Start, shutdown and restart of systems, services and Wazuh agents." },
    groups: ["system_shutdown", "service_start", "agent_restarting", "windows_log_service_started"],
    ruleIds: ["502", "503", "504", "505", "506"],
    reqs: ["cz409:22/3/e", "iso27001:A.8.15"],
  },
  {
    id: "critical",
    title: { cs: "Kritická a chybová hlášení", en: "Critical and error messages" },
    purpose: { cs: "Alerty úrovně 12 a vyšší ze všech zdrojů – podklad pro kritická a chybová hlášení technických aktiv.", en: "Alerts of level 12 and above from all sources – basis for critical and error messages of technical assets." },
    groups: [],
    minLevel: 12,
    reqs: ["cz409:22/3/f", "iso27001:A.8.16"],
  },
  {
    id: "log_integrity",
    title: { cs: "Mazání logů a změny auditu", en: "Log clearing and audit changes" },
    purpose: { cs: "Vymazání protokolu událostí Windows, smazání logů a změny konfigurace auditd – ochrana integrity záznamů.", en: "Windows event log clearing, log deletion and auditd configuration changes – integrity of records." },
    groups: ["logs_cleared", "log_clearing", "log_clearing_auditlog", "audit_configuration"],
    reqs: ["cz409:22/5/a", "cz410:9/3", "iso27001:A.8.15"],
  },
  {
    id: "integrity",
    title: { cs: "Změny souborů a konfigurace", en: "File and configuration changes" },
    purpose: { cs: "Sledování integrity souborů (syscheck) a změny konfigurace – podklad pro řízení změn.", en: "File integrity monitoring (syscheck) and configuration changes – basis for change management." },
    groups: ["syscheck", "config_changed"],
    reqs: ["iso27001:A.8.32", "iso27001:A.8.15"],
  },
];

export const LOG_QUERY_BY_ID = new Map(LOG_QUERIES.map((q) => [q.id, q]));

export const LogQueryRunInput = z.object({
  days: z.number().int().min(1).max(90).default(7),
  assetId: z.string().uuid().optional(),
});
export type LogQueryRunInput = z.infer<typeof LogQueryRunInput>;

/** Pole ukázkových záznamů (nic víc se z indexeru nevrací). */
export const LOG_QUERY_SAMPLE_FIELDS = ["timestamp", "agent.id", "agent.name", "rule.id", "rule.level", "rule.description", "data.srcip", "data.srcuser", "data.dstuser", "location"] as const;
export const LOG_QUERY_SAMPLE_SIZE = 20;

/**
 * Tělo dotazu ve tvaru 4.x (adaptér převede pro Wazuh 5). `agentIds` = omezení na agenty společnosti / aktiva
 * (null = bez omezení – jen u připojení přiřazeného jediné společnosti). Čistá funkce, testovaná bez indexeru.
 */
export function logQueryBody(q: LogQueryDef, opts: { days: number; now: Date; agentIds: string[] | null; syslogIps?: string[] }) {
  const since = new Date(opts.now.getTime() - opts.days * 86_400_000).toISOString();
  const match: unknown[] = [];
  if (q.groups.length) match.push({ terms: { "rule.groups": q.groups } });
  if (q.ruleIds?.length) match.push({ terms: { "rule.id": q.ruleIds } });
  const filter: unknown[] = [{ range: { timestamp: { gte: since } } }];
  if (match.length) filter.push({ bool: { should: match, minimum_should_match: 1 } });
  if (q.minLevel != null) filter.push({ range: { "rule.level": { gte: q.minLevel } } });
  if (opts.agentIds) {
    // syslog zařízení (agent 000) se omezí na IP odesílatele aktiv – jinak by 000 přinesl data všech zařízení
    const who: unknown[] = [{ terms: { "agent.id": opts.agentIds.filter((a) => a !== "000") } }];
    if (opts.syslogIps?.length) who.push({ bool: { filter: [{ term: { "agent.id": "000" } }, { terms: { location: opts.syslogIps } }] } });
    filter.push({ bool: { should: who, minimum_should_match: 1 } });
  }
  return {
    size: LOG_QUERY_SAMPLE_SIZE,
    track_total_hits: true,
    sort: [{ timestamp: { order: "desc" } }],
    _source: [...LOG_QUERY_SAMPLE_FIELDS],
    query: { bool: { filter } },
    aggs: {
      lq_agents: { terms: { field: "agent.name", size: 50 } },
      lq_rules: { terms: { field: "rule.description", size: 15 } },
      lq_days: { date_histogram: { field: "timestamp", calendar_interval: "day", min_doc_count: 0, extended_bounds: { min: since, max: opts.now.toISOString() } } },
    },
  };
}

export interface LogQuerySample {
  at: string | null;
  agent: string | null;
  ruleId: string | null;
  level: number | null;
  description: string | null;
  srcip: string | null;
  user: string | null;
  location: string | null;
}

export interface LogQueryResultDto {
  query: { id: string; title: string; purpose: string; reqs: string[] };
  days: number;
  from: string;
  to: string;
  assetId: string | null;
  total: number;
  connections: { name: string; total: number | null; error: string | null }[];
  byAsset: { key: string; count: number }[];
  byRule: { key: string; count: number }[];
  byDay: { day: string; count: number }[];
  samples: LogQuerySample[];
}

/** Sloučení odpovědí z víc připojení (čistá funkce). */
export function mergeLogQueryResponses(responses: any[]): Pick<LogQueryResultDto, "total" | "byAsset" | "byRule" | "byDay" | "samples"> {
  const add = (m: Map<string, number>, buckets: any[] | undefined, key: (b: any) => string) => {
    for (const b of buckets ?? []) m.set(key(b), (m.get(key(b)) ?? 0) + (b.doc_count ?? 0));
  };
  const agents = new Map<string, number>();
  const rules = new Map<string, number>();
  const days = new Map<string, number>();
  let total = 0;
  const samples: LogQuerySample[] = [];
  for (const r of responses) {
    const t = r?.hits?.total;
    total += typeof t === "number" ? t : (t?.value ?? 0);
    add(agents, r?.aggregations?.lq_agents?.buckets, (b) => String(b.key));
    add(rules, r?.aggregations?.lq_rules?.buckets, (b) => String(b.key));
    add(days, r?.aggregations?.lq_days?.buckets, (b) => String(b.key_as_string ?? new Date(b.key).toISOString()).slice(0, 10));
    for (const h of r?.hits?.hits ?? []) {
      const s = h._source ?? {};
      samples.push({
        at: s.timestamp ?? null,
        agent: s.agent?.name ?? null,
        ruleId: s.rule?.id != null ? String(s.rule.id) : null,
        level: typeof s.rule?.level === "number" ? s.rule.level : s.rule?.level != null ? Number(s.rule.level) : null,
        description: s.rule?.description ?? null,
        srcip: s.data?.srcip ?? null,
        user: s.data?.dstuser ?? s.data?.srcuser ?? null,
        location: s.location ?? null,
      });
    }
  }
  const sorted = (m: Map<string, number>) => [...m].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  return {
    total,
    byAsset: sorted(agents),
    byRule: sorted(rules).slice(0, 15),
    byDay: [...days].map(([day, count]) => ({ day, count })).sort((a, b) => a.day.localeCompare(b.day)),
    samples: samples.sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? ""))).slice(0, LOG_QUERY_SAMPLE_SIZE),
  };
}
