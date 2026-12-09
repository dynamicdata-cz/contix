/* ============================================================
 * Model prostředí → návrh stromu rizik (v1.172, ADR-259).
 * Ze scénářů z dat (šablona × primární aktivum, ADR-114) a profilu schopností (včetně firewallu a SIEM, ADR-258)
 * sestaví návrh hierarchie: strategické kybernetické riziko → oblasti podle druhu útoku → provozní scénáře.
 * Návrh porovná se stávajícími riziky (vazba přes model_key a přijaté scénáře); riziko vznikne jen výběrem člověka.
 * Hodnocení stávajících rizik se nikdy nemění – nanejvýš se nehodnocené riziko zařadí pod oblast.
 * ============================================================ */
import { z } from "zod";
import { CAPABILITY_KEYS, type CapabilityKey, type CapabilityStatus, type SignalHit } from "./riskScenarios";
import type { RiskLevel } from "./risk";
import type { RiskTier } from "./riskHierarchy";

export const MODEL_AREAS = ["external", "identity", "network", "recovery", "suppliers", "ot", "insider", "devices"] as const;
export type ModelArea = (typeof MODEL_AREAS)[number];

/** Oblast stromu podle šablony scénáře (druh útoku / selhání). */
export const TEMPLATE_AREA: Record<string, ModelArea> = {
  known_vuln_exploit: "external",
  ddos_outage: "external",
  cloud_misconfig: "external",
  phishing_credentials: "identity",
  privileged_takeover: "identity",
  ransomware: "network",
  lateral_movement: "network",
  backup_failure: "recovery",
  supplier_outage: "suppliers",
  software_supply_chain: "suppliers",
  ot_compromise: "ot",
  insider_misuse: "insider",
  data_leak_access: "insider",
  device_loss: "devices",
};

export const MODEL_ROOT_KEY = "model:root";
export const modelAreaKey = (a: ModelArea) => `model:area:${a}`;

export const RISK_MODEL_LABELS = {
  root: "Kybernetický útok nebo selhání ICT ohrozí klíčové služby organizace",
  area: {
    external: "Útok zvenčí přes služby dostupné z internetu",
    identity: "Kompromitace účtů a identit",
    network: "Šíření útoku sítí a ransomware",
    recovery: "Selhání zálohování a obnovy",
    suppliers: "Selhání nebo kompromitace dodavatelů",
    ot: "Napadení výrobních a OT systémů",
    insider: "Zneužití oprávnění a únik dat",
    devices: "Ztráta nebo krádež zařízení",
  } satisfies Record<ModelArea, string>,
  action: {
    create: "Nové riziko",
    attach: "Zařadit pod oblast",
    keep: "Už v hierarchii",
    elsewhere: "Jinde v hierarchii",
  } satisfies Record<ModelAction, string>,
} as const;

/** create = založit; attach = existující riziko bez nadřazeného zařadit pod oblast; keep = už na místě; elsewhere = riziko má jiné nadřazené (nemění se). */
export const MODEL_ACTIONS = ["create", "attach", "keep", "elsewhere"] as const;
export type ModelAction = (typeof MODEL_ACTIONS)[number];

export interface ModelExisting {
  id: string;
  code: string | null;
  name: string;
  tier: RiskTier;
  level: RiskLevel | null;
  parentId: string | null;
}

/** Vstup: scénář z dat (návrh, přijatý nebo navázaný) s vypočtenou úrovní podle metodiky společnosti. */
export interface ModelProposal {
  id: string;
  templateKey: string;
  name: string;
  assetId: string;
  assetName: string;
  status: "proposed" | "accepted" | "linked";
  level: RiskLevel | null;
  lowConfidence: boolean;
  hits: SignalHit[];
  capabilities: { key: CapabilityKey; status: CapabilityStatus }[];
  /** Riziko z přijetí / navázání. */
  risk: ModelExisting | null;
}

