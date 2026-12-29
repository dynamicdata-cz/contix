import {
  InspectionFinishInput,
  InspectionInput,
  InspectionItemPatch,
  inspectRequirement,
  inspectionCode,
  profileOf,
  requirementById,
  sampleRequirements,
  summarizeInspection,
  type FrameworkId,
  type InspectionAuto,
  type InspectionDto,
  type InspectionItemDto,
  type InspectionListItem,
  type InspectionVerdict,
} from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { and, desc, eq, inArray } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { currentUser, hasPerm, requireModule, requirePerm } from "../../auth/middleware";
import { assertScope, inScope, settingsFor, targetCompany } from "../../auth/scope";
import { audit, type AppEnv } from "../../auth/service";
import type { Db } from "../../db/client";
import { evidence, evidenceControls, evidenceRequirements, inspections, tasks, users } from "../../db/schema";
import { computeCoverage } from "../coverage/routes";
import { html as h, printPage } from "../documents/render";

/* ============================================================
 * Zkušební kontrola (v1.232, ADR-304) – /api/inspections. Výběr požadavků a automatická zjištění se uloží
 * při založení (stav k danému dni, jako u skutečné kontroly); podklady k odpovědi se načítají aktuálně.
 * ============================================================ */

type Ctx = Context<AppEnv>;
type Row = typeof inspections.$inferSelect;
type Item = Row["items"][number];

const today = () => new Date().toISOString().slice(0, 10);

