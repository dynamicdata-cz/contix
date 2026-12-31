/** Otázky analytika u alertu a IOC (v1.242, ADR-314): otázka místo analyzátoru, lokální zdroje vždy, externí jen na volbu. */
import { Badge, Button, Checkbox, ErrorBox, Modal, SuccessBox, type Tone } from "@/components/ui";
import { api } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { fmtDate } from "@/lib/utils";
import type { EnrichLevel, SocIocType, SocQuestionAnswerDto, SocQuestionId, SocQuestionOptionDto, SocQuestionSource, SocQuestionSummary } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { MessageCircleQuestion } from "lucide-react";
import { useState } from "react";

const levelTone: Record<EnrichLevel, Tone> = { info: "slate", safe: "green", suspicious: "amber", malicious: "red" };

type Target = { type?: SocIocType; value?: string; alertId?: string; iocId?: string };

/** Tlačítko „Otázky“ u hodnoty (IOC) nebo u alertu (bez hodnoty = otázky k alertu). */
export function QuestionsButton({ compact, ...target }: Target & { compact?: boolean }) {
  const t = useT();
  const can = useCan();
  const [open, setOpen] = useState(false);
  if (!can("soc:read")) return null;
  const label = target.value ? t("soc.q.buttonFor", { v: target.value }) : t("soc.q.alertButton");
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} title={t("soc.q.button")} aria-label={label} data-testid="soc-q-open">
        <MessageCircleQuestion size={14} /> {!compact && (target.value ? t("soc.q.button") : t("soc.q.alertButton"))}
      </Button>
      {open && <QuestionsModal {...target} onClose={() => setOpen(false)} />}
    </>
  );
}

function QuestionsModal({ onClose, ...target }: Target & { onClose: () => void }) {
  const t = useT();
  const q = useQuery({
    queryKey: ["soc", "questions", target.type ?? "", target.value ?? "", target.alertId ?? ""],
    queryFn: () => api.soc.questions({ type: target.type, value: target.value, alertId: target.value ? undefined : target.alertId }),
  });
  return (
    <Modal open wide onClose={onClose} title={t("soc.q.title")}>
      {target.value && <p className="break-all font-mono text-sm">{target.value}</p>}
      <p className="text-xs text-slate-500">{t("soc.q.intro")}</p>
      <ErrorBox error={q.error} />
      {q.data && !q.data.questions.length && <p className="text-sm text-slate-600">{t("soc.q.none")}</p>}
      <div className="space-y-3">
        {q.data?.questions.map((o) => (
          <QuestionCard key={o.id} o={o} target={target} />
        ))}
      </div>
    </Modal>
  );
}