export interface ModelNode {
  key: string;
  tier: RiskTier;
  name: string;
  area: ModelArea | null;
  proposalId: string | null;
  templateKey: string | null;
  assetName: string | null;
  /** Navržená úroveň: u scénáře z jeho vyhodnocení, výš nejhorší ve větvi (jen orientačně – hodnotí vlastník). */
  level: RiskLevel | null;
  lowConfidence: boolean;
  existing: ModelExisting | null;
  action: ModelAction;
  /** Slabé a částečné schopnosti – proč riziko roste. */
  weakCapabilities: { key: CapabilityKey; status: CapabilityStatus }[];
  hits: SignalHit[];
  children: ModelNode[];
}

export interface RiskModelDto {
  root: ModelNode | null;
  capabilities: { key: CapabilityKey; status: CapabilityStatus; confidence: "measured" | "declared" | "none" }[];
  counts: Record<ModelAction, number>;
  /** Kdy byly scénáře naposledy přepočteny z dat. */
  generatedAt: string | null;
}

const ORDER: (RiskLevel | null)[] = [null, "low", "medium", "high", "critical"];
const worse = (a: RiskLevel | null, b: RiskLevel | null) => (ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a);
const weakOf = (caps: ModelProposal["capabilities"]) => caps.filter((c) => c.status === "weak" || c.status === "partial");

/**
 * Sestaví strom. `existing` = rizika s model_key (kořen a oblasti). Provozní uzel: přijatý / navázaný scénář je
 * existující riziko – pod správnou oblastí „keep“, bez nadřazeného „attach“, jinde „elsewhere“ (nemění se).
 */
export function buildModelTree(proposals: ModelProposal[], existing: Map<string, ModelExisting>): ModelNode | null {
  const usable = proposals.filter((p) => TEMPLATE_AREA[p.templateKey]);
  if (!usable.length) return null;
  const rootEx = existing.get(MODEL_ROOT_KEY) ?? null;
  const areas: ModelNode[] = [];
  // jedno riziko může pokrývat víc scénářů (navázání) – ve stromu jen jednou, v první oblasti
  const seenRisk = new Set<string>();
  for (const area of MODEL_AREAS) {
    const ps = usable.filter((p) => TEMPLATE_AREA[p.templateKey] === area);
    if (!ps.length) continue;
    const areaEx = existing.get(modelAreaKey(area)) ?? null;
    const kids: ModelNode[] = [];
    for (const p of ps.sort((a, b) => ORDER.indexOf(b.level) - ORDER.indexOf(a.level) || a.name.localeCompare(b.name, "cs"))) {
      if (p.risk && seenRisk.has(p.risk.id)) continue;
      if (p.risk) seenRisk.add(p.risk.id);
      const action: ModelAction = !p.risk ? "create" : areaEx && p.risk.parentId === areaEx.id ? "keep" : p.risk.parentId || p.risk.tier !== "operational" ? "elsewhere" : "attach";
      kids.push({
        key: `op:${p.id}`,
        tier: "operational",
        name: p.risk?.name ?? p.name,
        area,
        proposalId: p.id,
        templateKey: p.templateKey,
        assetName: p.assetName,
        level: p.risk ? (p.risk.level ?? p.level) : p.level,
        lowConfidence: p.lowConfidence,
        existing: p.risk,
        action,
        weakCapabilities: weakOf(p.capabilities),
        hits: p.hits.filter((h) => h.count > 0),
        children: [],
      });
    }
    const weakMap = new Map<CapabilityKey, CapabilityStatus>();
    for (const k of kids) for (const c of k.weakCapabilities) weakMap.set(c.key, c.status);
    areas.push({
      key: modelAreaKey(area),
      tier: "area",
      name: areaEx?.name ?? RISK_MODEL_LABELS.area[area],
      area,
      proposalId: null,
      templateKey: null,
      assetName: null,
      level: kids.reduce<RiskLevel | null>((m, k) => worse(m, k.level), null),
      lowConfidence: kids.every((k) => k.lowConfidence),
      existing: areaEx,
      action: !areaEx ? "create" : rootEx && areaEx.parentId === rootEx.id ? "keep" : areaEx.parentId ? "elsewhere" : "attach",
      weakCapabilities: [...weakMap].map(([key, status]) => ({ key, status })),
      hits: [],
      children: kids,
    });
  }
  return {
    key: MODEL_ROOT_KEY,
    tier: "strategic",
    name: rootEx?.name ?? RISK_MODEL_LABELS.root,
    area: null,
    proposalId: null,
    templateKey: null,
    assetName: null,
    level: areas.reduce<RiskLevel | null>((m, a) => worse(m, a.level), null),
    lowConfidence: areas.every((a) => a.lowConfidence),
    existing: rootEx,
    action: rootEx ? "keep" : "create",
    weakCapabilities: [],
    hits: [],
    children: areas,
  };
}

