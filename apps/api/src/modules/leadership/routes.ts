import { LeadershipAckInput, plainItems, statementPeriod, type LeadershipStatementDto, type LeadershipStatementListItem, type PlainTone } from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { and, desc, eq } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { currentUser, requirePerm } from "../../auth/middleware";
import { assertScope, getCompanies } from "../../auth/scope";
import { audit, type AppEnv } from "../../auth/service";
import type { Db } from "../../db/client";
import { leadershipStatements, roles, userRoles } from "../../db/schema";
import { html as h, printPage } from "../documents/render";
import { tFor } from "../i18n/service";
import { managementReport } from "../reports/routes";

/* ============================================================
 * Měsíční prohlášení vedení (v1.234, ADR-306) – /api/leadership/statements. Jedno na společnost a měsíc:
 * zpráva pro vedení za posledních 30 dní v den vzniku (neměnná) a potvrzení seznámení statutárů.
 * ============================================================ */

type Ctx = Context<AppEnv>;
type Row = typeof leadershipStatements.$inferSelect;

const day = (d: Date) => d.toISOString().slice(0, 10);

/** Prohlášení společnosti za běžný měsíc – vznikne při prvním čtení nebo plánovačem. */
export async function ensureStatement(db: Db, companyId: string, now = new Date()): Promise<Row> {
  const period = statementPeriod(now);
  const [cur] = await db.select().from(leadershipStatements).where(and(eq(leadershipStatements.companyId, companyId), eq(leadershipStatements.period, period)));
  if (cur) return cur;
  const report = await managementReport(db, companyId, day(new Date(now.getTime() - 30 * 86_400_000)), day(now));
  const [row] = await db.insert(leadershipStatements).values({ companyId, period, report }).onConflictDoNothing().returning();
  if (row) return row;
  const [again] = await db.select().from(leadershipStatements).where(and(eq(leadershipStatements.companyId, companyId), eq(leadershipStatements.period, period)));
  return again!;
}

/** Plánovač: aktivním společnostem prohlášení za běžný měsíc. */
export async function processLeadershipStatements(db: Db, now = new Date()): Promise<string[]> {
  const errors: string[] = [];
  for (const co of (await getCompanies(db)).filter((x) => x.active)) {
    try {
      await ensureStatement(db, co.id, now);
    } catch (e) {
      errors.push(`${co.name}: ${(e as Error).message}`);
    }
  }
  return errors;
}

function tones(r: Row): Record<PlainTone, number> {
  const out: Record<PlainTone, number> = { ok: 0, warn: 0, bad: 0, none: 0 };
  for (const i of plainItems(r.report)) out[i.tone]++;
  return out;
}

function listItem(c: Ctx, r: Row): LeadershipStatementListItem {
  const me = currentUser(c).id;
  return { id: r.id, companyId: r.companyId, period: r.period, createdAt: r.createdAt.toISOString(), acks: r.acks, acknowledgedByMe: r.acks.some((a) => a.userId === me), tones: tones(r) };
}
const full = (c: Ctx, r: Row): LeadershipStatementDto => ({ ...listItem(c, r), report: r.report });

export function leadershipRoutes(db: Db) {
  const activeCompany = (c: Ctx) => {
    const s = c.get("auth")!.scope;
    const id = s.active ?? (s.ids.includes(s.home) ? s.home : s.ids[0]);
    if (!id) throw new HTTPException(400, { message: "Vyberte společnost." });
    return id;
  };
  async function row(c: Ctx, id: string) {
    const [r] = await db.select().from(leadershipStatements).where(eq(leadershipStatements.id, id));
    if (!r) throw new HTTPException(404, { message: "Prohlášení nenalezeno" });
    assertScope(c, r.companyId, "Prohlášení nenalezeno");
    return r;
  }
  return new Hono<AppEnv>()
    .get("/statements", requirePerm("isms:read", "risks:read", "controls:read"), async (c) => {
      const rows = await db.select().from(leadershipStatements).where(eq(leadershipStatements.companyId, activeCompany(c))).orderBy(desc(leadershipStatements.period)).limit(60);
      return c.json(rows.map((r) => listItem(c, r)));
    })
    .get("/statements/current", requirePerm("isms:read", "risks:read", "controls:read"), async (c) => c.json(full(c, await ensureStatement(db, activeCompany(c)))))
    .get("/statements/:id", requirePerm("isms:read", "risks:read", "controls:read"), async (c) => c.json(full(c, await row(c, c.req.param("id")))))
    .post("/statements/:id/ack", requirePerm("isms:read", "risks:read", "controls:read"), zValidator("json", LeadershipAckInput), async (c) => {
      const r = await row(c, c.req.param("id"));
      const u = currentUser(c);
      if (r.acks.some((a) => a.userId === u.id)) throw new HTTPException(409, { message: "Seznámení s tímto prohlášením už je potvrzené." });
      const roleRows = await db.select({ n: roles.name }).from(userRoles).innerJoin(roles, eq(roles.id, userRoles.roleId)).where(eq(userRoles.userId, u.id));
      const roleNames = [...new Set(roleRows.map((x) => x.n))];
      const acks = [...r.acks, { userId: u.id, name: u.displayName ?? u.email, roles: roleNames, at: new Date().toISOString(), note: c.req.valid("json").note?.trim() || null }];
      await db.update(leadershipStatements).set({ acks, updatedAt: new Date() }).where(eq(leadershipStatements.id, r.id));
      await audit(db, { c, user: u, action: "leadership.acknowledged", entityType: "leadership_statement", entityId: r.id, details: { period: r.period } });
      return c.json(full(c, { ...r, acks }));
    })
    /** Tisková podoba – důkaz o seznámení vedení. */
    .get("/statements/:id/print.html", requirePerm("isms:read", "risks:read", "controls:read"), async (c) => {
      const r = await row(c, c.req.param("id"));
      const t = await tFor(db, c);
      const items = plainItems(r.report)
        .map((i) => `<tr><td><b>${h.esc(t(`lead.${i.key}.title` as never))}</b></td><td>${h.esc(t(`lead.${i.key}.${i.state}` as never, i.params as never))}</td></tr>`)
        .join("");
      const acks = r.acks.length
        ? `<table><thead><tr><th>Jméno</th><th>Role</th><th>Potvrzeno</th><th>Poznámka</th></tr></thead><tbody>${r.acks
            .map((a) => `<tr><td>${h.esc(a.name)}</td><td>${h.esc(a.roles.join(", "))}</td><td>${h.esc(new Date(a.at).toLocaleString("cs-CZ"))}</td><td>${h.esc(a.note ?? "")}</td></tr>`)
            .join("")}</tbody></table>`
        : "<p>Zatím nikdo nepotvrdil seznámení.</p>";
      const body = `<h1>Měsíční prohlášení o stavu kybernetické bezpečnosti</h1>
<p>${h.esc(r.report.organizationName)} · období ${h.esc(r.period)} · stav ke dni ${h.esc(day(r.createdAt))} (zpráva pro vedení za posledních 30 dní)</p>
<h2>Stav srozumitelně</h2><table><tbody>${items}</tbody></table>
<h2>Seznámení vedení</h2>${acks}
<p><small>Potvrzením člen vedení stvrzuje, že se se stavem kybernetické bezpečnosti seznámil. Obsah prohlášení se po vzniku nemění.</small></p>`;
      return c.html(printPage(`Prohlášení vedení ${r.period}`, body));
    });
}

