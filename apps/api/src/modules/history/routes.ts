import {
  complianceRate,
  countKinds,
  diffState,
  keepSnapshotDay,
  profileOf,
  riskScore,
  type FrameworkId,
  type StateDocument,
  type StateSnapshotData,
  type TimeMachineDto,
} from "@contix/shared";
import { zValidator } from "@hono/zod-validator";
import { and, asc, desc, eq, inArray, lte, sql } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { hasPerm, requirePerm } from "../../auth/middleware";
import { getCompanies, settingsFor } from "../../auth/scope";
import { getSettings, type AppEnv } from "../../auth/service";
import type { Db } from "../../db/client";
import { controls, policies, policyVersions, risks, stateSnapshots } from "../../db/schema";
import { loadRequirementRows } from "../controls/routes";

/* ============================================================
 * Stroj času (v1.233, ADR-305) – /api/history. Denní snímek stavu (rizika, opatření, SoA hlavního rámce)
 * plánovačem; dokumenty z historie verzí. Pohled k datu porovná snímek s dneškem.
 * ============================================================ */

type Ctx = Context<AppEnv>;
const dayOf = (d: Date) => d.toISOString().slice(0, 10);

/** Stav společnosti teď (to, co se ukládá do snímku). */
export async function currentState(db: Db, companyId: string): Promise<StateSnapshotData> {
  const s = await settingsFor(db, null, companyId);
  const mods = (await getSettings(db)).enabledModules as string[];
  const fw = mods.includes("controls") ? (profileOf(s).defaultFramework as FrameworkId) : null;
  const pol = s.riskPolicy;
  const [rk, ct, reqs] = await Promise.all([
    mods.includes("risks") ? db.select().from(risks).where(eq(risks.companyId, companyId)).orderBy(asc(risks.code), asc(risks.name)).limit(2000) : Promise.resolve([]),
    mods.includes("controls")
      ? db.select({ id: controls.id, code: controls.code, name: controls.name, status: controls.status, effectiveness: controls.effectiveness }).from(controls).where(eq(controls.companyId, companyId)).orderBy(asc(controls.code), asc(controls.name)).limit(3000)
      : Promise.resolve([]),
    fw ? loadRequirementRows(db, companyId, fw) : Promise.resolve([]),
  ]);
  return {
    framework: fw,
    risks: rk.map((r) => {
      const cur = riskScore(pol, r, r.scaleLevels);
      const res = riskScore(pol, { impact: r.residualImpact, likelihood: r.residualLikelihood, threatLevel: r.residualThreatLevel, vulnLevel: r.residualVulnLevel }, r.scaleLevels);
      return { id: r.id, code: r.code, name: r.name, status: r.status, score: cur.score, level: cur.level, residualScore: res.score, residualLevel: res.level, treatment: r.treatment };
    }),
    controls: ct.map((x) => ({ ...x, status: x.status as string, effectiveness: x.effectiveness as string })),
    requirements: reqs.map((r) => ({ id: r.id, ref: r.ref, applicable: r.applicable, compliance: r.compliance })),
  };
}

export async function takeStateSnapshot(db: Db, companyId: string, now = new Date()) {
  const data = await currentState(db, companyId);
  const day = dayOf(now);
  await db.insert(stateSnapshots).values({ companyId, day, data }).onConflictDoUpdate({ target: [stateSnapshots.companyId, stateSnapshots.day], set: { data, takenAt: now } });
  return day;
}

/** Plánovač: dnešní snímek aktivním společnostem, které ho ještě nemají; úklid podle retence. */
export async function processStateSnapshots(db: Db, now = new Date()): Promise<string[]> {
  const errors: string[] = [];
  const day = dayOf(now);
  const have = new Set((await db.select({ id: stateSnapshots.companyId }).from(stateSnapshots).where(eq(stateSnapshots.day, day))).map((r) => r.id));
  for (const co of (await getCompanies(db)).filter((x) => x.active && !have.has(x.id))) {
    try {
      await takeStateSnapshot(db, co.id, now);
    } catch (e) {
      errors.push(`${co.name}: ${(e as Error).message}`);
    }
  }
  const old = await db
    .select({ id: stateSnapshots.id, day: stateSnapshots.day })
    .from(stateSnapshots)
    .where(lte(stateSnapshots.day, dayOf(new Date(now.getTime() - 400 * 86_400_000))));
  const drop = old.filter((r) => !keepSnapshotDay(r.day, day)).map((r) => r.id);
  for (let i = 0; i < drop.length; i += 500) await db.delete(stateSnapshots).where(inArray(stateSnapshots.id, drop.slice(i, i + 500)));
  return errors;
}

