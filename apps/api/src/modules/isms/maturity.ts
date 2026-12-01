import {
  COMPLIANCE_WEIGHT,
  FRAMEWORKS,
  MATURITY_LEVEL_LABELS,
  MaturityInput,
  MaturityPatch,
  maturityAverages,
  maturityGap,
  maturityRadarSvg,
  requirementsOf,
  suggestedLevel,
  type FrameworkId,
  type MaturityDto,
  type MaturityLevel,
  type MaturityScore,
  type MaturitySectionDto,
  type Translate,
} from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { currentUser, requirePerm } from "../../auth/middleware";
import { audit, type AppEnv } from "../../auth/service";
import { assertScope, inScope, settingsFor, soleCompany, targetCompany } from "../../auth/scope";
import type { Db } from "../../db/client";
import { maturityAssessments, users } from "../../db/schema";
import { loadRequirementRows } from "../controls/routes";
import { docxResponse, htmlToDocx } from "../documents/docx";
import { html as h, printPage } from "../documents/render";
import { tFor } from "../i18n/service";

/* ============================================================
 * Hodnocení zralosti (v1.123, ADR-214): /isms/maturity.
 * Hodnocení = snímek úrovní za oddíly rámce; oddíly mimo rámec se zahodí, duplicitní oddíl platí poslední.
 * Návrh úrovně z míry shody je jen orientační (počítá se při čtení, neukládá se).
 * ============================================================ */

type Row = typeof maturityAssessments.$inferSelect;
type Ctx = Context<AppEnv>;

function dto(r: Row, createdByName: string | null): MaturityDto {
  const scores = r.scores ?? [];
  return {
    id: r.id,
    companyId: r.companyId,
    framework: r.framework as FrameworkId,
    title: r.title,
    assessedOn: r.assessedOn,
    note: r.note,
    scores,
    ...maturityAverages(scores),
    createdByName,
    updatedAt: r.updatedAt.toISOString(),
  };
}

/** Oddíly rámce v pořadí požadavků. */
export function frameworkSections(fw: string): { section: string; title: string }[] {
  const seen = new Map<string, string>();
  for (const r of requirementsOf(fw)) if (!seen.has(r.section)) seen.set(r.section, r.sectionTitle);
  return [...seen.entries()].map(([section, title]) => ({ section, title }));
}

/** Ponechá jen oddíly rámce (v pořadí rámce), duplicitní oddíl = poslední výskyt. */
export function cleanScores(fw: string, scores: MaturityScore[]): MaturityScore[] {
  const allowed = frameworkSections(fw).map((s) => s.section);
  const by = new Map<string, MaturityScore>();
  for (const s of scores) if (allowed.includes(s.section)) by.set(s.section, s);
  return allowed.filter((s) => by.has(s)).map((s) => by.get(s)!);
}

/** Oddíly rámce s mírou shody za společnost (z prohlášení o aplikovatelnosti a navázaných opatření). */
export async function maturitySections(db: Db, companyId: string, fw: FrameworkId): Promise<MaturitySectionDto[]> {
  const rows = await loadRequirementRows(db, companyId, fw);
  return frameworkSections(fw).map(({ section, title }) => {
    const rs = rows.filter((r) => r.section === section && r.applicable);
    // posouzený = ruční posouzení nebo aspoň jedno navázané opatření (jinak by odvozená shoda byla „nesplněno“ bez práce)
    const done = rs.filter((r) => r.manualCompliance != null || r.controls.length > 0);
    let sum = 0;
    let n = 0;
    for (const r of done) {
      const w = COMPLIANCE_WEIGHT[r.compliance];
      if (w == null) continue;
      sum += w;
      n++;
    }
    const compliance = n ? Math.round((sum / n) * 1000) / 10 : null;
    return { section, title, compliance, assessed: done.length, applicable: rs.length, suggested: suggestedLevel(compliance, done.length) };
  });
}

