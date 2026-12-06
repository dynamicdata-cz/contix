/* ============================================================
 * Protiopatření MITRE ATT&CK → opatření organizace (v1.146, ADR-236). Technika → protiopatření (MITRE) → opatření
 * ISO/IEC 27001:2022 příl. A (návrh CONTIX) → požadavky vyhlášek 409/410 přes mapování CROSSWALK_409. Opatření
 * organizace se hledají podle navázaných požadavků; shoda přes ISO je přesná, přes paragraf vyhlášky jen tematická.
 * ============================================================ */
import { ATTACK_MITIGATIONS, ATTACK_TECHNIQUE_MITIGATIONS } from "./attackMitigations";
import { CROSSWALK_409, allRequirements } from "./frameworks";
import { D3FEND_TECHNIQUES, D3FEND_VERSION, MITIGATION_D3FEND, d3fendUrl, type D3fendTactic } from "./d3fend";

export { ATTACK_DATA_VERSION, ATTACK_MITIGATIONS, ATTACK_TECHNIQUE_MITIGATIONS } from "./attackMitigations";

export interface MitigationRequirements {
  /** iso27001:A.x.y */
  iso: string[];
  /** Požadavky vyhlášek 409/410 v paragrafech, které CROSSWALK_409 spojuje s těmito opatřeními ISO. */
  decree: string[];
}

const sectionNo = (s: string) => s.replace(/^§\s*/, "").trim();
const memo = new Map<string, MitigationRequirements>();

export function mitigationRequirements(mitigation: string): MitigationRequirements {
  const hit = memo.get(mitigation);
  if (hit) return hit;
  const isoCodes = ATTACK_MITIGATIONS[mitigation]?.iso ?? [];
  const pars = Object.entries(CROSSWALK_409)
    .filter(([, v]) => v.iso.some((i) => isoCodes.includes(i)))
    .map(([k]) => k);
  const p410 = new Set(pars.flatMap((p) => CROSSWALK_409[p]!.cz410));
  const decree = allRequirements()
    .filter((r) => (r.framework === "cz409" && pars.includes(sectionNo(r.section))) || (r.framework === "cz410" && p410.has(sectionNo(r.section))))
    .map((r) => r.id);
  const out = { iso: isoCodes.map((c) => `iso27001:${c}`), decree };
  memo.set(mitigation, out);
  return out;
}

export interface TechniqueControlDto {
  id: string;
  companyId: string;
  code: string | null;
  name: string;
  status: string;
  effectiveness: string;
  /** iso = navázaný přímo na opatření ISO z mapování; decree = jen na paragraf vyhlášky téhož tématu. */
  match: "iso" | "decree";
}

/** Obranná technika MITRE D3FEND navázaná na protiopatření ATT&CK (v1.162, ADR-251). */
export interface D3fendRefDto {
  id: string;
  name: string;
  tactic: D3fendTactic;
  url: string;
}

export interface TechniqueMitigationsDto {
  technique: string;
  version: string;
  d3fendVersion: string;
  mitigations: { id: string; name: string; iso: string[]; d3fend: D3fendRefDto[]; controls: TechniqueControlDto[] }[];
}

/** Obranné techniky D3FEND k protiopatření ATT&CK (vztah stanovený MITRE, seřazené podle taktiky). */
export function mitigationD3fend(mitigation: string): D3fendRefDto[] {
  return (MITIGATION_D3FEND[mitigation] ?? [])
    .map((id) => ({ id, ...D3FEND_TECHNIQUES[id]! }))
    .map(({ id, name, tactic }) => ({ id, name, tactic, url: d3fendUrl(id)! }));
}

/** Protiopatření techniky s opatřeními organizace; `links` = opatření s navázanými ID požadavků. */
export function techniqueMitigations(
  technique: string,
  controls: { id: string; companyId: string; code: string | null; name: string; status: string; effectiveness: string; requirementIds: string[] }[],
  version: string,
): TechniqueMitigationsDto {
  const base = technique.toUpperCase().split(".")[0]!;
  const rank = (c: TechniqueControlDto) => (c.match === "iso" ? 0 : 1);
  return {
    technique: base,
    version,
    d3fendVersion: D3FEND_VERSION,
    mitigations: (ATTACK_TECHNIQUE_MITIGATIONS[base] ?? [])
      .filter((m) => (ATTACK_MITIGATIONS[m]?.iso.length ?? 0) > 0)
      .map((m) => {
        const req = mitigationRequirements(m);
        const iso = new Set(req.iso);
        const dec = new Set(req.decree);
        const found: TechniqueControlDto[] = [];
        for (const c of controls) {
          const match = c.requirementIds.some((r) => iso.has(r)) ? "iso" : c.requirementIds.some((r) => dec.has(r)) ? "decree" : null;
          if (match) found.push({ id: c.id, companyId: c.companyId, code: c.code, name: c.name, status: c.status, effectiveness: c.effectiveness, match });
        }
        found.sort((a, b) => rank(a) - rank(b) || (a.code ?? a.name).localeCompare(b.code ?? b.name, "cs", { numeric: true }));
        return { id: m, name: ATTACK_MITIGATIONS[m]!.name, iso: [...ATTACK_MITIGATIONS[m]!.iso], d3fend: mitigationD3fend(m), controls: found };
      }),
  };
}
