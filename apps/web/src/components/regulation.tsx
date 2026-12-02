import { Badge, Button, Card, CardHeader, Checkbox, ErrorBox, Field, FormSection, Input, Select, Textarea } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useUrlParam } from "@/lib/urlState";
import { cn, fmtDate } from "@/lib/utils";
import {
  REGULATED_SERVICES,
  RS_SECTORS,
  SIZE_LABELS,
  evaluateRegulation,
  regulatedService,
  sizeFromInput,
  type EnterpriseSize,
  type RegimeLevel,
  type RegulationAssessmentDto,
  type ResLookupDto,
  type RsAnswer,
  type CompanyDto,
  type RegistrationData,
  type RegistrationDto,
} from "@contix/shared";
import { PositionSelect } from "@/components/pickers";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Database, Scale } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

/* ============================================================
 * Určení regulace (v1.61, ADR-156): RES (ČSÚ) → návrh služeb a velikosti → potvrzení podmínek přílohy
 * vyhl. 408/2025 → režim. Pro vlastní společnost (lze zapsat do profilu) i pro dodavatele.
 * ============================================================ */

const REGIME_TONE: Record<RegimeLevel | "none", "red" | "amber" | "slate"> = { higher: "red", lower: "amber", none: "slate" };

export function RegimeBadge({ regime }: { regime: RegimeLevel | "none" }) {
  const t = useT();
  return <Badge tone={REGIME_TONE[regime]}>{t(`rg.regime.${regime}`)}</Badge>;
}

const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

/** Administrace → Společnosti: výběr společnosti a její určení regulace. */
export function CompanyRegulationCard({ companies }: { companies: CompanyDto[] }) {
  const t = useT();
  // společnost v adrese (`?company=…#registrace`) – odkazy z Moje práce a e-mailů vedou rovnou sem (v1.139, ADR-229)
  const [urlId, setId] = useUrlParam<string>("company", "");
  const co = companies.find((c) => c.id === urlId) ?? companies[0];
  const id = co?.id ?? "";
  useEffect(() => {
    if (urlId && window.location.hash === "#registrace") document.getElementById("registrace")?.scrollIntoView({ block: "start" });
  }, [urlId]);
  if (!co) return null;
  return (
    <div className="mt-6">
      <div className="mb-2 flex items-center gap-2">
        <Select value={id} onChange={(e) => setId(e.target.value)} className="w-72" aria-label={t("br.company")}>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {" ".repeat(c.depth * 3)}
              {c.name}
            </option>
          ))}
        </Select>
        {co.pack === "cz" && <span className="text-xs text-slate-500">{t("rg.currentRegime")}: {t(`rg.regime.${co.regime}`)}</span>}
      </div>
      <RegulationCard subjectKind="company" subjectId={co.id} ico={co.ico ?? null} canEdit canApply={co.pack === "cz"} />
      {co.pack === "cz" && <RegistrationCard companyId={co.id} />}
    </div>
  );
}

const REG_STATUS_TONE = { not_required: "slate", to_notify: "red", notified: "green", changes_pending: "amber" } as const;
type RegForm = Omit<RegistrationData, "responsiblePositionId"> & { responsiblePositionId: string | null };