/** Tisková podoba hodnocení (HTML pro printPage / htmlToDocx). */
export function maturityHtml(m: MaturityDto, prev: MaturityDto | null, t: Translate, org: string, withChart: boolean): { title: string; body: string } {
  const sections = frameworkSections(m.framework);
  const by = new Map(m.scores.map((s) => [s.section, s]));
  const pby = new Map((prev?.scores ?? []).map((s) => [s.section, s]));
  const lvl = (v: number | null | undefined) => (v == null ? "—" : `${v} – ${h.esc(t.lbl(MATURITY_LEVEL_LABELS[v as MaturityLevel]))}`);
  const title = `${t("mat.printTitle")}: ${m.title}`;
  const rows = sections
    .map(({ section, title: st }) => {
      const s = by.get(section);
      const p = pby.get(section);
      const gap = s ? maturityGap(s) : null;
      return `<tr><td><b>${h.esc(section)}</b> ${h.esc(st)}</td>${prev ? `<td>${p?.current ?? "—"}</td>` : ""}<td>${lvl(s?.current)}</td><td>${lvl(s?.target)}</td><td>${gap ?? "—"}</td><td>${s?.targetDate ? h.day(s.targetDate) : "—"}</td><td>${h.nl(s?.note ?? "")}</td></tr>`;
    })
    .join("");
  const chart = withChart
    ? maturityRadarSvg(
        sections.map((s) => s.section),
        [
          { label: t("mat.target"), values: sections.map((s) => by.get(s.section)?.target ?? null), color: "#94a3b8", dashed: true },
          ...(prev ? [{ label: t("mat.previous"), values: sections.map((s) => pby.get(s.section)?.current ?? null), color: "#f59e0b", dashed: true }] : []),
          { label: t("mat.current"), values: sections.map((s) => by.get(s.section)?.current ?? null), color: "#2563eb", fill: true },
        ],
      )
    : "";
  const body = `<h1>${h.esc(title)}</h1>
<p class="muted">${h.esc(org)} · ${h.esc(FRAMEWORKS.find((f) => f.id === m.framework)?.shortName ?? m.framework)} · ${h.esc(t("mat.assessedOn"))}: ${h.day(m.assessedOn)}${prev ? ` · ${h.esc(t("mat.comparedTo"))}: ${h.esc(prev.title)} (${h.day(prev.assessedOn)})` : ""}</p>
<p>${h.esc(t("mat.avgLine", { cur: m.avgCurrent ?? "—", tgt: m.avgTarget ?? "—" }))}</p>
${m.note ? `<p>${h.nl(m.note)}</p>` : ""}
${chart ? `<div style="text-align:center">${chart}</div>` : ""}
<table><thead><tr><th>${h.esc(t("mat.col.section"))}</th>${prev ? `<th>${h.esc(t("mat.previous"))}</th>` : ""}<th>${h.esc(t("mat.current"))}</th><th>${h.esc(t("mat.target"))}</th><th>${h.esc(t("mat.col.gap"))}</th><th>${h.esc(t("mat.col.targetDate"))}</th><th>${h.esc(t("mat.col.note"))}</th></tr></thead><tbody>${rows}</tbody></table>
<h2>${h.esc(t("mat.scaleTitle"))}</h2><ul>${([0, 1, 2, 3, 4, 5] as MaturityLevel[]).map((l) => `<li><b>${l}</b> – ${h.esc(t.lbl(MATURITY_LEVEL_LABELS[l]))}</li>`).join("")}</ul>`;
  return { title, body };
}

const ListQuery = z.object({ framework: z.string().max(50).optional() });
const SectionsQuery = z.object({ framework: z.string().max(50), companyId: z.string().uuid().optional() });

