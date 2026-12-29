import { NeedsCompany, useGroupView } from "@/components/company";
import { Button, Card, CardHeader, ErrorBox, PageHeader, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { ExecutivePanel } from "@/pages/Management";
import { plainItems } from "@contix/shared";
import { LeadershipStatementCard } from "@/components/leadershipStatement";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { FileDown, Printer } from "lucide-react";

/* ============================================================
 * Přehled pro vedení (v1.224, ADR-296): pro jednatele / statutární orgán, který nese odpovědnost, ale bezpečnosti
 * nemusí rozumět. Stejná data jako Zpráva pro vedení (posledních 30 dní) – celkový stav, co rozhodnout,
 * co čeká na schválení a lidsky srozumitelné shrnutí s vysvětlením, proč na tom záleží.
 * ============================================================ */

type Tone = "ok" | "warn" | "bad" | "none";
const TONE: Record<Tone, string> = {
  ok: "border-l-emerald-500",
  warn: "border-l-amber-500",
  bad: "border-l-red-500",
  none: "border-l-slate-300",
};

export function LeadershipPage() {
  const t = useT();
  const group = useGroupView();
  const can = useCan();
  const period = { periodFrom: new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10), periodTo: new Date().toISOString().slice(0, 10) };
  const q = useQuery({ queryKey: ["reports", "management", "leadership", period.periodTo], queryFn: () => api.reports.management(period), enabled: !group });
  const r = q.data;
  return (
    <>
      <PageHeader
        title={t("lead.title")}
        subtitle={t("lead.subtitle")}
        actions={
          !group && (
            <>
              <a href={api.reports.managementHtmlUrl(period)} target="_blank" rel="noreferrer">
                <Button variant="secondary">
                  <Printer size={16} /> {t("lead.pdf")}
                </Button>
              </a>
              <a href={api.reports.managementDocxUrl(period)}>
                <Button variant="secondary">
                  <FileDown size={16} /> {t("lead.word")}
                </Button>
              </a>
            </>
          )
        }
      />
      <NeedsCompany what={t("lead.title")}>
        <ErrorBox error={q.error} />
        {!r ? (
          <Skeleton className="h-64" />
        ) : (
          <div className="space-y-6">
            <LeadershipStatementCard />
            <ExecutivePanel kpis={r.kpis} />
            <Card data-testid="lead-plain">
              <CardHeader title={t("lead.plainTitle")} subtitle={t("lead.plainSub")} />
              <div className="grid gap-3 p-4 md:grid-cols-2">
                {plainItems(r).map((it) => (
                  <div key={it.key} className={`rounded-lg border border-l-4 border-slate-200 bg-white px-4 py-3 ${TONE[it.tone]}`} data-testid={`lead-${it.key}`}>
                    <div className="text-sm font-semibold text-slate-900">{t(`lead.${it.key}.title` as never)}</div>
                    <p className="mt-1 text-sm text-slate-700">{t(`lead.${it.key}.${it.state}` as never, it.params as never)}</p>
                    <p className="mt-1 text-xs text-slate-500">{t(`lead.${it.key}.why` as never)}</p>
                    {it.link && (can("isms:read") || can("risks:read") || can("incidents:read")) && (
                      <Link to={it.link as never} className="mt-1 inline-block text-xs font-medium text-brand-700 hover:underline">
                        {t("lead.more")} →
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </Card>
            <Card className="p-4 text-sm text-slate-700" data-testid="lead-duty">
              <div className="font-semibold text-slate-900">{t("lead.dutyTitle")}</div>
              <p className="mt-1">{t("lead.duty")}</p>
              <Link to="/management" className="mt-2 inline-block font-medium text-brand-700 hover:underline">
                {t("lead.fullReport")} →
              </Link>
            </Card>
          </div>
        )}
      </NeedsCompany>
    </>
  );
}

/** Shrnutí lidskou řečí – sdílené se serverem (tisk měsíčního prohlášení, v1.234). */
export { plainItems };
