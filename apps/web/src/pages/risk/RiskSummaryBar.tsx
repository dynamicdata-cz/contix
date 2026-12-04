import { useT, lbl } from "@/lib/i18n";
import { RISK_COLOR } from "@/components/risk";
import { api } from "@/lib/api";
import { useCan, useModule } from "@/lib/auth";
import { RISK_LABELS, RISK_LEVELS, type RiskSummaryDto } from "@contix/shared";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";

/** Jednořádkový souhrn rizik nad tabulkou (v1.147); rozbalí teplotní mapu, souhrn úrovní a návrhy ze zranitelností. */
export function RiskSummaryBar({ s, open, onToggle }: { s: RiskSummaryDto; open: boolean; onToggle: () => void }) {
  const t = useT();
  const can = useCan();
  const mod = useModule();
  // stejný klíč jako VulnSuggestions – dotaz se nesdílí dvakrát
  const vs = useQuery({ queryKey: ["risks", "vuln-suggestions"], queryFn: api.risks.vulnSuggestions, enabled: mod("vulnerabilities") && can("assets:read") });
  const nVuln = vs.data?.length ?? 0;
  const levels = [...RISK_LEVELS].reverse();
  return (
    <div className="mb-4 rounded-lg border border-slate-200 bg-white" data-testid="risk-summary-bar">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full flex-wrap items-center gap-x-5 gap-y-1.5 px-4 py-2.5 text-left text-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
      >
        <span className="inline-flex items-center gap-1 font-medium text-slate-900">
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />} {t("rsk.sum.title")}
        </span>
        <span className="inline-flex flex-wrap items-center gap-3">
          {levels.map((l) => (
            <span key={l} className="inline-flex items-center gap-1.5 text-slate-700" title={lbl(RISK_LABELS.level[l])}>
              <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: RISK_COLOR[l] }} aria-hidden />
              {lbl(RISK_LABELS.level[l])} <span className="font-semibold tabular-nums">{s.byLevel[l] ?? 0}</span>
            </span>
          ))}
        </span>
        {s.untreated > 0 && <span className="font-medium text-red-700">{t("rsk.sum.untreated", { n: s.untreated })}</span>}
        {s.overdue > 0 && <span className="font-medium text-red-700">{t("rsk.sum.overdue", { n: s.overdue })}</span>}
        {s.reviewDue > 0 && <span className="font-medium text-amber-700">{t("rsk.sum.review", { n: s.reviewDue })}</span>}
        {nVuln > 0 && <span className="font-medium text-brand-700">{t("rsk.sum.vuln", { n: nVuln })}</span>}
        <span className="ml-auto text-xs text-slate-500">{open ? t("rsk.sum.hide") : t("rsk.sum.show")}</span>
      </button>
    </div>
  );
}