/** Platná verze dokumentů k dni (schválená do konce dne, účinná od ≤ den; poslední taková). */
async function documentsAt(db: Db, companyId: string, day: string | null): Promise<Map<string, StateDocument>> {
  const rows = await db
    .select({ id: policies.id, code: policies.code, title: policies.title, version: policyVersions.version, effectiveFrom: policyVersions.effectiveFrom, approvedAt: policyVersions.approvedAt, status: policyVersions.status })
    .from(policyVersions)
    .innerJoin(policies, eq(policies.id, policyVersions.policyId))
    .where(and(eq(policies.companyId, companyId), inArray(policyVersions.status, ["approved", "superseded"]), sql`${policyVersions.approvedAt} is not null`))
    .orderBy(desc(policyVersions.approvedAt));
  const out = new Map<string, StateDocument>();
  for (const r of rows) {
    if (out.has(r.id)) continue;
    if (day) {
      if (dayOf(r.approvedAt!) > day) continue;
      if (r.effectiveFrom && r.effectiveFrom > day) continue;
    } else if (r.status !== "approved") continue;
    out.set(r.id, { id: r.id, code: r.code, title: r.title, version: r.version, effectiveFrom: r.effectiveFrom, approvedAt: r.approvedAt!.toISOString() });
  }
  return out;
}

export function historyRoutes(db: Db) {
  return new Hono<AppEnv>().get(
    "/",
    requirePerm("controls:read", "risks:read", "policies:read"),
    zValidator("query", z.object({ date: z.string().date() })),
    async (c) => {
      const { date } = c.req.valid("query");
      const s = c.get("auth")!.scope;
      const companyId = s.active ?? (s.ids.includes(s.home) ? s.home : s.ids[0]);
      if (!companyId) throw new HTTPException(400, { message: "Vyberte společnost." });
      if (date > dayOf(new Date())) throw new HTTPException(400, { message: "Datum nesmí být v budoucnosti." });
      const [snap] = await db.select().from(stateSnapshots).where(and(eq(stateSnapshots.companyId, companyId), lte(stateSnapshots.day, date))).orderBy(desc(stateSnapshots.day)).limit(1);
      const [first] = await db.select({ day: stateSnapshots.day }).from(stateSnapshots).where(eq(stateSnapshots.companyId, companyId)).orderBy(asc(stateSnapshots.day)).limit(1);
      const now = await currentState(db, companyId);
      const then = snap?.data ?? null;
      const canR = hasPerm(c, "risks:read");
      const canC = hasPerm(c, "controls:read");
      const canP = hasPerm(c, "policies:read");
      const risksD = canR && then ? diffState(then.risks, now.risks, ["status", "score", "level", "residualScore", "residualLevel", "treatment", "name"]) : [];
      const ctlD = canC && then ? diffState(then.controls, now.controls, ["status", "effectiveness", "name"]) : [];
      const reqD = canC && then && then.framework === now.framework ? diffState(then.requirements, now.requirements, ["applicable", "compliance"]) : [];
      let docs: TimeMachineDto["documents"] = [];
      if (canP) {
        const [a, b] = await Promise.all([documentsAt(db, companyId, date), documentsAt(db, companyId, null)]);
        const ids = new Set([...a.keys(), ...b.keys()]);
        docs = [...ids]
          .map((id) => {
            const t = a.get(id) ?? null;
            const n = b.get(id) ?? null;
            return { then: t, now: n, kind: (!t ? "added" : !n ? "removed" : t.version !== n.version ? "changed" : "same") as TimeMachineDto["documents"][number]["kind"] };
          })
          .sort((x, y) => (x.then?.code ?? x.now?.code ?? "").localeCompare(y.then?.code ?? y.now?.code ?? "", "cs", { numeric: true }));
      }
      const out: TimeMachineDto = {
        date,
        snapshotDay: snap?.day ?? null,
        firstSnapshotDay: first?.day ?? null,
        framework: now.framework,
        risks: risksD,
        controls: ctlD,
        requirements: reqD,
        documents: docs,
        summary: {
          risks: countKinds(risksD),
          controls: countKinds(ctlD),
          requirements: countKinds(reqD),
          documents: countKinds(docs),
          complianceThen: canC && then ? complianceRate(then.requirements) : null,
          complianceNow: canC ? complianceRate(now.requirements) : null,
        },
      };
      return c.json(out);
    },
  );
}
