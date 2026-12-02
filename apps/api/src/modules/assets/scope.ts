import { scopeOverview, type ScopeOverview, type ScopeGapKind } from "@contix/shared";
import { and, inArray, or } from "drizzle-orm";
import type { Db } from "../../db/client";
import { assetLinks, assets } from "../../db/schema";

/** Přehled stanoveného rozsahu (§ 12 zákona, v1.138, ADR-227) nad aktivy společností – počítá se při čtení. */
export async function loadScopeOverview(db: Db, companyIds: string[], now = new Date()): Promise<ScopeOverview> {
  if (!companyIds.length) return scopeOverview([], [], now);
  const rows = await db
    .select({
      id: assets.id,
      name: assets.name,
      assetType: assets.assetType,
      assetClass: assets.assetClass,
      criticality: assets.criticality,
      lifecycleStatus: assets.lifecycleStatus,
      scopeState: assets.scopeState,
      scopeReason: assets.scopeReason,
      scopeReviewedAt: assets.scopeReviewedAt,
    })
    .from(assets)
    .where(inArray(assets.companyId, companyIds));
  const ids = rows.map((r) => r.id);
  const links = ids.length
    ? await db
        .select({ primaryId: assetLinks.primaryId, supportingId: assetLinks.supportingId })
        .from(assetLinks)
        .where(and(or(inArray(assetLinks.primaryId, ids), inArray(assetLinks.supportingId, ids))))
    : [];
  return scopeOverview(
    rows.map((r) => ({ ...r, scopeReviewedAt: r.scopeReviewedAt?.toISOString() ?? null })),
    links,
    now,
  );
}

const STATE: Record<string, string> = { in_scope: "v rozsahu", excluded: "vyjmuto", unassessed: "neposouzeno (v rozsahu podle § 12 odst. 4)" };
const SUPPORT: Record<string, string> = { in_scope: "v rozsahu", unlinked: "bez vazby na primární aktivum (v rozsahu podle § 12 odst. 4)", outside: "podporuje jen vyjmutá aktiva" };
const GAP: Record<ScopeGapKind, string> = {
  unassessed: "Primární aktiva dosud neposouzená",
  excluded_no_reason: "Vyjmutá aktiva bez důvodu vyjmutí",
  no_supporting: "Primární aktiva v rozsahu bez určených podpůrných aktiv",
  unlinked_supporting: "Podpůrná aktiva bez vazby na primární aktivum",
  review_due: "Rozsah nebyl přezkoumán déle než 12 měsíců",
};

/** Přehled stanoveného rozsahu pro tisk / Word – jen podmnožina HTML pro htmlToDocx. */
export function scopeHtml(o: ScopeOverview, companyNames: string[], esc: (s: string) => string, now = new Date()): { title: string; body: string } {
  const title = `Stanovený rozsah řízení kybernetické bezpečnosti${companyNames.length ? ` – ${companyNames.join(", ")}` : ""}`;
  const day = (v: string | null) => (v ? v.slice(0, 10) : "—");
  const k = o.counts;
  const parts = [
    `<h1>${esc(title)}</h1>`,
    `<p class="muted">Evidence podle § 12 zákona č. 264/2025 Sb.: primární aktiva a jejich vztah k regulované službě, podpůrná aktiva a aktiva vyjmutá ze stanoveného rozsahu včetně důvodu vyjmutí. Stav ke dni ${esc(now.toISOString().slice(0, 10))}; poslední posouzení ${esc(day(o.lastReviewedAt))}.</p>`,
    `<h2>Souhrn</h2>`,
    `<table><tr><th>Ukazatel</th><th>Počet</th></tr>` +
      [
        ["Primární aktiva v rozsahu", k.primaryInScope],
        ["Primární aktiva neposouzená (v rozsahu podle § 12 odst. 4)", k.primaryUnassessed],
        ["Primární aktiva vyjmutá z rozsahu", k.primaryExcluded],
        ["Podpůrná aktiva v rozsahu", k.supportingInScope],
        ["Podpůrná aktiva bez vazby (v rozsahu podle § 12 odst. 4)", k.supportingUnlinked],
        ["Podpůrná aktiva mimo rozsah", k.supportingOutside],
        ["Aktiva ve stanoveném rozsahu celkem", k.totalInScope],
      ]
        .map(([a, b]) => `<tr><td>${esc(String(a))}</td><td>${b}</td></tr>`)
        .join("") +
      `</table>`,
    o.gaps.length ? `<h2>Mezery</h2><ul>${o.gaps.map((g) => `<li>${esc(GAP[g.kind])}: ${g.n}</li>`).join("")}</ul>` : `<p>Bez zjištěných mezer.</p>`,
    `<h2>Primární aktiva</h2>`,
    o.primary.length
      ? `<table><tr><th>Aktivum</th><th>Stav</th><th>Podpůrná aktiva</th><th>Důvod vyjmutí</th><th>Posouzeno</th></tr>${o.primary
          .map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(STATE[p.scopeState] ?? p.scopeState)}</td><td>${p.supportingCount}</td><td>${p.scopeReason ? esc(p.scopeReason) : "—"}</td><td>${esc(day(p.scopeReviewedAt))}</td></tr>`)
          .join("")}</table>`
      : `<p class="muted">Žádná primární aktiva.</p>`,
    `<h2>Podpůrná aktiva</h2>`,
    o.supporting.length
      ? `<table><tr><th>Aktivum</th><th>Stav</th><th>Podporuje primární aktiva</th></tr>${o.supporting
          .map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(SUPPORT[s.state] ?? s.state)}</td><td>${s.primaries.length ? esc(s.primaries.join(", ")) : "—"}</td></tr>`)
          .join("")}</table>`
      : `<p class="muted">Žádná podpůrná aktiva.</p>`,
    `<p class="small">Vyřazená a zlikvidovaná aktiva se nezapočítávají. Rozsah se přezkoumává pravidelně a při změně regulované služby (§ 12 odst. 5).</p>`,
  ];
  return { title, body: parts.join("\n") };
}
