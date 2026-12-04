/** Jednořádkový souhrn nad seznamem (v1.150, ADR-240) – stejný princip jako lišta Přehled rizik (ADR-237):
 *  čísla jsou vidět hned, podrobné dlaždice a grafy se rozbalí kliknutím a volbu si pamatuje prohlížeč. */
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export type SummaryItem = { label: string; value: ReactNode; tone?: "red" | "amber" | "slate"; onClick?: () => void };

const toneCls = { red: "text-red-700", amber: "text-amber-700", slate: "text-slate-700" };

export function SummaryBar({ title, items, open, onToggle, testId, children }: { title: string; items: SummaryItem[]; open: boolean; onToggle: () => void; testId: string; children?: ReactNode }) {
  const t = useT();
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm" data-testid={testId}>
        <button type="button" onClick={onToggle} aria-expanded={open} className="inline-flex items-center gap-1 rounded py-0.5 font-medium text-slate-900 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300">
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />} {title}
        </button>
        {items.map((it) => {
          const body = (
            <>
              {it.label} <span className="font-semibold tabular-nums">{it.value}</span>
            </>
          );
          const cls = cn("inline-flex items-center gap-1.5", toneCls[it.tone ?? "slate"], it.tone && it.tone !== "slate" && "font-medium");
          return it.onClick ? (
            <button key={it.label} type="button" onClick={it.onClick} className={cn(cls, "rounded hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300")}>
              {body}
            </button>
          ) : (
            <span key={it.label} className={cls}>
              {body}
            </span>
          );
        })}
        <button type="button" onClick={onToggle} tabIndex={-1} aria-hidden className="ml-auto text-xs text-slate-500 hover:text-slate-700">
          {open ? t("sumbar.hide") : t("sumbar.show")}
        </button>
      </div>
      {open && children}
    </>
  );
}