/** Ohlášení regulované služby NÚKIB (v1.63): podklad, stav ohlášení, změny k ohlášení se lhůtou. */
export function RegistrationCard({ companyId }: { companyId: string }) {
  const t = useT();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["registration", companyId], queryFn: () => api.regulation.registration(companyId) });
  const d = q.data;
  const [f, setF] = useState<RegForm | null>(null);
  const [notifiedAt, setNotifiedAt] = useState(new Date().toISOString().slice(0, 10));
  const [notifiedRef, setNotifiedRef] = useState("");
  /** Režim formuláře záznamu: nové ohlášení / ohlášení změny / oprava existujícího záznamu (v1.94). */
  const [mark, setMark] = useState<null | "new" | "change" | "fix">(null);
  const [rebase, setRebase] = useState(true);
  const [dec, setDec] = useState<{ deliveredAt: string; ref: string }>({ deliveredAt: "", ref: "" });
  useEffect(() => {
    if (d) {
      setF({ ...d.data });
      setDec({ deliveredAt: d.decision.deliveredAt ?? "", ref: d.decision.ref ?? "" });
    }
  }, [d]);
  const openMark = (m: "new" | "change" | "fix") => {
    setMark(m);
    setRebase(true);
    setNotifiedAt(m === "fix" && d?.notifiedAt ? d.notifiedAt : new Date().toISOString().slice(0, 10));
    setNotifiedRef(m === "fix" ? (d?.notifiedRef ?? "") : "");
  };
  const done = (x: RegistrationDto) => {
    qc.setQueryData(["registration", companyId], x);
    qc.invalidateQueries({ queryKey: ["obligations"] });
  };
  const save = useMutation({ mutationFn: () => api.regulation.saveRegistration(companyId, f!), onSuccess: done });
  const notified = useMutation({ mutationFn: () => api.regulation.notified(companyId, { notifiedAt, notifiedRef, rebase: mark !== "fix" || rebase }), onSuccess: (x) => { done(x); setMark(null); } });
  const clear = useMutation({ mutationFn: () => api.regulation.clearNotified(companyId), onSuccess: (x) => { done(x); setMark(null); } });
  const saveDec = useMutation({ mutationFn: () => api.regulation.saveDecision(companyId, { deliveredAt: dec.deliveredAt || null, ref: dec.ref }), onSuccess: done });
  const [rep, setRep] = useState<{ reportedAt: string; ref: string } | null>(null);
  const saveRep = useMutation({ mutationFn: (x: { reportedAt: string | null; ref: string }) => api.regulation.saveDataReport(companyId, x), onSuccess: (x) => { done(x); setRep(null); } });
  const upload = useMutation({ mutationFn: (file: File) => api.regulation.uploadDecision(companyId, file), onSuccess: done });
  const removeFile = useMutation({ mutationFn: () => api.regulation.removeDecisionFile(companyId), onSuccess: done });
  if (!d || !f) return null;
  const set = (k: keyof RegForm, v: string | null) => setF({ ...f, [k]: v });
  const field = (k: Exclude<keyof RegForm, "responsiblePositionId">, label: string, opts: { area?: boolean; span?: string; ph?: string } = {}) => (
    <Field label={label} className={opts.span}>
      {opts.area ? <Textarea rows={2} value={f[k] as string} onChange={(e) => set(k, e.target.value)} placeholder={opts.ph} /> : <Input value={f[k] as string} onChange={(e) => set(k, e.target.value)} placeholder={opts.ph} />}
    </Field>
  );
  return (
    <Card className="mt-6 scroll-mt-4" id="registrace" data-testid="registration-card">
      <CardHeader
        title={t("rg.reg.title")}
        subtitle={t("rg.reg.sub")}
        action={
          <div className="flex shrink-0 gap-2 whitespace-nowrap">
            <a href={api.regulation.registrationUrl(companyId, "html")} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50">
              {t("rg.reg.print")}
            </a>
            <a href={api.regulation.registrationUrl(companyId, "docx")} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50">
              Word
            </a>
          </div>
        }
      />
      <div className="space-y-4 p-5">
        <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="rg-reg-status">
          <Badge tone={REG_STATUS_TONE[d.status]}>{t(`rg.reg.status.${d.status}`)}</Badge>
          <RegimeBadge regime={d.regime} />
          {d.due && <span className="text-slate-600">{t("rg.reg.due", { date: d.due })}</span>}
          {d.notifiedAt && (
            <span className="text-xs text-slate-500">
              {t("rg.reg.notifiedAt", { date: d.notifiedAt })}
              {d.notifiedRef ? ` · ${d.notifiedRef}` : ""}
            </span>
          )}
        </div>
        {d.regimeMismatch && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="rg-reg-mismatch">
            {t("rg.reg.mismatch", { profile: t(`rg.regime.${d.regime}`), assessment: t(`rg.regime.${d.assessmentRegime ?? "none"}`) })}
          </p>
        )}
        {d.services.length > 0 && (
          <ul className="text-sm">
            {d.services.map((s) => (
              <li key={s.code}>
                <span className="font-mono text-xs text-slate-500">{s.code}</span> {s.name}
              </li>
            ))}
          </ul>
        )}
        {d.changes.length > 0 && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm" data-testid="rg-reg-changes">
            <p className="font-medium text-amber-900">{t("rg.reg.changes")}</p>
            <ul className="mt-1 space-y-0.5 text-xs text-amber-900">
              {d.changes.map((c) => (
                <li key={c.field}>
                  <b>{t.lbl(c.label)}:</b> {c.before || "—"} → {c.after || "—"}
                </li>
              ))}
            </ul>
          </div>
        )}
        {d.missing.length > 0 && <p className="text-sm text-amber-700">{t("rg.reg.missing", { list: d.missing.join(", ") })}</p>}
        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          <FormSection title={t("rg.reg.sec.provider")}>
            <div className="grid gap-4 sm:grid-cols-3">
              {field("statutoryBody", t("rg.reg.f.statutory"), { area: true, span: "sm:col-span-3", ph: t("rg.reg.f.statutoryPh") })}
              {field("dataBox", t("rg.reg.f.dataBox"))}
              {field("contactEmail", t("rg.reg.f.email"))}
              {field("contactPhone", t("rg.reg.f.phone"))}
            </div>
          </FormSection>
          <FormSection title={t("rg.reg.sec.officer")}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {field("kbName", t("rg.reg.f.kbName"))}
              {field("kbRole", t("rg.reg.f.kbRole"))}
              {field("kbEmail", t("rg.reg.f.kbEmail"))}
              {field("kbPhone", t("rg.reg.f.kbPhone"))}
            </div>
          </FormSection>
          <FormSection title={t("rg.reg.sec.extra")}>
            <div className="grid gap-4 sm:grid-cols-3">
              {field("ipRanges", t("rg.reg.f.ip"), { area: true, ph: "192.0.2.0/24" })}
              {field("domains", t("rg.reg.f.domains"), { area: true, ph: "example.cz" })}
              {field("memberStates", t("rg.reg.f.states"), { area: true })}
              <Field label={t("rg.reg.f.position")} hint={t("rg.reg.f.positionHint")}>
                <PositionSelect value={f.responsiblePositionId} onChange={(v) => set("responsiblePositionId", v)} ariaLabel={t("rg.reg.f.position")} />
              </Field>
              {field("note", t("rg.note"), { area: true, span: "sm:col-span-2" })}
            </div>
          </FormSection>
        </div>
        <ErrorBox error={save.error ?? notified.error ?? clear.error} />
        <div className="flex flex-wrap items-end gap-2">
          <Button onClick={() => save.mutate()} disabled={save.isPending} data-testid="rg-reg-save">
            {t("rg.reg.save")}
          </Button>
          {!mark && d.regime !== "none" && !d.notifiedAt && (
            <Button variant="secondary" onClick={() => openMark("new")} data-testid="rg-reg-mark">
              {t("rg.reg.mark")}
            </Button>
          )}
          {!mark && d.notifiedAt && (
            <>
              <Button variant="secondary" onClick={() => openMark("change")} data-testid="rg-reg-mark">
                {t("rg.reg.markChange")}
              </Button>
              <Button variant="secondary" onClick={() => openMark("fix")} data-testid="rg-reg-fix">
                {t("rg.reg.fix")}
              </Button>
              <Button
                variant="secondary"
                onClick={() => window.confirm(t("rg.reg.clearConfirm")) && clear.mutate()}
                disabled={clear.isPending}
                data-testid="rg-reg-clear"
              >
                {t("rg.reg.clear")}
              </Button>
            </>
          )}
        </div>
        {mark && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3" data-testid="rg-reg-mark-form">
            <p className="mb-2 text-sm font-medium text-slate-800">{t(`rg.reg.markTitle.${mark}`)}</p>
            <div className="flex flex-wrap items-end gap-2">
              <Field label={t("rg.reg.f.notifiedAt")}>
                <Input type="date" value={notifiedAt} onChange={(e) => setNotifiedAt(e.target.value)} />
              </Field>
              <Field label={t("rg.reg.f.ref")}>
                <Input value={notifiedRef} onChange={(e) => setNotifiedRef(e.target.value)} />
              </Field>
              <Button onClick={() => notified.mutate()} disabled={notified.isPending || !notifiedAt} data-testid="rg-reg-confirm">
                {t("rg.reg.confirm")}
              </Button>
              <Button variant="secondary" onClick={() => setMark(null)}>
                {t("common.cancelAction")}
              </Button>
            </div>
            {mark === "fix" && (
              <label className="mt-2 flex items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" className="mt-0.5" checked={rebase} onChange={(e) => setRebase(e.target.checked)} data-testid="rg-reg-rebase" />
                <span>
                  {t("rg.reg.rebase")}
                  <span className="block text-xs text-slate-500">{t("rg.reg.rebaseHint")}</span>
                </span>
              </label>
            )}
            {mark === "new" && <p className="mt-2 text-xs text-slate-500">{t("rg.reg.newHint")}</p>}
          </div>
        )}
        <div className="rounded-lg border border-slate-200 p-4" data-testid="rg-decision">
          <h3 className="text-sm font-semibold text-slate-800">{t("rg.dec.title")}</h3>
          <p className="mb-3 text-xs text-slate-500">{t("rg.dec.sub")}</p>
          <div className="flex flex-wrap items-end gap-2">
            <Field label={t("rg.dec.deliveredAt")}>
              <Input type="date" value={dec.deliveredAt} onChange={(e) => setDec({ ...dec, deliveredAt: e.target.value })} data-testid="rg-dec-date" />
            </Field>
            <Field label={t("rg.dec.ref")}>
              <Input value={dec.ref} onChange={(e) => setDec({ ...dec, ref: e.target.value })} />
            </Field>
            <Button variant="secondary" onClick={() => saveDec.mutate()} disabled={saveDec.isPending} data-testid="rg-dec-save">
              {t("rg.dec.save")}
            </Button>
          </div>
          {d.decision.measuresDue && (
            <p className={cn("mt-3 text-sm", d.decision.measuresDue < new Date().toISOString().slice(0, 10) ? "text-slate-600" : "font-medium text-slate-900")} data-testid="rg-dec-due">
              {d.decision.measuresDue < new Date().toISOString().slice(0, 10)
                ? t("rg.dec.duePast", { date: d.decision.measuresDue })
                : t("rg.dec.due", { date: d.decision.measuresDue, days: Math.ceil((Date.parse(d.decision.measuresDue) - Date.now()) / 86_400_000) })}
            </p>
          )}
          {d.decision.dataReportDue && (
            <div className="mt-3 rounded-md bg-slate-50 p-3 text-sm" data-testid="rg-data-report">
              <div className="font-medium text-slate-800">{t("rg.dr.title")}</div>
              {d.decision.dataReportedAt ? (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-slate-700">
                  <span data-testid="rg-dr-done">{t("rg.dr.done", { date: d.decision.dataReportedAt, ref: d.decision.dataReportedRef ?? "—" })}</span>
                  <Button variant="secondary" className="px-2 py-1 text-xs" onClick={() => window.confirm(t("rg.dr.clearConfirm")) && saveRep.mutate({ reportedAt: null, ref: "" })} disabled={saveRep.isPending}>
                    {t("rg.dr.clear")}
                  </Button>
                </div>
              ) : (
                <>
                  <p className={cn("mt-1", d.decision.dataReportDue < new Date().toISOString().slice(0, 10) ? "font-medium text-red-700" : "text-slate-700")} data-testid="rg-dr-due">
                    {d.decision.dataReportDue < new Date().toISOString().slice(0, 10) ? t("rg.dr.overdue", { date: d.decision.dataReportDue }) : t("rg.dr.due", { date: d.decision.dataReportDue })}
                  </p>
                  {rep ? (
                    <div className="mt-2 flex flex-wrap items-end gap-2">
                      <Field label={t("rg.dr.reportedAt")}>
                        <Input type="date" value={rep.reportedAt} onChange={(e) => setRep({ ...rep, reportedAt: e.target.value })} data-testid="rg-dr-date" />
                      </Field>
                      <Field label={t("rg.dr.ref")}>
                        <Input value={rep.ref} onChange={(e) => setRep({ ...rep, ref: e.target.value })} />
                      </Field>
                      <Button onClick={() => saveRep.mutate({ reportedAt: rep.reportedAt || null, ref: rep.ref })} disabled={!rep.reportedAt || saveRep.isPending} data-testid="rg-dr-save">
                        {t("rg.dr.save")}
                      </Button>
                      <Button variant="secondary" onClick={() => setRep(null)}>
                        {t("common.cancelAction")}
                      </Button>
                    </div>
                  ) : (
                    <Button variant="secondary" className="mt-2" onClick={() => setRep({ reportedAt: new Date().toISOString().slice(0, 10), ref: "" })} data-testid="rg-dr-mark">
                      {t("rg.dr.mark")}
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            {d.decision.file ? (
              <>
                <a href={api.regulation.decisionFileUrl(companyId)} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline" data-testid="rg-dec-file">
                  {d.decision.file.name}
                </a>
                <span className="text-xs text-slate-500">{Math.max(1, Math.round(d.decision.file.size / 1024))} kB</span>
                <Button variant="secondary" className="px-2 py-1 text-xs" onClick={() => window.confirm(t("rg.dec.removeConfirm")) && removeFile.mutate()} disabled={removeFile.isPending}>
                  {t("rg.dec.remove")}
                </Button>
              </>
            ) : (
              <label className="cursor-pointer rounded-lg border border-dashed border-slate-300 px-3 py-2 text-slate-600 hover:border-brand-400 hover:text-brand-700">
                {upload.isPending ? "…" : t("rg.dec.upload")}
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="sr-only"
                  data-testid="rg-dec-upload"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) upload.mutate(file);
                    e.target.value = "";
                  }}
                />
              </label>
            )}
          </div>
          <ErrorBox error={saveDec.error ?? saveRep.error ?? upload.error ?? removeFile.error} />
        </div>
        <p className="text-xs text-slate-500">{t("rg.reg.hint")}</p>
      </div>
    </Card>
  );
}

/** Karta s posledním posouzením a průvodcem nového. */
export function RegulationCard({ subjectKind, subjectId, ico, canEdit, canApply, className }: { subjectKind: "company" | "supplier"; subjectId: string; ico: string | null; canEdit: boolean; canApply?: boolean; className?: string }) {
  const t = useT();
  const list = useQuery({ queryKey: ["regulation", subjectKind, subjectId], queryFn: () => api.regulation.list(subjectKind, subjectId), enabled: !!subjectId });
  const [open, setOpen] = useState(false);
  const last = list.data?.[0] ?? null;
  useEffect(() => setOpen(false), [subjectId]);
  return (
    <Card className={className} data-testid="regulation-card">
      <CardHeader
        title={t("rg.title")}
        subtitle={subjectKind === "company" ? t("rg.subCompany") : t("rg.subSupplier")}
        action={
          canEdit && !open ? (
            <Button variant="secondary" onClick={() => setOpen(true)} data-testid="rg-new">
              <Scale size={14} /> <span className="whitespace-nowrap">{last ? t("rg.again") : t("rg.start")}</span>
            </Button>
          ) : undefined
        }
      />
      <ErrorBox error={list.error} />
      {!open && last && <Summary a={last} />}
      {!open && !last && !list.isLoading && <p className="px-5 pb-5 text-sm text-slate-500">{t("rg.none")}</p>}
      {open && <Wizard subjectKind={subjectKind} subjectId={subjectId} ico={ico} prev={last} canApply={!!canApply} onDone={() => setOpen(false)} />}
      {!open && (list.data?.length ?? 0) > 1 && (
        <details className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          <summary className="cursor-pointer">{t("rg.history", { n: list.data!.length - 1 })}</summary>
          <ul className="mt-2 space-y-1">
            {list.data!.slice(1).map((a) => (
              <li key={a.id}>
                {fmtDate(a.assessedAt)} · {t(`rg.regime.${a.result.regime}`)} · {a.size ? t.lbl(SIZE_LABELS[a.size]) : "—"} · {a.assessedByName ?? "—"}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}

function Summary({ a }: { a: RegulationAssessmentDto }) {
  const t = useT();
  const regulated = a.result.services.filter((s) => s.regime);
  return (
    <div className="space-y-2 px-5 pb-5 text-sm" data-testid="rg-summary">
      <div className="flex flex-wrap items-center gap-2">
        <RegimeBadge regime={a.result.regime} />
        {a.size && <span className="text-slate-600">{t.lbl(SIZE_LABELS[a.size])}</span>}
        <span className="text-xs text-slate-400">
          {t(`rg.basis.${a.sizeBasis}`)} · {fmtDate(a.assessedAt)} · {a.assessedByName ?? "—"}
          {a.applied && ` · ${t("rg.applied")}`}
        </span>
      </div>
      {regulated.length ? (
        <ul className="space-y-0.5">
          {regulated.map((s) => (
            <li key={s.code} className="flex gap-2">
              <span className="w-12 shrink-0 font-mono text-xs text-slate-500">{s.code}</span>
              <span className="min-w-0 flex-1">{regulatedService(s.code)?.name}</span>
              <span className="shrink-0 text-xs text-slate-500">{t(`rg.regime.${s.regime!}`)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-slate-500">{t("rg.noService")}</p>
      )}
      {a.note && <p className="whitespace-pre-wrap text-xs text-slate-500">{a.note}</p>}
    </div>
  );
}

function Wizard({ subjectKind, subjectId, ico: ico0, prev, canApply, onDone }: { subjectKind: "company" | "supplier"; subjectId: string; ico: string | null; prev: RegulationAssessmentDto | null; canApply: boolean; onDone: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [ico, setIco] = useState(prev?.ico ?? ico0 ?? "");
  const [res, setRes] = useState<ResLookupDto | null>((prev?.res as ResLookupDto | null) ?? null);
  const [staff, setStaff] = useState(prev?.staff != null ? String(prev.staff) : "");
  const [turnover, setTurnover] = useState(prev?.turnoverMCzk != null ? String(prev.turnoverMCzk) : "");
  const [balance, setBalance] = useState(prev?.balanceMCzk != null ? String(prev.balanceMCzk) : "");
  const [rate, setRate] = useState(prev?.eurRate != null ? String(prev.eurRate) : "");
  const [override, setOverride] = useState<EnterpriseSize | "">(prev?.sizeOverride ?? "");
  const [linked, setLinked] = useState(prev?.linkedNote ?? "");
  const [answers, setAnswers] = useState<RsAnswer[]>(prev?.services ?? []);
  const [note, setNote] = useState("");
  const [apply, setApply] = useState(canApply);
  const [browse, setBrowse] = useState(false);
  const lookup = useMutation({
    mutationFn: () => api.ares.res(ico.trim()),
    // návrhy se nezaškrtávají samy – CZ-NACE je jen vodítko (např. oddíl 62 odpovídá pěti službám)
    onSuccess: (d) => setRes(d),
  });
  const sz = sizeFromInput({ staff: num(staff), turnoverMCzk: num(turnover), balanceMCzk: num(balance), eurRate: num(rate), sizeOverride: override || null, resSize: res?.subject.sizeEstimate ?? null });
  const size = sz.size;
  const result = useMemo(() => evaluateRegulation(size, answers), [size, answers]);
  const selected = new Set(answers.map((a) => a.code));
  const toggle = (code: string, on: boolean) => setAnswers(on ? [...answers, { code, conds: {} }].sort((a, b) => cmp(a.code, b.code)) : answers.filter((a) => a.code !== code));
  const setCond = (code: string, id: string, v: boolean) => setAnswers(answers.map((a) => (a.code === code ? { ...a, conds: { ...a.conds, [id]: v } } : a)));
  const save = useMutation({
    mutationFn: () =>
      api.regulation.save({
        subjectKind,
        subjectId,
        ico: /^\d{8}$/.test(ico.trim()) ? ico.trim() : null,
        staff: num(staff),
        turnoverMCzk: num(turnover),
        balanceMCzk: num(balance),
        eurRate: num(rate),
        sizeOverride: override || null,
        resSize: res?.subject.sizeEstimate ?? null,
        linkedNote: linked,
        services: answers,
        note,
        apply: canApply && apply,
        res: res as unknown as Record<string, unknown> | null,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["regulation", subjectKind, subjectId] });
      if (canApply && apply) qc.invalidateQueries({ queryKey: ["companies"] });
      onDone();
    },
  });
  const suggested = res?.suggestions ?? [];
  return (
    <div className="space-y-5 border-t border-slate-100 p-5" data-testid="rg-wizard">
      {/* 1. RES */}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-800">{t("rg.step.res")}</h3>
        <div className="flex flex-wrap items-end gap-2">
          <Field label={t("rg.ico")}>
            <Input value={ico} onChange={(e) => setIco(e.target.value)} className="w-36" inputMode="numeric" />
          </Field>
          <Button variant="secondary" disabled={!/^\d{6,8}$/.test(ico.trim()) || lookup.isPending} onClick={() => lookup.mutate()} data-testid="rg-res">
            <Database size={14} /> {t("rg.loadRes")}
          </Button>
        </div>
        <ErrorBox error={lookup.error} />
        {res && (
          <div className="grid gap-x-6 gap-y-1 rounded-md bg-slate-50 p-3 text-sm sm:grid-cols-2" data-testid="rg-res-data">
            <div className="sm:col-span-2 font-medium text-slate-800">
              {res.subject.name} <span className="font-normal text-slate-500">· {res.subject.ico}</span>
            </div>
            <div>
              {t("rg.res.primary")}: <b>{res.subject.primaryNace ?? "—"}</b>
            </div>
            <div>
              {t("rg.res.employees")}: <b>{res.subject.employeeClassLabel ?? "—"}</b>
              {res.subject.sizeEstimate && <span className="text-slate-500"> → {t.lbl(SIZE_LABELS[res.subject.sizeEstimate])}</span>}
            </div>
            <div>
              {t("rg.res.esa")}: <b>{res.subject.esaSector ?? "—"}</b>
            </div>
            <div>
              {t("rg.res.founded")}: <b>{res.subject.foundedAt ?? "—"}</b>
            </div>
            <div className="sm:col-span-2 text-xs text-slate-500">
              {t("rg.res.nace")}: {res.subject.nace.join(", ") || "—"}
            </div>
          </div>
        )}
      </section>

      {/* 2. Velikost */}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-800">{t("rg.step.size")}</h3>
        <p className="text-xs text-slate-500">{t("rg.size.hint")}</p>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label={t("rg.size.staff")}>
            <Input value={staff} onChange={(e) => setStaff(e.target.value)} inputMode="numeric" placeholder={res?.subject.employeeClassLabel ?? ""} />
          </Field>
          <Field label={t("rg.size.turnover")}>
            <Input value={turnover} onChange={(e) => setTurnover(e.target.value)} inputMode="decimal" />
          </Field>
          <Field label={t("rg.size.balance")}>
            <Input value={balance} onChange={(e) => setBalance(e.target.value)} inputMode="decimal" />
          </Field>
          <Field label={t("rg.size.rate")} hint={t("rg.size.rateHint")}>
            <Input value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" placeholder="24,3" />
          </Field>
          <Field label={t("rg.size.override")}>
            <Select value={override} onChange={(e) => setOverride(e.target.value as EnterpriseSize | "")}>
              <option value="">{t("rg.size.auto")}</option>
              {(["micro", "small", "medium", "large"] as const).map((x) => (
                <option key={x} value={x}>
                  {t.lbl(SIZE_LABELS[x])}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("rg.size.linked")} className="sm:col-span-3">
            <Input value={linked} onChange={(e) => setLinked(e.target.value)} placeholder={t("rg.size.linkedPh")} />
          </Field>
        </div>
        <p className="text-sm" data-testid="rg-size">
          {size ? (
            <>
              <b>{t.lbl(SIZE_LABELS[size])}</b> <span className="text-xs text-slate-500">({t(`rg.basis.${sz.basis}`)})</span>
            </>
          ) : (
            <span className="text-amber-700">{t("rg.size.unknown")}</span>
          )}
        </p>
      </section>

      {/* 3. Služby */}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-800">{t("rg.step.services")}</h3>
        {suggested.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs text-slate-500">{t("rg.suggested")}</p>
            {suggested.map((x) => (
              <Checkbox
                key={x.code}
                checked={selected.has(x.code)}
                onChange={(v) => toggle(x.code, v)}
                label={
                  <span data-testid={`rg-sug-${x.code}`}>
                    <span className="font-mono text-xs text-slate-500">{x.code}</span> {regulatedService(x.code)?.name}
                    {x.primary && <span className="ml-1"><Badge tone="blue">{t("rg.primary")}</Badge></span>}
                  </span>
                }
                hint={x.via.join(", ")}
              />
            ))}
          </div>
        )}
        <button type="button" className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline" onClick={() => setBrowse(!browse)}>
          <ChevronRight size={14} className={browse ? "rotate-90" : ""} /> {t("rg.browse")}
        </button>
        {browse && (
          <div className="max-h-96 space-y-2 overflow-auto rounded-md border border-slate-200 p-3">
            {Object.entries(RS_SECTORS).map(([n, name]) => (
              <details key={n}>
                <summary className="cursor-pointer text-sm font-medium text-slate-700">
                  {n}. {name}
                </summary>
                <div className="mt-1 space-y-1 pl-4">
                  {REGULATED_SERVICES.filter((d) => d.sector === Number(n)).map((d) => (
                    <Checkbox key={d.code} checked={selected.has(d.code)} onChange={(v) => toggle(d.code, v)} label={<span><span className="font-mono text-xs text-slate-500">{d.code}</span> {d.name}</span>} />
                  ))}
                </div>
              </details>
            ))}
          </div>
        )}
        {answers.length > 0 && (
          <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
            {answers.map((a) => {
              const d = regulatedService(a.code)!;
              const r = result.services.find((x) => x.code === a.code)!;
              return (
                <div key={a.code} className="space-y-1.5 p-3 text-sm" data-testid={`rg-svc-${a.code}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-slate-500">{a.code}</span>
                    <span className="min-w-0 flex-1 font-medium">{d.name}</span>
                    {r.regime ? <RegimeBadge regime={r.regime} /> : <Badge>{t("rg.notRegulated")}</Badge>}
                  </div>
                  <p className="text-xs text-slate-500">
                    {t("rg.subject")}: {d.subject}
                  </p>
                  {(d.conds ?? []).map((cd) => (
                    <Checkbox key={cd.id} checked={!!a.conds[cd.id]} onChange={(v) => setCond(a.code, cd.id, v)} label={<span className="text-xs">{cd.text}</span>} />
                  ))}
                  <p className="text-xs text-slate-500">{r.reason}</p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Výsledek */}
      <section className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="rg-result">
          <span className="font-semibold">{t("rg.result")}</span> <RegimeBadge regime={result.regime} />
          {result.regime !== "none" && <span className="text-xs text-slate-500">{t(`rg.resultHint.${result.regime}`)}</span>}
        </div>
        <p className="text-xs text-slate-500">{t("rg.disclaimer")}</p>
        <Field label={t("rg.note")}>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder={t("rg.notePh")} />
        </Field>
        {canApply && <Checkbox checked={apply} onChange={setApply} label={t("rg.apply")} hint={t("rg.applyHint")} />}
        <ErrorBox error={save.error} />
        <div className="flex gap-2">
          <Button onClick={() => save.mutate()} disabled={save.isPending} data-testid="rg-save">
            {t("rg.save")}
          </Button>
          <Button variant="ghost" onClick={onDone}>
            {t("common.cancelAction")}
          </Button>
        </div>
      </section>
    </div>
  );
}

const cmp = (a: string, b: string) => {
  const [a1, a2] = a.split(".").map(Number);
  const [b1, b2] = b.split(".").map(Number);
  return a1! - b1! || a2! - b2!;
};
