import {
  evaluateHardening,
  FINDING_PLAN_DUE_DAYS,
  HARDENING_BY_ID,
  HARDENING_PROFILES,
  hardeningAdviceRequest,
  hardeningForProfile,
  hardeningInContext,
  hostRole,
  parseHardeningAdvice,
  type HardeningAdviceDto,
  type HardeningAdviceView,
  type HardeningProfile,
  type HostDetailDto,
  type Translate,
} from "@contix/shared";
import { and, eq, inArray } from "drizzle-orm";
import type { Config } from "../../config";
import type { Db } from "../../db/client";
import { appSettings, assets, hostFindings, tasks } from "../../db/schema";
import { clientFor, getAiSettings } from "../ai/service";
import type { FetchLike } from "../discovery/connectors/wazuh";
import { orgSnapshot } from "../org/hierarchy";
import { AiUnavailable } from "../sectests/ai";
import { technicalAssignee } from "../sectests/tasks";

/* ============================================================
 * AI komentář hardeningu serveru (v1.194, ADR-281): pořadí oprav a poznámky k roli serveru.
 * Do modelu jde jen `hardeningAdviceRequest` (bez názvu serveru, IP, zjištěných hodnot a názvu zóny).
 * Uloží se za server a jazyk (poslední rozbor); úkoly z kroků jen na pokyn uživatele.
 * ============================================================ */

const SYSTEM = [
  "Jsi zkušený správce serverů a bezpečnostní architekt. Okomentuj nesplněné kontroly hardeningu jednoho serveru podle jeho role.",
  "Zohledni roli serveru (řadič domény, webový server, databáze…), bezpečnostní zónu, dostupnost z internetu a kritičnost: u řadiče domény mají přednost účty, krádež hesel a protokoly ověřování, u serveru dostupného z internetu vzdálený přístup a síťová expozice.",
  "Seskup kontroly, které vyřeší jedna změna (stejná zásada skupiny, stejný konfigurační soubor), a seřaď kroky od nejdůležitějšího. Upozorni, když by oprava mohla pro danou roli něco rozbít (např. vypnutí NTLM nebo podepisování SMB u starších klientů) a co ověřit předem.",
  "Kontroly odkazuj jen zkratkami K1, K2… (pole refs). Nepoužívej jiné názvy serverů a nevymýšlej hodnoty, které nejsou v zadání. Nepiš návod na zneužití. Náročnost: low / medium / high.",
  "Odpověz POUZE jedním objektem JSON:",
  '{"summary": "2–4 věty – stav serveru vzhledem k jeho roli", "roleNotes": ["poznámka k roli serveru"], "steps": [{"title": "co udělat", "refs": ["K1", "K3"], "why": "proč právě teď, co to vyřeší a na co si dát pozor", "effort": "low"}], "caveats": "co ověřit před nasazením"}',
].join("\n");

const key = (hostId: string, locale: string) => `hardening.advice.${hostId}.${locale}`;

export const parseProfile = (p: unknown): HardeningProfile => ((HARDENING_PROFILES as readonly string[]).includes(String(p)) ? (p as HardeningProfile) : "all");

export async function lastHardeningAdvice(db: Db, hostId: string, locale: string): Promise<HardeningAdviceDto | null> {
  const [r] = await db.select().from(appSettings).where(eq(appSettings.key, key(hostId, locale)));
  return (r?.value as HardeningAdviceDto | undefined) ?? null;
}

async function save(db: Db, dto: HardeningAdviceDto) {
  await db
    .insert(appSettings)
    .values({ key: key(dto.hostId, dto.locale), value: dto })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: dto, updatedAt: new Date() } });
}

/** Výsledky hardeningu serveru pro profil a kontext (stejně jako v detailu serveru). */
function evaluate(d: HostDetailDto, profile: HardeningProfile) {
  const all = evaluateHardening(d.data);
  const h = hardeningForProfile(all, profile, d.data.host.os);
  const kev = Object.fromEntries(Object.entries(d.attackIntel ?? {}).map(([c, v]) => [c, { ransomware: v.ransomware }]));
  const ctx = { zoneKind: d.context?.zoneKind ?? null, internetFacing: !!d.context?.internetFacing, criticality: d.context?.criticality ?? null, role: hostRole(d.data), kev };
  return { h, ctx, cx: hardeningInContext(h.results, ctx) };
}

export async function buildHardeningAdvice(db: Db, config: Config, d: HostDetailDto, profile: HardeningProfile, t: Translate, fetchImpl?: FetchLike): Promise<HardeningAdviceDto> {
  const s = await getAiSettings(db);
  if (!s.enabled) throw new AiUnavailable("AI asistent není zapnutý.");
  const { h, ctx, cx } = evaluate(d, profile);
  const req = hardeningAdviceRequest(d.data, h.results, cx, ctx, profile, h.score);
  if (!req.considered) throw new AiUnavailable("Server nemá žádné nesplněné kontroly – není co komentovat.");
  const lang = t.locale === "cs" ? "Texty v JSON piš česky." : `Write the JSON texts in the user's language (${t.locale}).`;
  const t0 = Date.now();
  const r = await clientFor(s, config, fetchImpl, "analysis").chat([
    { role: "system", content: [SYSTEM, lang, s.instructions ? `Pokyny organizace: ${s.instructions}` : ""].filter(Boolean).join("\n") },
    { role: "user", content: `Server v evidenci organizace:\n${req.text}` },
  ]);
  const parsed = parseHardeningAdvice(r.text, req.refs);
  const dto: HardeningAdviceDto = {
    hostId: d.id,
    generatedAt: new Date().toISOString(),
    model: (r.model ?? s.model).slice(0, 200),
    locale: t.locale,
    profile,
    failed: h.results.filter((x) => x.status === "fail").map((x) => x.id),
    ...parsed,
    durationMs: Date.now() - t0,
  };
  await save(db, dto);
  return dto;
}

