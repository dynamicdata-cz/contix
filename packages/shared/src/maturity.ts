import { z } from "zod";
import { FrameworkIdSchema, type FrameworkId } from "./frameworks";
import { patchOf } from "./zutil";

/* ============================================================
 * Hodnocení zralosti (v1.123, ADR-214): úroveň 0–5 za každý oddíl rámce (§ vyhlášky, kapitola ISO …),
 * stávající a cílová úroveň, termín dosažení cíle a poznámka. Hodnocení se ukládá jako celek (snímek k datu),
 * takže historie vzniká řadou hodnocení. Orientační návrh úrovně z míry shody počítá jen `suggestedLevel`.
 * ============================================================ */

export const MATURITY_LEVELS = [0, 1, 2, 3, 4, 5] as const;
export type MaturityLevel = (typeof MATURITY_LEVELS)[number];

export const MATURITY_LEVEL_LABELS: Record<MaturityLevel, string> = {
  0: "Neexistuje",
  1: "Počáteční (nahodilé)",
  2: "Opakovatelné",
  3: "Definované",
  4: "Řízené a měřené",
  5: "Optimalizované",
};
export const MATURITY_LEVEL_HINTS: Record<MaturityLevel, string> = {
  0: "Opatření se neprovádí a nikdo za něj neodpovídá.",
  1: "Provádí se jen občas, závisí na jednotlivcích, chybí dokumentace.",
  2: "Provádí se pravidelně, ale postup není závazně popsán.",
  3: "Postup je popsán, schválen, má vlastníka a provádí se podle něj.",
  4: "Plnění se měří, vyhodnocuje a výsledky se předkládají vedení.",
  5: "Postup se na základě měření a zkušeností soustavně zlepšuje.",
};

const Level = z.number().int().min(0).max(5);

export const MaturityScore = z.object({
  /** Oddíl rámce, např. „§ 8“ nebo „A.5“. */
  section: z.string().trim().min(1).max(40),
  current: Level.nullable().default(null),
  target: Level.nullable().default(null),
  targetDate: z.string().date().optional().nullable(),
  note: z.string().trim().max(2000).optional().nullable(),
});
export type MaturityScore = z.infer<typeof MaturityScore>;

export const MaturityInput = z.object({
  companyId: z.string().uuid().optional(),
  framework: FrameworkIdSchema,
  title: z.string().trim().min(1).max(300),
  assessedOn: z.string().date(),
  note: z.string().trim().max(5000).optional().nullable(),
  scores: z.array(MaturityScore).max(200).default([]),
});
export type MaturityInput = z.input<typeof MaturityInput>;
export const MaturityPatch = patchOf(MaturityInput.omit({ companyId: true, framework: true }));
export type MaturityPatch = z.input<typeof MaturityPatch>;

export interface MaturityDto {
  id: string;
  companyId: string;
  framework: FrameworkId;
  title: string;
  assessedOn: string;
  note: string | null;
  scores: MaturityScore[];
  /** Průměr stávajících / cílových úrovní (jen hodnocené oddíly), 1 desetinné místo. */
  avgCurrent: number | null;
  avgTarget: number | null;
  createdByName: string | null;
  updatedAt: string;
}

/** Úkol založený z mezery v oddílu (v1.128). */
export interface MaturityTaskDto {
  section: string;
  taskId: string;
  code: string;
  title: string;
  status: string;
  dueDate: string | null;
}
export const MaturityTasksInput = z.object({
  /** Oddíly, pro které založit úkol; bez výčtu = všechny oddíly s mezerou (cíl > stávající). */
  sections: z.array(z.string().trim().min(1).max(40)).max(200).optional(),
  ownerPositionId: z.string().uuid().nullable().optional(),
});
export type MaturityTasksInput = z.input<typeof MaturityTasksInput>;

/** Název úkolu z mezery v oddílu. */
export const maturityTaskTitle = (section: string, sectionTitle: string, current: number | null, target: number) =>
  `Zralost ${section}${sectionTitle ? ` ${sectionTitle}` : ""}: z úrovně ${current ?? 0} na ${target}`.slice(0, 500);

/** Oddíl rámce s mírou shody z posouzení požadavků (pro návrh úrovně). */
export interface MaturitySectionDto {
  section: string;
  title: string;
  /** Míra shody oddílu (%) z prohlášení o aplikovatelnosti, null = nic aplikovatelného. */
  compliance: number | null;
  /** Počet posouzených aplikovatelných požadavků / všech aplikovatelných. */
  assessed: number;
  applicable: number;
  suggested: MaturityLevel | null;
}