export function inspectionRoutes(db: Db) {
  async function row(c: Ctx, id: string) {
    const [r] = await db.select().from(inspections).where(eq(inspections.id, id));
    if (!r) throw new HTTPException(404, { message: "Zkušební kontrola nenalezena" });
    assertScope(c, r.companyId, "Zkušební kontrola nenalezena");
    return r;
  }

  /** Důkazy k požadavkům: přímo k požadavku a přes navázaná opatření. */
  async function evidenceFor(companyId: string, reqIds: string[], controlIds: string[]) {
    if (!reqIds.length && !controlIds.length) return { byReq: new Map<string, string[]>(), byCtl: new Map<string, string[]>(), items: new Map<string, { id: string; title: string; validUntil: string | null }>() };
    const [direct, viaCtl] = await Promise.all([
      reqIds.length
        ? db.select({ id: evidence.id, title: evidence.title, validUntil: evidence.validUntil, req: evidenceRequirements.requirementId }).from(evidenceRequirements).innerJoin(evidence, eq(evidence.id, evidenceRequirements.evidenceId)).where(and(eq(evidence.companyId, companyId), inArray(evidenceRequirements.requirementId, reqIds)))
        : Promise.resolve([]),
      controlIds.length
        ? db.select({ id: evidence.id, title: evidence.title, validUntil: evidence.validUntil, ctl: evidenceControls.controlId }).from(evidenceControls).innerJoin(evidence, eq(evidence.id, evidenceControls.evidenceId)).where(and(eq(evidence.companyId, companyId), inArray(evidenceControls.controlId, controlIds)))
        : Promise.resolve([]),
    ]);
    const items = new Map<string, { id: string; title: string; validUntil: string | null }>();
    const byReq = new Map<string, string[]>();
    const byCtl = new Map<string, string[]>();
    for (const e of direct) {
      items.set(e.id, { id: e.id, title: e.title, validUntil: e.validUntil });
      byReq.set(e.req, [...(byReq.get(e.req) ?? []), e.id]);
    }
    for (const e of viaCtl) {
      items.set(e.id, { id: e.id, title: e.title, validUntil: e.validUntil });
      byCtl.set(e.ctl, [...(byCtl.get(e.ctl) ?? []), e.id]);
    }
    return { byReq, byCtl, items };
  }

  async function dto(c: Ctx, r: Row, withItems = true): Promise<InspectionDto> {
    const userIds = [...new Set([r.createdById, ...r.items.map((i) => i.answeredById)].filter((x): x is string => !!x))];
    const names = new Map((userIds.length ? await db.select({ id: users.id, n: users.displayName }).from(users).where(inArray(users.id, userIds)) : []).map((u) => [u.id, u.n]));
    let items: InspectionItemDto[] = [];
    if (withItems) {
      const cov = await computeCoverage(db, r.companyId, r.framework as FrameworkId, hasPerm(c, "policies:read"));
      const covById = new Map(cov.rows.map((x) => [x.id, x]));
      const reqIds = r.items.map((i) => i.requirementId);
      const ctlIds = [...new Set(reqIds.flatMap((id) => covById.get(id)?.controls.map((x) => x.id) ?? []))];
      const ev = await evidenceFor(r.companyId, reqIds, ctlIds);
      items = r.items.map((i) => {
        const req = requirementById(i.requirementId);
        const cr = covById.get(i.requirementId);
        const evIds = new Set([...(ev.byReq.get(i.requirementId) ?? []), ...(cr?.controls ?? []).flatMap((x) => ev.byCtl.get(x.id) ?? [])]);
        return {
          id: i.id,
          order: i.order,
          requirementId: i.requirementId,
          ref: req?.ref ?? i.requirementId,
          section: req?.section ?? "",
          sectionTitle: cr?.sectionTitle ?? "",
          text: req?.text ?? "",
          auto: i.auto as InspectionAuto,
          verdict: (i.verdict as InspectionVerdict | null) ?? null,
          answer: i.answer,
          answeredByName: i.answeredById ? (names.get(i.answeredById) ?? null) : null,
          answeredAt: i.answeredAt,
          controls: (cr?.controls ?? []).map((x) => ({ id: x.id, code: x.code, name: x.name })),
          documents: (cr?.docs ?? []).map((d) => ({ id: d.id, code: d.code, title: d.title, status: d.status })),
          evidence: [...evIds].map((id) => ev.items.get(id)!).filter(Boolean),
        };
      });
    }
    return {
      id: r.id,
      code: inspectionCode(r.seq),
      companyId: r.companyId,
      title: r.title,
      framework: r.framework as FrameworkId,
      focus: r.focus as "all" | "weak",
      status: r.status as "running" | "done",
      seed: r.seed,
      note: r.note,
      createdAt: r.createdAt.toISOString(),
      createdByName: r.createdById ? (names.get(r.createdById) ?? null) : null,
      finishedAt: r.finishedAt?.toISOString() ?? null,
      summary: summarizeInspection(r.items.map((i) => ({ auto: i.auto as InspectionAuto, verdict: (i.verdict as InspectionVerdict | null) ?? null }))),
      items,
    };
  }

  return new Hono<AppEnv>()
    .use("*", requireModule(db, "controls"))
    .get("/", requirePerm("controls:read"), async (c) => {
      const rows = await db.select().from(inspections).where(inScope(c, inspections.companyId)).orderBy(desc(inspections.createdAt)).limit(200);
      const out: InspectionListItem[] = [];
      for (const r of rows) {
        const { items: _i, ...rest } = await dto(c, r, false);
        out.push(rest);
      }
      return c.json(out);
    })
    .post("/", requirePerm("controls:write"), zValidator("json", InspectionInput), async (c) => {
      const input = c.req.valid("json");
      const companyId = targetCompany(c, input.companyId, "controls:write");
      const s = await settingsFor(db, null, companyId);
      const framework = profileOf(s).defaultFramework as FrameworkId;
      const cov = await computeCoverage(db, companyId, framework, hasPerm(c, "policies:read"));
      const seed = Math.floor(Math.random() * 2 ** 31);
      const picked = sampleRequirements(cov.rows, input.sampleSize, seed, input.focus);
      if (!picked.length) throw new HTTPException(400, { message: "Rámec nemá žádné použitelné požadavky k výběru." });
      const covById = new Map(cov.rows.map((x) => [x.id, x]));
      const ctlIds = [...new Set(picked.flatMap((id) => covById.get(id)!.controls.map((x) => x.id)))];
      const ev = await evidenceFor(companyId, picked, ctlIds);
      const day = today();
      const items: Item[] = picked.map((id, order) => {
        const cr = covById.get(id)!;
        const evIds = new Set([...(ev.byReq.get(id) ?? []), ...cr.controls.flatMap((x) => ev.byCtl.get(x.id) ?? [])]);
        return { id: crypto.randomUUID(), order, requirementId: id, auto: inspectRequirement(cr, [...evIds].map((e) => ev.items.get(e)!), day), verdict: null, answer: "", answeredById: null, answeredAt: null };
      });
      const [r] = await db
        .insert(inspections)
        .values({ companyId, title: input.title?.trim() || "Zkušební kontrola", framework, focus: input.focus, seed, items, createdById: currentUser(c).id })
        .returning();
      await audit(db, { c, user: currentUser(c), action: "inspection.created", entityType: "inspection", entityId: r!.id, details: { framework, sampleSize: items.length, focus: input.focus } });
      return c.json(await dto(c, r!), 201);
    })
    .get("/:id", requirePerm("controls:read"), async (c) => c.json(await dto(c, await row(c, c.req.param("id")))))
    .patch("/:id/items/:itemId", requirePerm("controls:write"), zValidator("json", InspectionItemPatch), async (c) => {
      const r = await row(c, c.req.param("id"));
      if (r.status !== "running") throw new HTTPException(409, { message: "Ukončenou zkušební kontrolu už nelze měnit." });
      const p = c.req.valid("json");
      const idx = r.items.findIndex((i) => i.id === c.req.param("itemId"));
      if (idx < 0) throw new HTTPException(404, { message: "Položka kontroly nenalezena" });
      const cur = r.items[idx]!;
      const next: Item = { ...cur, ...(p.verdict !== undefined ? { verdict: p.verdict } : {}), ...(p.answer !== undefined ? { answer: p.answer } : {}), answeredById: currentUser(c).id, answeredAt: new Date().toISOString() };
      const items = r.items.map((i, k) => (k === idx ? next : i));
      await db.update(inspections).set({ items, updatedAt: new Date() }).where(eq(inspections.id, r.id));
      return c.json(await dto(c, { ...r, items }));
    })
    .post("/:id/finish", requirePerm("controls:write"), zValidator("json", InspectionFinishInput), async (c) => {
      const r = await row(c, c.req.param("id"));
      if (r.status !== "running") throw new HTTPException(409, { message: "Zkušební kontrola už je ukončená." });
      const { createTasks, note } = c.req.valid("json");
      // nerozhodnuté položky převezmou automatické zjištění
      const items = r.items.map((i) => ({ ...i, verdict: i.verdict ?? (i.auto as InspectionAuto).verdict }));
      const now = new Date();
      await db.update(inspections).set({ items, status: "done", note: note ?? null, finishedAt: now, updatedAt: now }).where(eq(inspections.id, r.id));
      let created = 0;
      if (createTasks) {
        const bad = items.filter((i) => i.verdict === "not_fulfilled" || i.verdict === "not_evidenced");
        for (const i of bad) {
          const req = requirementById(i.requirementId);
          await db.insert(tasks).values({
            companyId: r.companyId,
            title: `Zkušební kontrola ${inspectionCode(r.seq)}: doložit ${req?.ref ?? i.requirementId}`.slice(0, 300),
            description: `${req?.text ?? ""}\n\nZjištění: ${i.verdict === "not_evidenced" ? "nedoloženo" : "nesplněno"}.${i.answer ? `\nPoznámka: ${i.answer}` : ""}`.slice(0, 4000),
            sourceKind: "inspection",
            sourceId: r.id,
            priority: "high",
            status: "open",
            createdById: currentUser(c).id,
          });
          created++;
        }
      }
      await audit(db, { c, user: currentUser(c), action: "inspection.finished", entityType: "inspection", entityId: r.id, details: { tasks: created, summary: summarizeInspection(items.map((i) => ({ auto: i.auto as InspectionAuto, verdict: i.verdict as InspectionVerdict }))) } });
      return c.json({ ...(await dto(c, (await row(c, r.id)))), tasksCreated: created });
    })
    .delete("/:id", requirePerm("controls:write"), async (c) => {
      const r = await row(c, c.req.param("id"));
      await db.delete(inspections).where(eq(inspections.id, r.id));
      await audit(db, { c, user: currentUser(c), action: "inspection.deleted", entityType: "inspection", entityId: r.id, details: { code: inspectionCode(r.seq) } });
      return c.body(null, 204);
    })
    /** Protokol k tisku (HTML). */
    .get("/:id/protocol.html", requirePerm("controls:read"), async (c) => {
      const d = await dto(c, await row(c, c.req.param("id")));
      const V: Record<InspectionVerdict, string> = { fulfilled: "Splněno", partial: "Částečně splněno", not_fulfilled: "Nesplněno", not_evidenced: "Nedoloženo" };
      const R: Record<string, string> = {
        no_control: "Není navázané žádné opatření.",
        no_document: "Ustanovení nepokrývá žádný dokument.",
        draft_document: "Dokument je jen v návrhu, není schválený.",
        not_compliant: "Opatření je hodnoceno jako nesplňující.",
        partial_compliance: "Opatření plní požadavek jen částečně.",
        not_assessed: "Míra shody opatření není posouzena.",
        no_evidence: "Chybí důkaz o provádění.",
        evidence_expired: "Důkazy mají prošlou platnost.",
        serious_findings: "K opatření je otevřený závažný nález.",
        ai_missing: "Hodnocení dokumentace: požadavek v dokumentech chybí.",
        ai_partial: "Hodnocení dokumentace: pokryto jen částečně.",
        ok_controls: "Opatření je zavedené a splňuje požadavek.",
        ok_documents: "Platná dokumentace je k dispozici.",
        ok_evidence: "Platný důkaz je k dispozici.",
      };
      const rows = d.items
        .map((i) => {
          const v = i.verdict ?? i.auto.verdict;
          return `<tr><td>${i.order + 1}</td><td><b>${h.esc(i.ref)}</b><br>${h.esc(i.text)}</td><td>${h.esc(V[v])}${i.verdict && i.verdict !== i.auto.verdict ? `<br><small>(návrh CONTIX: ${h.esc(V[i.auto.verdict])})</small>` : ""}</td><td>${i.auto.reasons.map((x) => h.esc(R[x] ?? x)).join("<br>")}${i.answer ? `<br><i>Předloženo: ${h.esc(i.answer)}</i>` : ""}</td></tr>`;
        })
        .join("");
      const s = d.summary;
      const body = `<h1>Protokol o zkušební kontrole ${h.esc(d.code)}</h1>
<p>${h.esc(d.title)} · rámec ${h.esc(d.framework)} · založeno ${h.esc(d.createdAt.slice(0, 10))}${d.createdByName ? ` (${h.esc(d.createdByName)})` : ""}${d.finishedAt ? ` · ukončeno ${h.esc(d.finishedAt.slice(0, 10))}` : " · probíhá"}</p>
<p>Prověřeno ${s.total} požadavků: splněno ${s.byVerdict.fulfilled}, částečně ${s.byVerdict.partial}, nesplněno ${s.byVerdict.not_fulfilled}, nedoloženo ${s.byVerdict.not_evidenced}. Skóre ${s.score ?? "—"} %.</p>
${d.note ? `<p><b>Závěr:</b> ${h.esc(d.note)}</p>` : ""}
<table><thead><tr><th>#</th><th>Požadavek</th><th>Zjištění</th><th>Odůvodnění</th></tr></thead><tbody>${rows}</tbody></table>
<p><small>Zkušební kontrola je interní nácvik; nenahrazuje kontrolu NÚKIB ani audit. Výběr požadavků je náhodný (semínko ${d.seed}).</small></p>`;
      return c.html(printPage(`Protokol ${d.code}`, body));
    });
}

