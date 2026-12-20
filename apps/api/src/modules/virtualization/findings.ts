import type { VirtFinding } from "@contix/shared";

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Nálezy virtualizace uložené u aktiva hostitele (atribut `virt`, v1.210) – pro semafor. */
export function virtFindingsOfAsset(attributes: unknown): VirtFinding[] {
  const f = obj(obj(attributes).virt).findings;
  return Array.isArray(f) ? (f as VirtFinding[]).filter((x) => x && typeof x.code === "string" && typeof x.text === "string" && (x.level === "red" || x.level === "orange")) : [];
}