export function modelCounts(root: ModelNode | null): Record<ModelAction, number> {
  const out = { create: 0, attach: 0, keep: 0, elsewhere: 0 };
  const walk = (n: ModelNode) => (out[n.action]++, n.children.forEach(walk));
  if (root) walk(root);
  return out;
}

/** Uzly v pořadí shora dolů (rodič před dětmi). */
export function flattenModel(root: ModelNode | null): ModelNode[] {
  const out: ModelNode[] = [];
  const walk = (n: ModelNode) => (out.push(n), n.children.forEach(walk));
  if (root) walk(root);
  return out;
}

export const RiskModelApplyInput = z.object({
  /** Vybrané uzly (create / attach); ostatní se ignorují. */
  keys: z.array(z.string().max(80)).min(1).max(500),
  ownerPositionId: z.string().uuid().nullable().optional(),
});
export type RiskModelApplyInput = z.input<typeof RiskModelApplyInput>;

export interface RiskModelApplyResult {
  created: { key: string; riskId: string; name: string }[];
  attached: { key: string; riskId: string }[];
  skipped: { key: string; reason: string }[];
}

/* ============================================================
 * Revize návrhu stromu pomocí AI (v1.173, ADR-260): model dostane strom s pseudonymy aktiv a profil schopností
 * a vrátí jen upozornění s odkazem na uzel (N1, N2…). Neznámý odkaz se zahodí; nic se samo nemění.
 * ============================================================ */

export const MODEL_REVIEW_KINDS = ["missing", "level", "capability", "structure", "evidence"] as const;
export type ModelReviewKind = (typeof MODEL_REVIEW_KINDS)[number];
export const MODEL_REVIEW_LABELS: Record<ModelReviewKind, string> = {
  missing: "Chybějící scénář",
  level: "Úroveň neodpovídá datům",
  capability: "Schopnost k ověření",
  structure: "Struktura stromu",
  evidence: "Slabé zdůvodnění",
};

export interface RiskModelReviewItem {
  kind: ModelReviewKind;
  /** Uzel stromu, ke kterému se upozornění vztahuje (null = celý strom). */
  nodeKey: string | null;
  nodeName: string | null;
  text: string;
}

export interface RiskModelReviewDto {
  companyId: string;
  generatedAt: string;
  model: string;
  summary: string;
  items: RiskModelReviewItem[];
  /** Počet uzlů, které model posuzoval. */
  considered: number;
}

/** Rozbor odpovědi modelu: JSON (i v ```json nebo za <think>), známé druhy, jen existující odkazy na uzly. */
export function parseModelReview(text: string, refs: Map<string, { key: string; name: string }>): { summary: string; items: RiskModelReviewItem[] } {
  const clean = text.replace(/<think>[\s\S]*?<\/think>/g, "");
  const a = clean.indexOf("{");
  const b = clean.lastIndexOf("}");
  let raw: { summary?: unknown; items?: unknown } | null = null;
  if (a >= 0 && b > a)
    try {
      raw = JSON.parse(clean.slice(a, b + 1));
    } catch {
      raw = null;
    }
  if (!raw) return { summary: clean.trim().slice(0, 3000), items: [] };
  const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const items: RiskModelReviewItem[] = [];
  for (const it of Array.isArray(raw.items) ? raw.items.slice(0, 20) : []) {
    const o = (it ?? {}) as Record<string, unknown>;
    const kind = (MODEL_REVIEW_KINDS as readonly string[]).includes(String(o.kind)) ? (o.kind as ModelReviewKind) : null;
    const body = str(o.text, 800);
    if (!kind || !body) continue;
    const ref = typeof o.ref === "string" ? refs.get(o.ref.trim().toUpperCase()) : undefined;
    // odkaz na neexistující uzel = vymyšlený – upozornění se zahodí (bez odkazu jen u celého stromu)
    if (o.ref != null && o.ref !== "" && !ref) continue;
    items.push({ kind, nodeKey: ref?.key ?? null, nodeName: ref?.name ?? null, text: body });
  }
  return { summary: str(raw.summary, 3000), items };
}