/**
 * Orientační úroveň z míry shody: dokud není nic posouzeno, návrh není.
 * 0 % → 0, do 25 % → 1, do 50 % → 2, do 75 % → 3, do 95 % → 4, jinak 5.
 */
export function suggestedLevel(compliance: number | null, assessed: number): MaturityLevel | null {
  if (compliance == null || assessed === 0) return null;
  if (compliance <= 0) return 0;
  if (compliance < 25) return 1;
  if (compliance < 50) return 2;
  if (compliance < 75) return 3;
  if (compliance < 95) return 4;
  return 5;
}

const avg = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => typeof x === "number");
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
};
export const maturityAverages = (scores: MaturityScore[]) => ({ avgCurrent: avg(scores.map((s) => s.current)), avgTarget: avg(scores.map((s) => s.target)) });

/** Mezera cíl − stávající (jen když jsou obě), pro řazení „kde je nejvíc práce“. */
export const maturityGap = (s: Pick<MaturityScore, "current" | "target">) => (s.current != null && s.target != null ? Math.max(0, s.target - s.current) : null);

/** Oddíly, kde je cíl po termínu a stávající úroveň ho nedosahuje. */
export function maturityOverdue(scores: MaturityScore[], today: string): MaturityScore[] {
  return scores.filter((s) => s.targetDate && s.targetDate < today && s.target != null && (s.current ?? 0) < s.target);
}

export interface RadarSeries {
  label: string;
  values: (number | null)[];
  color: string;
  dashed?: boolean;
  fill?: boolean;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Radarový graf úrovní 0–5 jako samostatné SVG (web i tisk). Popisky os = krátké názvy oddílů.
 * Pro méně než 3 oddíly se kreslí jen mřížka bez polygonů (radar nedává smysl).
 */
export function maturityRadarSvg(axes: string[], series: RadarSeries[], opts: { size?: number; text?: string; grid?: string } = {}): string {
  const size = opts.size ?? 420;
  const text = opts.text ?? "#475569";
  const grid = opts.grid ?? "#e2e8f0";
  const n = axes.length;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 70;
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(n, 1);
    return [cx + Math.cos(a) * r * (v / 5), cy + Math.sin(a) * r * (v / 5)] as const;
  };
  const f = (x: number) => x.toFixed(1);
  const parts: string[] = [];
  for (let l = 1; l <= 5; l++) {
    const ring = axes.map((_, i) => pt(i, l)).map(([x, y]) => `${f(x)},${f(y)}`).join(" ");
    parts.push(`<polygon points="${ring}" fill="none" stroke="${grid}" stroke-width="1"/>`);
    const [lx, ly] = pt(0, l);
    parts.push(`<text x="${f(lx + 4)}" y="${f(ly + 3)}" font-size="9" fill="${text}" fill-opacity="0.7">${l}</text>`);
  }
  axes.forEach((label, i) => {
    const [x, y] = pt(i, 5);
    parts.push(`<line x1="${cx}" y1="${cy}" x2="${f(x)}" y2="${f(y)}" stroke="${grid}" stroke-width="1"/>`);
    const [tx, ty] = pt(i, 5.9);
    const anchor = Math.abs(tx - cx) < 8 ? "middle" : tx > cx ? "start" : "end";
    const short = label.length > 18 ? `${label.slice(0, 17)}…` : label;
    parts.push(`<text x="${f(tx)}" y="${f(ty + 3)}" font-size="10" fill="${text}" text-anchor="${anchor}"><title>${esc(label)}</title>${esc(short)}</text>`);
  });
  if (n >= 3) {
    for (const s of series) {
      const pts = s.values.map((v, i) => pt(i, v ?? 0)).map(([x, y]) => `${f(x)},${f(y)}`).join(" ");
      parts.push(
        `<polygon points="${pts}" fill="${s.fill ? s.color : "none"}" fill-opacity="${s.fill ? 0.18 : 0}" stroke="${s.color}" stroke-width="2"${s.dashed ? ' stroke-dasharray="5 4"' : ""}/>`,
      );
    }
  }
  const legend = series
    .map((s, i) => `<g transform="translate(${10 + i * 140},${size - 14})"><line x1="0" y1="-4" x2="18" y2="-4" stroke="${s.color}" stroke-width="2"${s.dashed ? ' stroke-dasharray="5 4"' : ""}/><text x="24" y="0" font-size="10" fill="${text}">${esc(s.label)}</text></g>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img">${parts.join("")}${legend}</svg>`;
}