export function maturityRoutes(db: Db) {
  const load = async (where: ReturnType<typeof and>) => {
    const rows = await db
      .select({ r: maturityAssessments, by: users.displayName })
      .from(maturityAssessments)
      .leftJoin(users, eq(users.id, maturityAssessments.createdById))
      .where(where)
      .orderBy(desc(maturityAssessments.assessedOn), desc(maturityAssessments.createdAt));
    return rows.map((x) => dto(x.r, x.by));
  };
  const one = async (c: Ctx, id: string) => {
    const [m] = await load(eq(maturityAssessments.id, id));
    assertScope(c, m?.companyId, "Hodnocení nenalezeno");
    return m!;
  };
  /** Předchozí hodnocení téže společnosti a rámce (pro srovnání). */
  const previous = async (m: MaturityDto) => {
    const list = await load(and(eq(maturityAssessments.companyId, m.companyId), eq(maturityAssessments.framework, m.framework)));
    const i = list.findIndex((x) => x.id === m.id);
    return i >= 0 ? (list[i + 1] ?? null) : null;
  };
  const print = async (c: Ctx, id: string, withChart: boolean) => {
    const m = await one(c, id);
    const t = await tFor(db, c);
    const org = (await settingsFor(db, null, m.companyId)).organizationName;
    const r = maturityHtml(m, await previous(m), t, org, withChart);
    return { ...r, org, html: printPage(r.title, r.body, t.locale) };
  };
  const checkFw = (fw: string) => {
    if (!requirementsOf(fw).length) throw new HTTPException(400, { message: "Rámec nemá žádné oddíly" });
  };

  return new Hono<AppEnv>()
    .get("/", requirePerm("isms:read"), zValidator("query", ListQuery), async (c) => {
      const { framework } = c.req.valid("query");
      return c.json(await load(and(inScope(c, maturityAssessments.companyId), framework ? eq(maturityAssessments.framework, framework) : undefined)));
    })
    .get("/sections", requirePerm("isms:read"), zValidator("query", SectionsQuery), async (c) => {
      const { framework, companyId } = c.req.valid("query");
      checkFw(framework);
      return c.json(await maturitySections(db, soleCompany(c, companyId), framework as FrameworkId));
    })
    .get("/:id", requirePerm("isms:read"), async (c) => c.json(await one(c, c.req.param("id"))))
    .get("/:id/report.html", requirePerm("isms:read"), async (c) => c.html((await print(c, c.req.param("id"), true)).html, 200, { "cache-control": "private, no-store" }))
    .get("/:id/report.docx", requirePerm("isms:read"), async (c) => {
      const id = c.req.param("id");
      const r = await print(c, id, false);
      await audit(db, { c, user: currentUser(c), action: "maturity.exported", entityType: "maturity_assessment", entityId: id, details: { format: "docx" } });
      return docxResponse(await htmlToDocx(r.html, { title: r.title, headerLine: r.org, landscape: true }), `${r.title}.docx`);
    })
    .post("/", requirePerm("isms:write"), zValidator("json", MaturityInput), async (c) => {
      const { companyId: requested, scores, ...input } = c.req.valid("json");
      checkFw(input.framework);
      const companyId = targetCompany(c, requested, "isms:write");
      const [r] = await db
        .insert(maturityAssessments)
        .values({ ...input, companyId, scores: cleanScores(input.framework, scores), createdById: currentUser(c).id })
        .returning();
      await audit(db, { c, user: currentUser(c), action: "maturity.created", entityType: "maturity_assessment", entityId: r!.id, details: { title: r!.title, framework: r!.framework } });
      return c.json(await one(c, r!.id), 201);
    })
    .patch("/:id", requirePerm("isms:write"), zValidator("json", MaturityPatch), async (c) => {
      const id = c.req.param("id");
      const cur = await one(c, id);
      const { scores, ...rest } = c.req.valid("json");
      const input: Partial<Row> = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
      if (scores !== undefined) input.scores = cleanScores(cur.framework, scores);
      await db.update(maturityAssessments).set({ ...input, updatedAt: new Date() }).where(eq(maturityAssessments.id, id));
      await audit(db, { c, user: currentUser(c), action: "maturity.updated", entityType: "maturity_assessment", entityId: id, details: { ...rest, scores: scores?.length } });
      return c.json(await one(c, id));
    })
    .delete("/:id", requirePerm("isms:write"), async (c) => {
      const id = c.req.param("id");
      const cur = await one(c, id);
      await db.delete(maturityAssessments).where(eq(maturityAssessments.id, id));
      await audit(db, { c, user: currentUser(c), action: "maturity.deleted", entityType: "maturity_assessment", entityId: id, details: { title: cur.title } });
      return c.body(null, 204);
    });
}

/** Poslední hodnocení každé společnosti a rámce (pro souhrny jinde – zpráva pro vedení, konzultant). */
export async function latestMaturity(db: Db, companyIds: string[]): Promise<MaturityDto[]> {
  if (!companyIds.length) return [];
  const rows = await db.select().from(maturityAssessments).where(inArray(maturityAssessments.companyId, companyIds)).orderBy(asc(maturityAssessments.companyId), desc(maturityAssessments.assessedOn), desc(maturityAssessments.createdAt));
  const seen = new Set<string>();
  const out: MaturityDto[] = [];
  for (const r of rows) {
    const k = `${r.companyId}|${r.framework}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(dto(r, null));
  }
  return out;
}
