import { EVIDENCE_MAP, EVIDENCE_STATE_LABELS, evidenceState, EXCEPTION_KINDS, type EvidenceKey, type EvidenceRowDto, type Translate } from "@contix/shared";
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "../../db/client";
import { loadExceptions } from "../exceptions/service";
import { html as h } from "../documents/render";

/* ============================================================
 * Mapa evidencí (v1.119, ADR-210): počet záznamů a poslední změna každé povinné evidence.
 * Dotazy jsou pevné (bez vstupu uživatele kromě seznamu společností); nic se nepersistuje.
 * ============================================================ */

type Stat = { n: number; last: string | null };
const arr = (ids: string[]) => sql`array[${sql.join(ids.map((x) => sql`${x}::uuid`), sql`, `)}]`;

/** SQL vracející jeden řádek (n, last) pro evidenci. */
const QUERIES: Record<Exclude<EvidenceKey, "exceptions">, (ids: SQL) => SQL> = {
  roles: (ids) => sql`select count(*)::int n, max(p.updated_at) last from positions p join org_units u on u.id = p.org_unit_id where u.company_id = any(${ids}) and cardinality(p.security_roles) > 0`,
  committee: (ids) => sql`select count(*)::int n, max(updated_at) last from register_entries where kind = 'committee_meeting' and company_id = any(${ids})`,
  review: (ids) => sql`select count(*)::int n, max(updated_at) last from document_versions where kind = 'isms_review' and company_id = any(${ids})`,
  assets: (ids) => sql`select count(*)::int n, max(updated_at) last from assets where company_id = any(${ids})`,
  dependencies: (ids) => sql`select count(*)::int n, max(d.created_at) last from asset_dependencies d join assets a on a.id = d.from_id where a.company_id = any(${ids})`,
  risks: (ids) => sql`select count(*)::int n, max(updated_at) last from risks where company_id = any(${ids})`,
  risk_report: (ids) => sql`select count(*)::int n, max(updated_at) last from document_versions where kind = 'risk_report' and company_id = any(${ids})`,
  soa: (ids) => sql`select count(*)::int n, max(updated_at) last from requirement_assessments where company_id = any(${ids})`,
  suppliers: (ids) => sql`select count(*)::int n, max(updated_at) last from suppliers where company_id = any(${ids})`,
  supplier_checks: (ids) =>
    sql`select sum(n)::int n, max(last) last from (select count(*) n, max(updated_at) last from supplier_questionnaires where company_id = any(${ids}) union all select count(*), max(updated_at) from supplier_reports where company_id = any(${ids})) x`,
  training: (ids) => sql`select count(*)::int n, max(r.created_at) last from training_records r join training_courses c on c.id = r.course_id where c.company_id = any(${ids})`,
  changes: (ids) => sql`select count(*)::int n, max(updated_at) last from changes where company_id = any(${ids})`,
  accounts: (ids) => sql`select count(*)::int n, max(last_seen_at) last from identity_accounts where company_id = any(${ids})`,
  access_reviews: (ids) => sql`select count(*)::int n, max(updated_at) last from access_reviews where company_id = any(${ids})`,
  incidents: (ids) => sql`select count(*)::int n, max(updated_at) last from incidents where company_id = any(${ids})`,
  continuity_tests: (ids) => sql`select count(*)::int n, max(t.created_at) last from plan_tests t join continuity_plans p on p.id = t.plan_id where p.company_id = any(${ids})`,
  audit_findings: (ids) => sql`select count(*)::int n, max(f.updated_at) last from audit_findings f join audits a on a.id = f.audit_id where a.company_id = any(${ids})`,
  premises: (ids) => sql`select count(*)::int n, max(updated_at) last from assets where asset_type = 'facility' and company_id = any(${ids})`,
  zones: (ids) => sql`select count(*)::int n, max(updated_at) last from security_zones where company_id = any(${ids})`,
  log_sources: (ids) => sql`select count(*)::int n, max(updated_at) last from soc_sources where company_id = any(${ids})`,
  rule_reviews: (ids) => sql`select count(*)::int n, max(updated_at) last from register_entries where kind = 'rule_review' and company_id = any(${ids})`,
  vulnerabilities: (ids) => sql`select count(*)::int n, max(v.detected_at) last from asset_vulnerabilities v join assets a on a.id = v.asset_id where a.company_id = any(${ids})`,
  keys: (ids) =>
    sql`select sum(n)::int n, max(last) last from (select count(*) n, max(updated_at) last from tls_endpoints where company_id = any(${ids}) union all select count(*), max(updated_at) from register_entries where kind = 'crypto_key' and company_id = any(${ids})) x`,
  remote_access: (ids) => sql`select count(*)::int n, max(updated_at) last from register_entries where kind = 'remote_access' and company_id = any(${ids})`,
  objectives: (ids) => sql`select count(*)::int n, max(updated_at) last from isms_objectives where company_id = any(${ids})`,
};

const iso = (v: unknown) => (v == null ? null : v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString());

export async function evidenceMap(db: Db, companyIds: string[], enabledModules: string[], now = new Date()): Promise<EvidenceRowDto[]> {
  const on = new Set(enabledModules);
  if (!companyIds.length) return EVIDENCE_MAP.map((d) => ({ ...d, count: 0, last: null, state: evidenceState(d, 0, null, now, on.has(d.module)) }));
  const ids = arr(companyIds);
  // dotazy běží souběžně (v1.126 – mapa je součástí zprávy pro vedení a souhrnu pro konzultanta)
  const stats = await Promise.all(
    EVIDENCE_MAP.map(async (d): Promise<Stat> => {
      if (d.key === "exceptions") {
        const list = await loadExceptions(db, Object.fromEntries(EXCEPTION_KINDS.map((k) => [k, companyIds])));
        return { n: list.length, last: null };
      }
      const rows = (await db.execute(QUERIES[d.key](ids))) as unknown as { n: number | null; last: unknown }[];
      return { n: Number(rows[0]?.n ?? 0), last: iso(rows[0]?.last) };
    }),
  );
  return EVIDENCE_MAP.map((d, i) => {
    const st = stats[i]!;
    return { ...d, count: st.n, last: st.last, state: evidenceState(d, st.n, st.last, now, on.has(d.module) || d.module === "organization") };
  });
}

/** Tisková podoba mapy (HTML pro printPage / htmlToDocx). */
export function evidenceMapHtml(rows: EvidenceRowDto[], t: Translate, org: string): { title: string; body: string } {
  const title = t("evm.title");
  const tr = rows
    .map(
      (r) =>
        `<tr><td>${h.esc(t.lbl(r.title))}</td><td>${h.esc(r.legal)}</td><td>CONTIX – ${h.esc(t.lbl(r.where))}</td><td>${r.count}</td><td>${r.last ? h.day(r.last.slice(0, 10)) : "—"}</td><td>${h.esc(t.lbl(EVIDENCE_STATE_LABELS[r.state]))}</td></tr>`,
    )
    .join("");
  const body = `<h1>${h.esc(title)}</h1><p class="muted">${h.esc(org)} · ${h.esc(t("evm.printSub"))}</p>
<table><thead><tr><th>${h.esc(t("evm.col.evidence"))}</th><th>${h.esc(t("evm.col.legal"))}</th><th>${h.esc(t("evm.col.where"))}</th><th>${h.esc(t("evm.col.count"))}</th><th>${h.esc(t("evm.col.last"))}</th><th>${h.esc(t("evm.col.state"))}</th></tr></thead><tbody>${tr}</tbody></table>`;
  return { title, body };
}
