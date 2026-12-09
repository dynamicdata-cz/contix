/* Průvodce řízením rizik (v1.181, ADR-268): kroky se stavem z dat a odkazem na místo, kde se dělají. */
import { useRiskNav } from "@/components/riskNav";
import { Button, Card, ErrorBox, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { GLOSSARY_TERMS, type RiskGuideStep } from "@contix/shared";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, Circle, ArrowRight } from "lucide-react";

export function RiskGuidePage() {
  const t = useT();
  const riskNav = useRiskNav();
  const q = useQuery({ queryKey: ["risks", "guide"], queryFn: api.risks.guide });
  const d = q.data;
  return (
    <>
      <PageHeader nav={riskNav} title={t("rgd.title")} subtitle={t("rgd.subtitle")} />
      <ErrorBox error={q.error} />
      {!d ? (
        <p className="text-sm text-slate-500">{t("common.loading")}</p>
      ) : (
        <>
          <div className="mb-4 flex items-center gap-3" data-testid="risk-guide-progress">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.round((d.done / d.steps.length) * 100)}%` }} />
            </div>
            <span className="text-sm text-slate-600">{t("rgd.progress", { done: d.done, n: d.steps.length })}</span>
          </div>
          <ol className="space-y-2" data-testid="risk-guide-steps">
            {d.steps.map((s, i) => (
              <StepRow key={s.key} s={s} n={i + 1} next={d.next === s.key} />
            ))}
          </ol>
          <Card className="mt-6 p-4" data-testid="risk-glossary">
            <div className="mb-2 text-sm font-semibold text-slate-800">{t("gl.title")}</div>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {GLOSSARY_TERMS.map((k) => (
                <div key={k}>
                  <dt className="font-medium text-slate-800">{t.dyn(`gl.${k}.t`, k)}</dt>
                  <dd className="text-slate-600">{t.dyn(`gl.${k}.d`, "")}</dd>
                </div>
              ))}
            </dl>
          </Card>
          {d.next === null && (
            <Card className="mt-4 p-4 text-sm text-emerald-800" data-testid="risk-guide-done">
              {t("rgd.allDone")}
            </Card>
          )}
        </>
      )}
    </>
  );
}

function StepRow({ s, n, next }: { s: RiskGuideStep; n: number; next: boolean }) {
  const t = useT();
  const done = s.status === "done";
  return (
    <li>
      <Card className={cn("flex flex-wrap items-center gap-3 p-4", next && "ring-2 ring-sky-500")} data-testid={`risk-guide-${s.key}`} data-status={s.status}>
        {done ? <CheckCircle2 className="size-6 shrink-0 text-emerald-600" aria-hidden /> : <Circle className="size-6 shrink-0 text-slate-300" aria-hidden />}
        <div className="min-w-0 flex-1">
          <div className="font-medium text-slate-800">
            {n}. {t(`rgd.step.${s.key}.title`)}
            {next && <span className="ml-2 rounded bg-sky-100 px-1.5 py-px text-[11px] font-medium text-sky-800">{t("rgd.next")}</span>}
          </div>
          <div className="text-sm text-slate-600">{t(`rgd.step.${s.key}.what`)}</div>
          <div className={cn("mt-1 text-xs", done ? "text-emerald-700" : "text-amber-700")}>{done ? t(`rgd.step.${s.key}.done`, { total: s.total }) : t(`rgd.step.${s.key}.todo`, { left: s.left, total: s.total })}</div>
        </div>
        <Link to={s.path.split("?")[0] as never} search={Object.fromEntries(new URLSearchParams(s.path.split("?")[1] ?? "")) as never}>
          <Button variant={next ? "primary" : "secondary"}>
            {done ? t("rgd.open") : t("rgd.go")}
            <ArrowRight className="ml-1 size-4" />
          </Button>
        </Link>
      </Card>
    </li>
  );
}