/* ============================================================
 * Simulace „co kdyby“ nad schopnostmi (v1.176, ADR-263): jiný stav schopností (např. EDR na 100 %, segmentace OT)
 * → přepočet scénářů, oblastí a strategického rizika; u kvantifikovaných rizik orientační ALE. Nic se neukládá.
 * ============================================================ */
export const CapabilitySimInput = z.object({
  overrides: z
    .partialRecord(z.enum(CAPABILITY_KEYS), z.enum(["strong", "partial", "weak"]))
    .refine((o) => Object.keys(o).length > 0, { message: "Vyberte alespoň jednu schopnost" }),
});
export type CapabilitySimInput = z.input<typeof CapabilitySimInput>;

export interface CapabilitySimRow {
  templateKey: string;
  primaryAssetId: string;
  name: string;
  area: ModelArea | null;
  base: RiskLevel | null;
  /** null + resolved = scénář po změně už nevzniká (chybí signály i slabé schopnosti). */
  sim: RiskLevel | null;
  /** Skóre podle metodiky – zlepšení se počítá i v rámci stejné úrovně. */
  baseScore: number | null;
  simScore: number | null;
  resolved: boolean;
  riskId: string | null;
  ale: { base: number; sim: number } | null;
}

export interface CapabilitySimDto {
  overrides: Partial<Record<CapabilityKey, "strong" | "partial" | "weak">>;
  root: { base: RiskLevel | null; sim: RiskLevel | null };
  areas: { area: ModelArea; base: RiskLevel | null; sim: RiskLevel | null; scenarios: number }[];
  /** Jen scénáře, kterých se změna týká (úroveň se změní nebo scénář zmizí), od největšího zlepšení. */
  scenarios: CapabilitySimRow[];
  counts: { improved: number; worsened: number; unchanged: number; resolved: number };
  /** Součet ALE kvantifikovaných rizik navázaných na dotčené scénáře – orientačně (četnost úměrná úrovni pravděpodobnosti). */
  ale: { base: number; sim: number; risks: number } | null;
}

const LV: (RiskLevel | null)[] = [null, "low", "medium", "high", "critical"];
export const levelRank = (l: RiskLevel | null) => LV.indexOf(l);
export const worstLevel = (xs: (RiskLevel | null)[]) => xs.reduce<RiskLevel | null>((m, x) => (levelRank(x) > levelRank(m) ? x : m), null);

/* ---------- průvodce řízením rizik (v1.181, ADR-268) ---------- */
export const RISK_GUIDE_STEPS = ["assets", "capabilities", "scenarios", "model", "owners", "assess", "treat", "kri", "report"] as const;
export type RiskGuideStepKey = (typeof RISK_GUIDE_STEPS)[number];
export interface RiskGuideStep {
  key: RiskGuideStepKey;
  status: "done" | "todo";
  /** Kolik položek zbývá (např. rizik bez vlastníka). */
  left: number;
  total: number;
  /** Kde se krok dělá (cesta v aplikaci, může mít ?query). */
  path: string;
}
export interface RiskGuideDto {
  steps: RiskGuideStep[];
  /** První nehotový krok. */
  next: RiskGuideStepKey | null;
  done: number;
}