function QuestionCard({ o, target }: { o: SocQuestionOptionDto; target: Target }) {
  const t = useT();
  const can = useCan();
  const qc = useQueryClient();
  const [external, setExternal] = useState(false);
  const [saved, setSaved] = useState(false);
  const ask = useMutation({
    mutationFn: () => api.soc.ask({ question: o.id, type: o.id === "attack" ? undefined : target.type, value: o.id === "attack" ? undefined : target.value, alertId: target.alertId, iocId: target.iocId, external }),
    onSuccess: () => (setSaved(false), qc.invalidateQueries({ queryKey: ["soc", "enrichments"] })),
  });
  const text = ask.data ? `${t(`soc.q.${o.id}`)} ${summaryText(t, ask.data.summary)}` : "";
  const save = useMutation({
    mutationFn: async () => {
      if (target.iocId) await api.soc.questionIocNote(target.iocId, text);
      else await api.soc.note(target.alertId!, text);
    },
    onSuccess: () => (setSaved(true), qc.invalidateQueries({ queryKey: ["soc"] })),
  });
  const canExternal = can("soc:write") && o.external.length > 0 && !o.externalBlock;
  return (
    <div className="rounded-lg border border-slate-200 p-3" data-testid={`soc-q-${o.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-slate-800">{t(`soc.q.${o.id}`)}</span>
        <span className="ml-auto" />
        <Button onClick={() => ask.mutate()} disabled={ask.isPending} data-testid={`soc-q-ask-${o.id}`}>
          {ask.isPending ? t("soc.q.asking") : t("soc.q.ask")}
        </Button>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1 text-xs">
        <span className="text-slate-500">{t("soc.q.localSources")}:</span>
        {o.local.map((l) =>
          l.available ? (
            <Badge key={l.id} tone="green">
              {t(`soc.q.src.${l.id}`)}
            </Badge>
          ) : (
            <span key={l.id} className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-400" title={t("soc.q.notConfigured")}>
              {t(`soc.q.src.${l.id}`)}{" "}
              <Link to="/soc/{-$tab}" params={{ tab: "sources" } as never} className="text-brand-700 hover:underline">
                {t("soc.q.setup")}
              </Link>
            </span>
          ),
        )}
        {o.localAnalyzers.map((a) => (
          <Badge key={a.id} tone="green">
            {a.name}
          </Badge>
        ))}
      </div>
      {o.external.length > 0 && (
        <div className="mt-1.5 text-xs">
          {o.externalBlock ? (
            <span className="text-slate-500">{t(`soc.q.block.${o.externalBlock}`)}</span>
          ) : (
            canExternal && (
              <Checkbox
                checked={external}
                onChange={setExternal}
                label={t("soc.q.external", { list: o.external.map((a) => a.name).join(", ") })}
              />
            )
          )}
          {external && !o.externalBlock && <p className="mt-1 text-red-700">{t("soc.enr.externalWarn")}</p>}
        </div>
      )}
      <ErrorBox error={ask.error ?? save.error} />
      {ask.data && <Answer a={ask.data} />}
      {ask.data && (target.alertId || target.iocId) && can("soc:write") && (
        <div className="mt-2 flex items-center gap-2">
          <Button variant="secondary" onClick={() => save.mutate()} disabled={save.isPending || saved} data-testid={`soc-q-save-${o.id}`}>
            {target.iocId ? t("soc.q.saveIoc") : t("soc.q.saveAlert")}
          </Button>
          {saved && <SuccessBox>{t("soc.q.saved")}</SuccessBox>}
        </div>
      )}
    </div>
  );
}

type TT = ReturnType<typeof useT>;

/** Jedna věta shrnutí. */
export function summaryText(t: TT, s: SocQuestionSummary): string {
  if (s.kind === "verdict") {
    if (!s.of) return s.pending ? t("soc.q.sum.pending", { n: s.pending }) : t("soc.q.sum.noSource");
    const base = s.bad ? t("soc.q.sum.bad", { bad: s.bad, of: s.of, level: t(`soc.q.lvl.${s.level ?? "info"}`) }) : t("soc.q.sum.clean", { of: s.of });
    return [base, s.last ? t("soc.q.sum.last", { d: fmtDate(s.last) }) : "", s.pending ? t("soc.q.sum.pending", { n: s.pending }) : ""].filter(Boolean).join(" ");
  }
  if (s.kind === "hunt") return t("soc.q.sum.hunt", { days: s.days, total: s.total, agents: s.agents, contix: s.contix }) + (s.error ? ` ${t("soc.q.sum.huntPartial")}` : "");
  if (s.kind === "attack") return s.techniques.length ? t("soc.q.sum.attack", { list: s.techniques.join(", "), tactics: s.tactics.join(", ") || "—", alerts: s.alerts, hunts: s.hunts }) : t("soc.q.sum.attackNone");
  return t("soc.q.sum.exposure", { names: s.names.length, assets: s.assets.length }) + (s.external ? ` ${t("soc.q.sum.exposureExt", { bad: s.bad, of: s.external })}` : "");
}

function Answer({ a }: { a: SocQuestionAnswerDto }) {
  const t = useT();
  return (
    <div className="mt-2 rounded bg-slate-50 p-2.5" data-testid="soc-q-answer">
      <p className="text-sm font-medium text-slate-800">{summaryText(t, a.summary)}</p>
      {a.externalBlock && <p className="mt-1 text-xs text-amber-800">{t(`soc.q.block.${a.externalBlock}`)}</p>}
      <ul className="mt-1.5 space-y-1 text-xs text-slate-600">
        {a.sources.map((s, i) => (
          <li key={i} className="flex flex-wrap items-center gap-1.5">
            <Badge tone={s.reach === "local" ? "green" : "red"}>{s.id === "cortex" ? s.name : t(`soc.q.src.${s.id}`)}</Badge>
            {s.status === "done" && s.verdict && <Badge tone={levelTone[s.verdict]}>{t(`soc.q.lvl.${s.verdict}`)}</Badge>}
            {s.status !== "done" && <span className="text-slate-500">{t(`soc.q.st.${s.status}`)}</span>}
            <span>{factsText(t, s)}</span>
            {s.error && s.error !== "guard" && s.error !== "perm" && <span className="text-amber-800">{s.error}</span>}
            {s.error === "guard" && <span className="text-slate-500">{t("soc.q.block.guard")}</span>}
            {s.error === "perm" && <span className="text-slate-500">{t("soc.q.perm")}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function factsText(t: TT, s: SocQuestionSource): string {
  const f = s.facts;
  const list = (k: string) => (Array.isArray(f[k]) ? (f[k] as string[]) : []);
  switch (s.id) {
    case "ti":
      return s.status === "done" ? [t("soc.q.f.ti", { n: Number(f.hits) || 0 }), list("threats").join(", "), list("sources").join(", "), f.own ? t("soc.q.f.own") : ""].filter(Boolean).join(" · ") : "";
    case "misp":
      return s.status === "done" ? t("soc.q.f.misp", { n: Number(f.events) || 0 }) : "";
    case "hunt":
      return [t("soc.q.sum.hunt", { days: Number(f.days) || 0, total: Number(f.total) || 0, agents: Number(f.agents) || 0, contix: Number(f.contix) || 0 }), list("top").join(", ")].filter(Boolean).join(" · ");
    case "attack":
      return list("techniques").join(", ");
    case "surface":
      return [list("names").join(", "), list("assets").length ? t("soc.q.f.assets", { list: list("assets").join(", ") }) : ""].filter(Boolean).join(" · ") || t("soc.q.f.nothing");
    default:
      return list("taxonomies").join(", ");
  }
}

export type { SocQuestionId };
