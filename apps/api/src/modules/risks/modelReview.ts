/* ============================================================
 * Revize návrhu stromu rizik pomocí AI (v1.173, ADR-260): model dostane profil schopností a strom s pseudonymy
 * aktiv (A1, A2…) a uzlů (N1, N2…) a vrátí upozornění k uzlům. Výsledek se uloží za společnost (poslední revize);
 * nic se nemění samo – rozhoduje člověk v Modelu prostředí.
 * ============================================================ */
import { RISK_MODEL_LABELS, RISK_SCENARIO_LABELS, flattenModel, parseModelReview, type RiskModelDto, type RiskModelReviewDto, type Translate } from "@contix/shared";
import { eq } from "drizzle-orm";
import type { Config } from "../../config";
import type { Db } from "../../db/client";
import { appSettings } from "../../db/schema";
import { clientFor, getAiSettings } from "../ai/service";
import type { FetchLike } from "../discovery/connectors/wazuh";
import { AiUnavailable } from "../sectests/ai";

const SYSTEM = [
  "Jsi auditor řízení rizik kybernetické bezpečnosti. Provádíš revizi stromu rizik navrženého z dat o prostředí organizace.",
  "Strom: strategické riziko → oblasti podle druhu útoku → provozní scénáře nad aktivy. U uzlů je navržená úroveň, slabé schopnosti obrany a doložené signály.",
  "Hledej jen konkrétní nedostatky: chybějící scénář, který profil schopností naznačuje (missing); úroveň, která neodpovídá signálům nebo schopnostem (level);",
  "schopnost se stavem z deklarace nebo bez dat, kterou je třeba ověřit (capability); problém struktury stromu (structure); scénář s nedostatečným zdůvodněním (evidence).",
  "Vycházej jen z poskytnutých údajů, nic nedomýšlej. Aktiva jsou nahrazena zkratkami A1, A2… – jiné názvy nepoužívej.",
  "Každé upozornění odkazuje na uzel přes jeho zkratku N1, N2… (pole ref); upozornění k celému stromu má ref null. Nejvýš 12 upozornění.",
  "Odpověz POUZE jedním objektem JSON:",
  '{"summary": "2–4 věty o celkovém stavu", "items": [{"kind": "level", "ref": "N3", "text": "co a proč ověřit"}]}',
].join("\n");

const key = (companyId: string) => `risks.modelReview.${companyId}`;

export async function lastModelReview(db: Db, companyId: string): Promise<RiskModelReviewDto | null> {
  const [r] = await db.select().from(appSettings).where(eq(appSettings.key, key(companyId)));
  return (r?.value as RiskModelReviewDto | undefined) ?? null;
}

export async function buildModelReview(db: Db, config: Config, companyId: string, model: RiskModelDto, t: Translate, fetchImpl?: FetchLike): Promise<RiskModelReviewDto> {
  const s = await getAiSettings(db);
  if (!s.enabled) throw new AiUnavailable("AI asistent není zapnutý.");
  const nodes = flattenModel(model.root).slice(0, 80);
  const assetsP = new Map<string, string>();
  const A = (name: string) => assetsP.get(name) ?? (assetsP.set(name, `A${assetsP.size + 1}`), assetsP.get(name)!);
  const refs = new Map<string, { key: string; name: string }>();
  const lines = nodes.map((n, i) => {
    const ref = `N${i + 1}`;
    refs.set(ref, { key: n.key, name: n.existing?.name ?? n.name });
    // název provozního uzlu = šablona + aktivum → aktivum pseudonymem; vlastní názvy existujících rizik se neposílají
    const title = n.templateKey ? `${RISK_SCENARIO_LABELS.template[n.templateKey as keyof typeof RISK_SCENARIO_LABELS.template] ?? n.templateKey}: ${A(n.assetName ?? "?")}` : n.area ? RISK_MODEL_LABELS.area[n.area] : RISK_MODEL_LABELS.root;
    const weak = n.weakCapabilities.map((c) => `${c.key}=${c.status}`).join(", ") || "—";
    const hits = n.hits.map((h) => `${h.key}:${h.count}`).join(", ") || "—";
    const parent = nodes.find((p) => p.children.some((c) => c.key === n.key));
    return `${ref} | ${n.tier} | nadřazený ${parent ? `N${nodes.indexOf(parent) + 1}` : "—"} | ${title} | úroveň ${n.level ?? "nehodnoceno"}${n.lowConfidence ? " (nízká jistota)" : ""} | stav ${n.action} | slabé schopnosti ${weak} | signály ${hits}`;
  });
  const caps = model.capabilities.map((c) => `${c.key} (${RISK_SCENARIO_LABELS.capability[c.key]}): ${c.status}, zdroj ${c.confidence}`);
  const lang = t.locale === "cs" ? "Texty v JSON piš česky." : `Write the JSON texts in the user's language (${t.locale}).`;
  const r = await clientFor(s, config, fetchImpl, "analysis").chat([
    { role: "system", content: [SYSTEM, lang, s.instructions ? `Pokyny organizace: ${s.instructions}` : ""].filter(Boolean).join("\n") },
    { role: "user", content: ["Profil schopností obrany:", ...caps, "", `Strom rizik (${lines.length} uzlů):`, ...lines].join("\n") },
  ]);
  const parsed = parseModelReview(r.text, refs);
  const dto: RiskModelReviewDto = { companyId, generatedAt: new Date().toISOString(), model: (r.model ?? s.model).slice(0, 200), summary: parsed.summary, items: parsed.items, considered: nodes.length };
  await db.insert(appSettings).values({ key: key(companyId), value: dto }).onConflictDoUpdate({ target: appSettings.key, set: { value: dto, updatedAt: new Date() } });
  return dto;
}
