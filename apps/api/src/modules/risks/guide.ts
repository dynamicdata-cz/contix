/* ============================================================
 * Průvodce řízením rizik (v1.181, ADR-268): kde organizace je a co udělat dál. Každý krok má stav z dat,
 * počet zbývajících položek a odkaz na místo, kde se dělá. Nic se neukládá – stav se počítá při načtení.
 * ============================================================ */
import { riskScore, type RiskGuideDto, type RiskGuideStep } from "@contix/shared";
import { and, eq, inArray, ne } from "drizzle-orm";
import { settingsFor } from "../../auth/scope";
import type { Db } from "../../db/client";
import { assets, riskKris, riskScenarioProposals, risks } from "../../db/schema";
import { capabilityDtos, measureCompany } from "./scenarios";

export async function riskGuide(db: Db, companyId: string): Promise<RiskGuideDto> {
  const policy = (await settingsFor(db, null, companyId)).riskPolicy;
  const [prim, open, props, caps] = await Promise.all([
    db
      .select({ c: assets.confidentiality, i: assets.integrity, a: assets.availability })
      .from(assets)
      .where(and(eq(assets.companyId, companyId), eq(assets.assetClass, "primary"), inArray(assets.lifecycleStatus, ["planned", "active", "maintenance"]))),
    db.select().from(risks).where(and(eq(risks.companyId, companyId), ne(risks.status, "closed"))),
    db.select({ status: riskScenarioProposals.status }).from(riskScenarioProposals).where(eq(riskScenarioProposals.companyId, companyId)),
    measureCompany(db, companyId).then((m) => capabilityDtos(db, companyId, m)),
  ]);
  const lvl = new Map(open.map((r) => [r.id, riskScore(policy, r, r.scaleLevels).level]));
  const serious = open.filter((r) => lvl.get(r.id) === "high" || lvl.get(r.id) === "critical");
  const withKri = serious.length ? new Set((await db.selectDistinct({ id: riskKris.riskId }).from(riskKris).where(inArray(riskKris.riskId, serious.map((r) => r.id)))).map((x) => x.id)) : new Set<string>();
  const ops = open.filter((r) => r.tier === "operational");
  const step = (key: RiskGuideStep["key"], done: boolean, left: number, total: number, path: string): RiskGuideStep => ({ key, status: done ? "done" : "todo", left, total, path });
  const unknownCaps = caps.filter((c) => c.status === "unknown").length;
  const undecided = props.filter((p) => p.status === "proposed").length;
  const strategic = open.filter((r) => r.tier === "strategic").length;
  const unlinked = open.filter((r) => r.tier !== "strategic" && !r.parentId).length;
  const noCia = prim.filter((a) => a.c == null || a.i == null || a.a == null).length;
  const noOwner = open.filter((r) => !r.ownerPositionId).length;
  const unassessed = ops.filter((r) => lvl.get(r.id) == null).length;
  const untreated = serious.filter((r) => !r.treatment).length;
  const noKri = serious.filter((r) => !withKri.has(r.id)).length;
  const steps: RiskGuideStep[] = [
    // bez primárních aktiv nejde nic dalšího – krok je hotový, až nějaká jsou a všechna mají C/I/A
    step("assets", prim.length > 0 && noCia === 0, prim.length ? noCia : 0, prim.length, "/assets"),
    step("capabilities", unknownCaps === 0, unknownCaps, caps.length, "/risks/scenarios?tab=capabilities"),
    step("scenarios", props.length > 0 && undecided === 0, undecided, props.length, "/risks/scenarios"),
    step("model", strategic > 0 && unlinked === 0, unlinked, open.length, "/risks/model"),
    step("owners", open.length > 0 && noOwner === 0, noOwner, open.length, "/risks"),
    step("assess", ops.length > 0 && unassessed === 0, unassessed, ops.length, "/risks"),
    step("treat", untreated === 0, untreated, serious.length, "/risks/plan"),
    step("kri", noKri === 0, noKri, serious.length, "/risks"),
    step("report", strategic > 0, 0, strategic, "/risks/hierarchy"),
  ];
  const next = steps.find((s) => s.status === "todo")?.key ?? null;
  return { steps, next, done: steps.filter((s) => s.status === "done").length };
}

