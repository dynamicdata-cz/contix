import { controlsNav } from "@/components/moduleNav";
import { FrameworkOptions, useTrackedFrameworks } from "@/components/frameworkOptions";
import { FrameworkBadge } from "@/components/frameworkBadge";
import { useT } from "@/lib/i18n";
import { useDecree } from "@/lib/regime";
import { LinkedDocsInline } from "@/components/linkedDocs";
import { NeedsCompany, useGroupView } from "@/components/company";
import { DocumentVersions } from "@/components/documents";
import { ComplianceBadge, ComplianceBar, ComplianceLegend, ControlStatusBadge, ScoreValue, SignalsBadge, SignalsList } from "@/components/compliance";
import { PositionSelect } from "@/components/pickers";
import { askConfirm, toast } from "@/components/ui/overlay";
import { Badge, Button, Card, Checkbox, EmptyState, ErrorBox, Field, Input, Modal, PageHeader, Select, Textarea } from "@/components/ui";
import { api } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { fmtDay } from "@/lib/utils";
import {
  complianceScore,
  COMPLIANCE,
  CONTROL_LABELS,
  emptyComplianceCounts,
  FRAMEWORKS,
  type Compliance,
  type FrameworkId,
  type RequirementRow,
} from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Download, Wand2 } from "lucide-react";
import { useMemo, useState } from "react";

export function SoaPage() {
  const t = useT();
  const group = useGroupView();
  if (group)
    return (
      <>
        <PageHeader nav={controlsNav(t)} badge={<FrameworkBadge />} title={t("soa.prohlaseniOAplikovatelnosti")} />
        <NeedsCompany what={t("soa.prohlaseniOAplikovatelnostiPrehledBezpec")}>{null}</NeedsCompany>
      </>
    );
  return <SoaInner />;
}