/** Rozbor s aktuálním stavem: u kroku úkol a kolik jeho kontrol je stále nesplněných; nové nesplněné kontroly. */
export async function adviceView(db: Db, d: HostDetailDto, a: HardeningAdviceDto): Promise<HardeningAdviceView> {
  const failedNow = new Set(evaluateHardening(d.data).results.filter((x) => x.status === "fail").map((x) => x.id));
  const ids = a.steps.map((s) => s.taskId).filter((x): x is string => !!x);
  const ts = ids.length ? await db.select({ id: tasks.id, seq: tasks.seq, status: tasks.status }).from(tasks).where(inArray(tasks.id, ids)) : [];
  const tm = new Map(ts.map((x) => [x.id, { id: x.id, code: `#${x.seq}`, status: x.status }]));
  const known = new Set(a.failed);
  return {
    ...a,
    steps: a.steps.map((s) => ({ ...s, task: (s.taskId && tm.get(s.taskId)) || null, open: s.checks.filter((c) => failedNow.has(c)).length })),
    newFailed: [...failedNow].filter((c) => !known.has(c)),
  };
}

const SEV_PRIO = { high: "high", medium: "medium", low: "low" } as const;
const SEV_RANK = { high: 0, medium: 1, low: 2 } as const;

/** Úkoly z kroků rozboru (na pokyn): řešitel = technický garant aktiva serveru, termín podle náročnosti, priorita podle nejzávažnější kontroly. */
export async function createAdviceTasks(db: Db, d: HostDetailDto, a: HardeningAdviceDto, stepIdx: number[], userId: string, t: Translate, now = new Date()): Promise<{ created: number; skipped: number; taskIds: string[] }> {
  const existing = new Set((await db.select({ id: tasks.id }).from(tasks).where(inArray(tasks.id, a.steps.map((s) => s.taskId).filter((x): x is string => !!x).concat(["00000000-0000-0000-0000-000000000000"])))).map((r) => r.id));
  const [owners] = d.assetId ? await db.select({ id: assets.id, ownerUserId: assets.ownerUserId, technicalOwnerUserId: assets.technicalOwnerUserId, technicalDeputyUserId: assets.technicalDeputyUserId }).from(assets).where(eq(assets.id, d.assetId)) : [];
  const who = technicalAssignee(await orgSnapshot(db), owners ?? null, d.companyId);
  const day = (n: number) => new Date(now.getTime() + n * 86_400_000).toISOString().slice(0, 10);
  const res = { created: 0, skipped: 0, taskIds: [] as string[] };
  for (const i of [...new Set(stepIdx)].sort((x, y) => x - y)) {
    const st = a.steps[i];
    if (!st || (st.taskId && existing.has(st.taskId))) {
      res.skipped++;
      continue;
    }
    const checks = st.checks.map((c) => HARDENING_BY_ID.get(c)).filter((c): c is NonNullable<typeof c> => !!c);
    const worst = [...checks].sort((x, y) => SEV_RANK[x.sev] - SEV_RANK[y.sev])[0]?.sev ?? "medium";
    // krok s jednou kontrolou → úkol navázaný na nález hardeningu (pokud ho server má)
    let source: { sourceKind?: "host_finding"; sourceId?: string } = {};
    if (st.checks.length === 1) {
      const [f] = await db.select({ id: hostFindings.id }).from(hostFindings).where(and(eq(hostFindings.inventoryId, d.id), eq(hostFindings.code, "hardening"), eq(hostFindings.subject, st.checks[0]!)));
      if (f) source = { sourceKind: "host_finding", sourceId: f.id };
    }
    const description = [
      st.why,
      `${t("hd.ai.taskChecks")}:`,
      ...checks.map((c) => `- [${t(`hd.sev.${c.sev}`)}] ${t.lbl(c.title.cs)} – /discovery/hosts/${d.id}?tab=hardening&check=${c.id}`),
      t("hd.ai.taskHint"),
    ]
      .filter(Boolean)
      .join("\n");
    const [row] = await db
      .insert(tasks)
      .values({
        companyId: d.companyId,
        title: `${t("hd.ai.taskPrefix")} ${d.hostname}: ${st.title}`.slice(0, 500),
        description,
        ownerPositionId: who.positionId,
        assigneeUserId: who.userId ?? userId,
        dueDate: day(FINDING_PLAN_DUE_DAYS[st.effort ?? "medium"]),
        priority: SEV_PRIO[worst],
        status: "open",
        createdById: userId,
        ...source,
      })
      .returning({ id: tasks.id });
    st.taskId = row!.id;
    res.created++;
    res.taskIds.push(row!.id);
  }
  if (res.created) await save(db, a);
  return res;
}