/* ---------- Moje rizika dnes (v1.182, ADR-269) ---------- */
export interface RiskTodayRef {
  id: string;
  code: string | null;
  name: string;
  level: RiskLevel | null;
  ownerPositionName: string | null;
}
export interface RiskTodayDto {
  /** mine = rizika pozic, které uživatel zastává; all = všechna (správce rizik). */
  scope: "mine" | "all";
  /** Uživatel zastává nějakou pozici – jinak „moje“ nemůže nic obsahovat. */
  ownsPositions: boolean;
  /** Podněty k přehodnocení nebo propadlé pravidelné hodnocení. */
  review: { risk: RiskTodayRef; triggers: number; reviewDue: boolean }[];
  /** Ruční ukazatele bez aktuální hodnoty. */
  kris: { id: string; name: string; unit: string | null; status: string; frequency: string; last: { measuredAt: string; value: number } | null; risk: RiskTodayRef }[];
  /** Akce plánu zvládání po termínu. */
  actions: { id: string; title: string; dueDate: string; status: string; risk: RiskTodayRef }[];
  /** Neakceptovatelná rizika bez rozhodnutí o zvládání. */
  decide: { risk: RiskTodayRef }[];
}

/* ---------- předvolby a uložené simulace (v1.184, ADR-271) ---------- */
type SimOverrides = Partial<Record<CapabilityKey, "strong" | "partial" | "weak">>;
/** Časté investice a výpadky jako předvolby simulace. */
export const SIM_PRESETS: { key: string; overrides: SimOverrides }[] = [
  { key: "mfa_all", overrides: { mfa: "strong", privileged_access: "strong" } },
  { key: "edr_all", overrides: { edr: "strong" } },
  { key: "siem", overrides: { detection: "strong" } },
  { key: "segmentation", overrides: { segmentation: "strong", network_filtering: "strong" } },
  { key: "patching", overrides: { vuln_mgmt: "strong", hardening: "strong" } },
  { key: "backup", overrides: { backup_recovery: "strong" } },
  { key: "suppliers", overrides: { supplier_assurance: "strong" } },
  { key: "edr_lost", overrides: { edr: "weak" } },
];

export const SavedSimInput = CapabilitySimInput.extend({ name: z.string().trim().min(1).max(200) });
export type SavedSimInput = z.input<typeof SavedSimInput>;

export interface SavedSimDto {
  id: string;
  name: string;
  overrides: SimOverrides;
  createdAt: string;
  byName: string | null;
  /** Výsledek v době uložení – pro porovnání a zprávu pro vedení. */
  root: { base: RiskLevel | null; sim: RiskLevel | null };
  counts: CapabilitySimDto["counts"];
  ale: CapabilitySimDto["ale"];
}

/* ---------- rozesílání zprávy pro vedení (v1.185, ADR-272) ---------- */
export const StrategicReportScheduleInput = z.object({
  enabled: z.boolean(),
  /** Den v měsíci, od kterého se zpráva odešle (1–28). */
  day: z.number().int().min(1).max(28),
  recipients: z.array(z.string().trim().email().max(200)).max(20),
  /** Jazyk zprávy v e-mailu. */
  locale: z.enum(["cs", "en"]).default("cs"),
});
export type StrategicReportScheduleInput = z.input<typeof StrategicReportScheduleInput>;
export interface StrategicReportScheduleDto {
  enabled: boolean;
  day: number;
  recipients: string[];
  locale: "cs" | "en";
  lastSentAt: string | null;
  lastStatus: string | null;
  /** Odesílání e-mailů je nastavené (Nastavení → Upozornění). */
  mailConfigured: boolean;
  pdfAvailable: boolean;
}

/* ---------- slovníček pojmů řízení rizik (v1.187, ADR-274) ---------- */
export const GLOSSARY_TERMS = ["capability", "signal", "scenario", "strategic", "area", "operational", "branch", "branchSuggestion", "trigger", "kri", "appetite", "barrier", "residual", "ale", "lowConfidence", "declaration"] as const;
export type GlossaryTerm = (typeof GLOSSARY_TERMS)[number];