function SoaInner() {
  const t = useT();
  const search = useSearch({ strict: false }) as { framework?: FrameworkId; section?: string };
  const nav = useNavigate();
  const decree = useDecree();
  const framework: FrameworkId = search.framework ?? decree;
  const section = search.section ?? "";
  const [q, setQ] = useState("");
  const [onlyGaps, setOnlyGaps] = useState(false);
  const [editing, setEditing] = useState<RequirementRow | null>(null);
  const reqs = useQuery({ queryKey: ["controls", "requirements", framework], queryFn: () => api.controls.requirements({ framework }) });
  const fw = FRAMEWORKS.find((f) => f.id === framework)!;
  const setSearch = (s: { framework?: FrameworkId; section?: string }) => nav({ to: "/controls/soa", search: { framework, section: section || undefined, ...s } });

  const sections = useMemo(() => [...new Map((reqs.data ?? []).map((r) => [r.section, r.sectionTitle])).entries()], [reqs.data]);
  const rows = (reqs.data ?? []).filter(
    (r) =>
      (!section || r.section === section) &&
      (!onlyGaps || (r.applicable && r.compliance !== "compliant")) &&
      (!q || `${r.ref} ${r.lead ?? ""} ${r.text} ${r.points.join(" ")}`.toLowerCase().includes(q.toLowerCase())),
  );
  const counts = emptyComplianceCounts();
  for (const r of rows) counts[r.compliance]++;
  const isDecree = framework === "cz409" || framework === "cz410" || framework === "zkb";

  return (
    <>
      <PageHeader nav={controlsNav(t)}
        title={framework === "cz410" ? t("soa.overview") : t("soa.prohlaseniOAplikovatelnosti")}
        subtitle={
          framework === "cz410"
            ? t("soa.3Odst2APriloha")
            : framework === "cz409"
              ? t("soa.8Odst1PismF")
              : t("soa.posouzeniPozadavkuAMiryShody", { name: fw.name })
        }
        actions={
          <a href={api.controls.soaCsvUrl(framework)}>
            <Button variant="secondary">
              <Download size={16} /> {t("soa.exportCsv")}
            </Button>
          </a>
        }
      />
      <ErrorBox error={reqs.error} />
      <SoaTabs framework={framework} primary={decree} onPick={(f) => setSearch({ framework: f, section: undefined })} />
      {framework !== decree && <SoaPrefillBanner framework={framework} source={decree} />}
      <DocumentVersions kind="soa" framework={framework} writePerm="controls:write" />
      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Select className="w-64" value={framework} onChange={(e) => setSearch({ framework: e.target.value as FrameworkId, section: undefined })} aria-label={t("soa.tabs.other")}>
            <FrameworkOptions label="name" />
          </Select>
          <Select className="w-64" value={section} onChange={(e) => setSearch({ section: e.target.value || undefined })}>
            <option value="">{t("soa.vsechnyOddily")}</option>
            {sections.map(([s, tx]) => (
              <option key={s} value={s}>
                {s} {tx}
              </option>
            ))}
          </Select>
          <Input className="max-w-xs" placeholder={t("soa.hledatVTextu")} value={q} onChange={(e) => setQ(e.target.value)} />
          <Checkbox checked={onlyGaps} onChange={setOnlyGaps} label={t("soa.jenNesplnene")} />
          <div className="ml-auto text-right">
            <div className="text-xs text-slate-500">{t("soa.miraShodyVyber")}</div>
            <ScoreValue score={complianceScore(counts)} className="text-lg" />
          </div>
        </div>
        <div className="mt-3 space-y-2">
          <ComplianceBar counts={counts} />
          <ComplianceLegend counts={counts} />
        </div>
        {!fw.fullText && (
          <p className="mt-3 text-xs text-slate-500">
            {framework === "iso9001"
              ? t("soa.iso90012015CislaKapitol")
              : framework === "iso27001"
              ? t("soa.nazvyOpatreniIsoIec27001")
              : framework === "soc2"
                ? t("soa.soc2IdentifikatoryTrustServices")
                : framework === "cis8"
                  ? t("soa.cisNote")
                  : fw.custom
                    ? t("soa.customNote", { source: fw.source || fw.name })
                    : t("soa.uDoraJsouUvedenyUredni")}
          </p>
        )}
      </Card>

      <Card className="overflow-x-auto">
        {rows.length === 0 ? (
          <EmptyState>{t("soa.zadnePozadavkyNeodpovidajiFiltru")}</EmptyState>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-40 px-5 py-2">{t("soa.col.provision")}</th>
                <th className="px-3 py-2">{t("soa.col.requirement")}</th>
                <th className="w-36 px-3 py-2">{t("soa.shoda")}</th>
                <th className="w-64 px-3 py-2">{t("soa.opatreniZpusobPlneni")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <FragmentRow key={r.id} r={r} showHeader={i === 0 || rows[i - 1]!.section !== r.section} onEdit={() => setEditing(r)} isDecree={isDecree} />
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {editing && <AssessModal row={editing} onClose={() => setEditing(null)} framework={framework} />}
    </>
  );
}

function FragmentRow({ r, showHeader, onEdit, isDecree }: { r: RequirementRow; showHeader: boolean; onEdit: () => void; isDecree: boolean }) {
  const t = useT();
  return (
    <>
      {showHeader && (
        <tr className="border-t border-slate-200 bg-slate-50/60">
          <td colSpan={4} className="px-5 py-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
            {r.section} {r.sectionTitle}
          </td>
        </tr>
      )}
      <tr className="cursor-pointer border-t border-slate-100 align-top hover:bg-slate-50" onClick={onEdit}>
        <td className="px-5 py-2.5 font-mono text-xs text-slate-600">{r.ref}</td>
        <td className="px-3 py-2.5">
          {r.lead && isDecree && <div className="text-xs text-slate-400">{r.lead} …</div>}
          <div className={r.applicable ? "text-slate-800" : "text-slate-400 line-through"}>{r.text}</div>
          {r.points.length > 0 && (
            <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
              {r.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          {(r.level || r.guidance) && (
            <div className="mt-1 text-xs text-slate-500">
              {r.level && <span className="mr-2 rounded bg-slate-100 px-1.5 py-0.5">{r.level}</span>}
              {r.guidance && <span className="line-clamp-2">{r.guidance}</span>}
            </div>
          )}
          {!r.applicable && r.justification && <div className="mt-1 text-xs text-slate-600">{t("soa.oduvodneni", { justification: r.justification })}</div>}
        </td>
        <td className="px-3 py-2.5">
          <ComplianceBadge c={r.compliance} />
          <SignalsBadge s={r.signals} atRisk={r.atRisk} />
          {r.manualCompliance && r.manualCompliance !== r.derivedCompliance && (
            <div className="mt-1 text-[11px] text-slate-500" title={t("soa.rucniPosouzeniPrebijiStavOdvozeny")}>
              {t("soa.rucneZOpatreni", { p: CONTROL_LABELS.compliance[r.derivedCompliance].toLowerCase() })}
            </div>
          )}
          {r.dueDate && <div className="mt-1 text-[11px] text-slate-500">{t("soa.termin", { p: fmtDay(r.dueDate) })}</div>}
        </td>
        <td className="px-3 py-2.5">
          <div className="flex flex-wrap gap-1">
            {r.controls.map((c) => (
              <Link
                key={c.id}
                to="/controls/$controlId"
                params={{ controlId: c.id }}
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs hover:border-brand-300"
              >
                {c.code ?? c.name}
                {c.inherited && <span className="text-[10px] text-slate-500" title={t("soa.inheritedHint")}>{t("soa.inherited")}</span>}
                <ControlStatusBadge s={c.status} />
              </Link>
            ))}
          </div>
          {r.applicable && (
            <div className={`mt-1 text-[11px] ${r.evidenceCount ? "text-slate-500" : "text-amber-700"}`}>{r.evidenceCount ? t("soa.dukazy", { evidenceCount: r.evidenceCount }) : t("soa.bezDukazu")}</div>
          )}
          {r.applicable && !!r.documents?.length && (
            <div className="mt-0.5 text-[11px] text-slate-500" data-testid="soa-docs">
              {t("soa.dolozenoDokumentem")}{" "}
              {r.documents.map((d, i) => (
                <span key={d.id}>
                  {i > 0 && ", "}
                  <Link to="/policies/$policyId" params={{ policyId: d.id }} onClick={(e) => e.stopPropagation()} className="text-brand-700 hover:underline">
                    {d.code ? `${d.code} ` : ""}
                    {d.title}
                  </Link>
                </span>
              ))}
            </div>
          )}
          <AdoptButtons r={r} />
          {r.implementationNote && <div className="mt-1 text-xs text-slate-600">{r.implementationNote}</div>}
          {r.ownerPositionName && <div className="mt-1 text-[11px] text-slate-500">{t("soa.odpovida", { ownerPositionName: r.ownerPositionName })}</div>}
        </td>
      </tr>
    </>
  );
}

function AssessModal({ row, onClose, framework }: { row: RequirementRow; onClose: () => void; framework: FrameworkId }) {
  const t = useT();
  const can = useCan();
  const qc = useQueryClient();
  const edit = can("controls:write");
  const [f, setF] = useState({
    applicable: row.applicable,
    justification: row.justification ?? "",
    compensating: row.compensating ?? "",
    compliance: row.manualCompliance as Compliance | null,
    implementationNote: row.implementationNote ?? "",
    priority: row.priority,
    dueDate: row.dueDate,
    ownerPositionId: row.ownerPositionId,
  });
  const save = useMutation({
    mutationFn: () =>
      api.controls.assess(row.id, {
        ...f,
        justification: f.justification || null,
        compensating: f.compensating || null,
        implementationNote: f.implementationNote || null,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["controls"] });
      onClose();
    },
  });
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={`${row.ref} – ${row.sectionTitle}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {edit ? t("common.cancelAction") : t("common.close")}
          </Button>
          {edit && (
            <Button disabled={save.isPending || (!f.applicable && !f.justification.trim())} onClick={() => save.mutate()}>
              {t("soa.ulozitPosouzeni")}
            </Button>
          )}
        </>
      }
    >
      <ErrorBox error={save.error} />
      <div className="rounded-md bg-slate-50 p-3 text-sm">
        {row.lead && <div className="text-xs text-slate-500">{row.lead} …</div>}
        <div>{row.text}</div>
        {row.points.map((p) => (
          <div key={p} className="text-xs text-slate-600">
            {p}
          </div>
        ))}
      </div>
      <fieldset disabled={!edit} className="space-y-4">
        <Checkbox checked={f.applicable} onChange={(v) => setF({ ...f, applicable: v })} label={t("soa.pozadavekJeAplikovanUplatnovan")} hint={t("soa.8Odst4OpatreniLze")} />
        {!f.applicable && (
          <>
            <Field label={t("soa.oduvodneniNeaplikovaniPovinne")}>
              <Textarea rows={2} value={f.justification} onChange={(e) => setF({ ...f, justification: e.target.value })} />
            </Field>
            <Field label={t("soa.prijataNahradniBezpecnostniOpatreni")}>
              <Textarea rows={2} value={f.compensating} onChange={(e) => setF({ ...f, compensating: e.target.value })} />
            </Field>
          </>
        )}
        {f.applicable && (
          <>
            <div>
              <div className="mb-1 text-sm font-medium text-slate-700">{t("soa.navazanaOpatreni")}</div>
              {row.controls.length === 0 ? (
                <p className="text-sm text-slate-500">{t("soa.zadnePozadavekNamapujteNaOpatreni")}</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {row.controls.map((c) => (
                    <Link key={c.id} to="/controls/$controlId" params={{ controlId: c.id }} className="inline-flex items-center gap-1 rounded border border-slate-200 px-1.5 py-0.5 text-xs">
                      {c.code} {c.name}
                      {c.inherited && <span className="text-[10px] text-slate-500" title={t("soa.inheritedHint")}>{t("soa.inherited")}</span>}
                      <ControlStatusBadge s={c.status} />
                    </Link>
                  ))}
                </div>
              )}
              <p className="mt-1 text-xs text-slate-500">{t("soa.odvozenaMiraShodyZOpatreni", { p: t.lbl(CONTROL_LABELS.compliance[row.derivedCompliance]) })}</p>
              {row.signals && (
                <div className="mt-2">
                  <SignalsList s={row.signals} />
                </div>
              )}
            </div>
            <LinkedDocsInline kind="requirement" id={row.id} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("soa.rucniPosouzeniMiryShody")} hint={t("soa.prazdneOdvoditZOpatreni")}>
                <Select value={f.compliance ?? ""} onChange={(e) => setF({ ...f, compliance: (e.target.value || null) as Compliance | null })}>
                  <option value="">{t("soa.odvoditZOpatreni")}</option>
                  {COMPLIANCE.filter((c) => c !== "not_applicable").map((c) => (
                    <option key={c} value={c}>
                      {t.lbl(CONTROL_LABELS.compliance[c])}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("soa.prioritaZavedeniPrilC1")}>
                <Select value={f.priority ?? ""} onChange={(e) => setF({ ...f, priority: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">—</option>
                  {[1, 2, 3, 4].map((p) => (
                    <option key={p} value={p}>
                      {t.lbl(CONTROL_LABELS.priority[p])}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("soa.410.col.due")}>
                <Input type="date" value={f.dueDate ?? ""} onChange={(e) => setF({ ...f, dueDate: e.target.value || null })} />
              </Field>
              <Field label={t("soa.odpovednostFunkcniMisto")}>
                <PositionSelect value={f.ownerPositionId ?? null} onChange={(v) => setF({ ...f, ownerPositionId: v })} />
              </Field>
            </div>
            <Field label={t("soa.zpusobPlneni")} hint={t("soa.proProhlaseniOAplikovatelnostiNevyplneno")}>
              <Textarea rows={3} value={f.implementationNote} onChange={(e) => setF({ ...f, implementationNote: e.target.value })} />
            </Field>
          </>
        )}
      </fieldset>
      {framework === "cz410" && <Badge tone="blue">{t("soa.prehledBezpecnostnichOpatreniUchovavejte")}</Badge>}
    </Modal>
  );
}

/**
 * Záložky samostatných prohlášení (v1.223): regulatorní rámec první, pak sledované standardy. Každý rámec má vlastní
 * aplikovatelnost, zdůvodnění a export; stojí na stejných opatřeních.
 */
function SoaTabs({ framework, primary, onPick }: { framework: FrameworkId; primary: FrameworkId; onPick: (f: FrameworkId) => void }) {
  const t = useT();
  const tracked = useTrackedFrameworks();
  const list = [primary, ...FRAMEWORKS.filter((f) => tracked.has(f.id) && f.id !== primary).map((f) => f.id)];
  if (!list.includes(framework)) list.push(framework);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2" role="tablist" data-testid="soa-tabs">
      {list.map((id) => {
        const f = FRAMEWORKS.find((x) => x.id === id);
        const on = id === framework;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onPick(id)}
            data-testid={`soa-tab-${id}`}
            className={`rounded-full border px-3 py-1.5 text-sm ${on ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}
          >
            {f?.shortName ?? id}
            {id === primary && <span className={`ml-1.5 text-xs ${on ? "text-brand-100" : "text-slate-500"}`}>{t("soa.tabs.regulatory")}</span>}
          </button>
        );
      })}
      <Link to="/admin/settings" className="ml-1 text-xs text-brand-700 hover:underline">
        {t("soa.tabs.add")}
      </Link>
    </div>
  );
}

/** Převzetí z regulatorního rámce do prohlášení jiného rámce – náhled a potvrzení (v1.223). */
function SoaPrefillBanner({ framework, source }: { framework: FrameworkId; source: FrameworkId }) {
  const t = useT();
  const can = useCan();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const preview = useMutation({ mutationFn: () => api.controls.soaPrefill({ framework, apply: false }) });
  const apply = useMutation({
    mutationFn: () => api.controls.soaPrefill({ framework, apply: true }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["controls"] });
      setOpen(false);
    },
  });
  const srcName = FRAMEWORKS.find((f) => f.id === source)?.shortName ?? source;
  const fwName = FRAMEWORKS.find((f) => f.id === framework)?.shortName ?? framework;
  const p = preview.data;
  return (
    <Card className="mb-4 flex flex-wrap items-center gap-3 p-4" data-testid="soa-prefill">
      <p className="flex-1 text-sm text-slate-700">{t("soa.prefill.intro", { fw: fwName, src: srcName })}</p>
      {can("controls:write") && (
        <Button
          variant="secondary"
          onClick={() => {
            setOpen(true);
            preview.mutate();
          }}
          data-testid="soa-prefill-open"
        >
          <Wand2 size={16} /> {t("soa.prefill.button", { src: srcName })}
        </Button>
      )}
      {open && (
        <Modal
          open
          onClose={() => setOpen(false)}
          title={t("soa.prefill.title", { fw: fwName, src: srcName })}
          footer={
            <Button onClick={() => apply.mutate()} disabled={!p || (!p.linkCount && !p.notApplicable.length) || apply.isPending} data-testid="soa-prefill-apply">
              {t("soa.prefill.apply")}
            </Button>
          }
        >
          <ErrorBox error={preview.error ?? apply.error} />
          {!p ? (
            <p className="text-sm text-slate-500">{t("soa.prefill.loading")}</p>
          ) : (
            <div className="space-y-3 text-sm" data-testid="soa-prefill-preview">
              <p>{t("soa.prefill.summary", { links: String(p.linkCount), controls: String(p.links.length), na: String(p.notApplicable.length), unmapped: String(p.unmapped) })}</p>
              {p.links.length > 0 && (
                <div>
                  <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{t("soa.prefill.links")}</div>
                  <ul className="max-h-56 space-y-1 overflow-y-auto text-xs">
                    {p.links.map((l) => (
                      <li key={l.controlId}>
                        <span className="font-medium">
                          {l.code} {l.name}
                        </span>{" "}
                        → {l.add.map((a) => a.ref).join(", ")}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {p.notApplicable.length > 0 && (
                <div>
                  <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{t("soa.prefill.na")}</div>
                  <ul className="max-h-40 space-y-1 overflow-y-auto text-xs">
                    {p.notApplicable.map((n) => (
                      <li key={n.requirementId}>
                        <span className="font-medium">{n.ref}</span> – {n.justification}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-xs text-slate-500">{t("soa.prefill.note")}</p>
            </div>
          )}
        </Modal>
      )}
    </Card>
  );
}

/**
 * Převzetí ručního posouzení do opatření (v1.244, ADR-316): když se ruční posouzení požadavku liší od stavu opatření,
 * nabídne se jedním krokem přenést do opatření (stav, ručně psaný způsob plnění, vlastník).
 */
function AdoptButtons({ r }: { r: RequirementRow }) {
  const t = useT();
  const can = useCan();
  const qc = useQueryClient();
  const adopt = useMutation({
    mutationFn: (id: string) => api.controls.adoptAssessments(id),
    onSuccess: (x) => {
      toast(
        [
          x.status ? t("soa.adopt.status", { s: CONTROL_LABELS.status[x.status] }) : "",
          x.appended ? t("soa.adopt.texts", { n: x.appended }) : "",
          x.owner ? t("soa.adopt.owner") : "",
          x.cleared ? t("soa.adopt.cleared", { n: x.cleared }) : "",
        ]
          .filter(Boolean)
          .join(" ") || t("soa.adopt.nothing"),
      );
      qc.invalidateQueries({ queryKey: ["controls"] });
      qc.invalidateQueries({ queryKey: ["soa"] });
    },
  });
  const mismatch = !!r.manualCompliance && r.manualCompliance !== r.derivedCompliance;
  const own = r.controls.filter((c) => !c.inherited);
  if (!can("controls:write") || !r.applicable || !own.length || !mismatch) return null;
  return (
    <div className="mt-1.5 space-y-1" onClick={(e) => e.stopPropagation()}>
      {mismatch && <div className="text-[11px] text-amber-800">{t("soa.adopt.mismatch", { manual: CONTROL_LABELS.compliance[r.manualCompliance!].toLowerCase(), derived: CONTROL_LABELS.compliance[r.derivedCompliance].toLowerCase() })}</div>}
      {own.map((c) => (
        <Button
          key={c.id}
          variant="secondary"
          className="px-2 py-1 text-[11px]"
          data-testid="soa-adopt"
          disabled={adopt.isPending}
          onClick={async () => (await askConfirm(t("soa.adopt.confirm", { c: c.code ?? c.name }), { confirmLabel: t("soa.adopt.button", { c: c.code ?? c.name }) })) && adopt.mutate(c.id)}
        >
          {t("soa.adopt.button", { c: c.code ?? c.name })}
        </Button>
      ))}
      <ErrorBox error={adopt.error} />
    </div>
  );
}
