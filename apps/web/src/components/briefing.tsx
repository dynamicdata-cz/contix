/**
 * Uvítání a rekapitulace stavu na Přehledu (v1.229, ADR-301): co hoří, co vyžaduje pozornost a že je zbytek
 * v pořádku. Data skládá `buildBriefing` z dotazů, které Přehled už má (žádné další volání API kromě
 * varování NÚKIB, které sdílí cache s menu).
 */
import { Card } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { cn, formatLocale } from "@/lib/utils";
import { buildBriefing, greetingKey, type BriefingInput } from "@contix/shared";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, ChevronRight, Flame } from "lucide-react";
import { useState } from "react";

const SHOW = 6;

export function BriefingCard({ input, company, loading }: { input: BriefingInput; company: string | null; loading: boolean }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const b = buildBriefing(input);
  const now = new Date();
  const date = now.toLocaleDateString(formatLocale(), { weekday: "long", day: "numeric", month: "long" });
  const shown = all ? b.items : b.items.slice(0, SHOW);
  const tone = b.fire > 0 ? "fire" : b.warn > 0 ? "warn" : "ok";

  return (
    <Card className="mb-6 overflow-hidden" data-testid="briefing">
      <div
        className={cn(
          "flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-5 py-4",
          tone === "fire" ? "border-red-100 bg-red-50/60" : tone === "warn" ? "border-amber-100 bg-amber-50/60" : "border-emerald-100 bg-emerald-50/60",
        )}
      >
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-slate-900">
            {t(greetingKey(now.getHours()))}
            <span className="ml-2 text-sm font-normal text-slate-500">
              {date}
              {company ? ` · ${company}` : ""}
            </span>
          </h2>
          <p className="mt-0.5 text-sm text-slate-700" data-testid="briefing-summary">
            {loading && !b.items.length
              ? t("common.loading")
              : b.items.length === 0
                ? t("brief.allOk")
                : [b.fire > 0 ? t("brief.summaryFire", { n: b.fire }) : null, b.warn > 0 ? t("brief.summaryWarn", { n: b.warn }) : null].filter(Boolean).join(", ") +
                  "." +
                  (b.ok > 0 ? ` ${t("brief.okRest", { n: b.ok })}` : "")}
          </p>
        </div>
        {tone === "ok" && !loading && <CheckCircle2 className="text-emerald-600" size={28} aria-hidden />}
      </div>
      {b.items.length > 0 && (
        <ul className="divide-y divide-slate-100">
          {shown.map((x) => (
            <li key={x.key}>
              <Link to={x.link as never} className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-slate-50" data-testid={`briefing-${x.key}`}>
                {x.tone === "fire" ? <Flame size={16} className="shrink-0 text-red-600" aria-label={t("brief.fire")} /> : <AlertTriangle size={16} className="shrink-0 text-amber-600" aria-label={t("brief.warn")} />}
                <span className={cn("flex-1", x.tone === "fire" ? "font-medium text-slate-900" : "text-slate-700")}>{t(x.label, { n: x.n })}</span>
                <ChevronRight size={15} className="text-slate-400" />
              </Link>
            </li>
          ))}
          {b.items.length > SHOW && !all && (
            <li>
              <button type="button" className="w-full px-5 py-2 text-left text-sm text-brand-700 hover:bg-slate-50" onClick={() => setAll(true)}>
                {t("brief.more", { n: b.items.length - SHOW })}
              </button>
            </li>
          )}
        </ul>
      )}
    </Card>
  );
}
