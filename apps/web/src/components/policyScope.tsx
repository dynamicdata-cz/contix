/** Rozsah platnosti dokumentu ve skupině (v1.200, ADR-283): jen vlastní společnost / celá skupina / vybrané společnosti. */
import { AudienceEditor, audienceSummary } from "@/components/audience";
import { Button, Checkbox, ErrorBox, Modal } from "@/components/ui";
import { api } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { EMPTY_AUDIENCE, policyScopeOf, requirementsOf, type Audience, type PolicyDetail, type PolicyScope } from "@contix/shared";
import { IdMultiSelect } from "@/components/pickers";
import { useDecree } from "@/lib/regime";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Building, Layers, Users } from "lucide-react";
import { useMemo, useState } from "react";

export function PolicyScopeCard({ p }: { p: PolicyDetail }) {
  const t = useT();
  const me = useMe();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const cur = policyScopeOf(p);
  const [mode, setMode] = useState<PolicyScope>(cur);
  const [sel, setSel] = useState<string[]>(p.sharedWith);
  const [confirm, setConfirm] = useState(false);
  const save = useMutation({
    mutationFn: () => api.policies.share(p.id, { companyIds: mode === "selected" ? sel : [], shareWithSubsidiaries: mode === "group", confirmRestricted: confirm }),
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ["policies"] });
      qc.setQueryData(["policies", "detail", d.id], d);
      setOpen(false);
    },
  });
  // ve skupině bez dalších společností (a u vlastního nesdíleného dokumentu) nemá karta co ukázat
  if (p.ownedHere && !p.canShare && cur === "own") return null;
  if (p.ownedHere && p.canShare && !p.shareTargets.length && cur === "own") return null;
  const name = (id: string) => me.companies.find((c) => c.id === id)?.name ?? t("psc.otherCompany");
  const owner = p.ownerCompanyName ?? name(p.companyId);
  const widening = mode === "group" || (mode === "selected" && sel.length > 0);
  const needConfirm = p.classification === "restricted" && widening;
  const targets = me.companies.filter((c) => p.shareTargets.includes(c.id));
  return (
    <>
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2.5 text-sm" data-testid="policy-scope">
      <Building size={14} className="text-slate-400" />
      <span className="text-slate-500">{t("psc.owner")}</span>
      <span className="font-medium text-slate-800">{owner}</span>
      <span className="text-slate-300">·</span>
      <Layers size={14} className="text-slate-400" />
      <span className="text-slate-500">{t("psc.validFor")}</span>
      <span className="font-medium text-slate-800" data-testid="policy-scope-mode">
        {t(`psc.mode.${cur}`)}
      </span>
      {cur !== "own" &&
        p.effectiveCompanies.map((id) => (
          <span key={id} className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
            {name(id)}
          </span>
        ))}
      {!p.ownedHere && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">{t("psc.readOnly", { owner })}</span>}
      {p.canShare && p.shareTargets.length > 0 && (
        <Button
          variant="secondary"
          className="ml-auto"
          onClick={() => {
            setMode(cur);
            setSel(p.sharedWith);
            setConfirm(false);
            setOpen(true);
          }}
        >
          <Layers size={14} /> {t("psc.edit")}
        </Button>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t("psc.title")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {t("common.cancelAction")}
            </Button>
            <Button disabled={save.isPending || (needConfirm && !confirm) || (mode === "selected" && !sel.length)} onClick={() => save.mutate()}>
              {t("usr.ulozit")}
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-500">{t("psc.hint", { owner })}</p>
        <div className="space-y-2" role="radiogroup" aria-label={t("psc.validFor")}>
          {(["own", "group", "selected"] as const).map((m) => (
            <label key={m} className="flex cursor-pointer items-start gap-2 text-sm">
              <input type="radio" name="policy-scope" className="mt-1" checked={mode === m} onChange={() => setMode(m)} />
              <span>
                <span className="font-medium text-slate-800">{t(`psc.mode.${m}`)}</span>
                <span className="block text-xs text-slate-500">{t(`psc.mode.${m}.h`)}</span>
              </span>
            </label>
          ))}
        </div>
        {mode === "selected" && (
          <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3" data-testid="policy-scope-companies">
            {targets.map((c) => (
              <div key={c.id} style={{ paddingLeft: c.depth * 16 }}>
                <Checkbox checked={sel.includes(c.id)} onChange={(v) => setSel((x) => (v ? [...x, c.id] : x.filter((y) => y !== c.id)))} label={c.name} />
              </div>
            ))}
          </div>
        )}
        {needConfirm && (
          <div className="mt-3 rounded-md bg-amber-50 p-3">
            <Checkbox checked={confirm} onChange={setConfirm} label={t("psc.confirmRestricted")} />
          </div>
        )}
        <ErrorBox error={save.error} />
      </Modal>
    </div>
    {p.scopeAudiences.length > 0 && <ScopeAudiences p={p} name={name} />}
    </>
  );
}

/** Okruh dotčených osob ve společnostech rozsahu platnosti (ADR-283, fáze 2): nastavuje cílová společnost. */
function ScopeAudiences({ p, name }: { p: PolicyDetail; name: (id: string) => string }) {
  const t = useT();
  const me = useMe();
  const qc = useQueryClient();
  const [edit, setEdit] = useState<{ companyId: string; audience: Audience; all: boolean } | null>(null);
  const [reqEdit, setReqEdit] = useState<{ companyId: string; ids: string[] } | null>(null);
  const decree = useDecree(me.activeCompanyId);
  const reqOptions = useMemo(() => requirementsOf(decree).map((r) => ({ id: r.id, label: `${r.ref} ${r.text.slice(0, 90)}` })), [decree]);
  const saveReq = useMutation({
    mutationFn: () => api.policies.scopeRequirements(p.id, reqEdit!.companyId, reqEdit!.ids),
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ["policies"] });
      qc.setQueryData(["policies", "detail", d.id], d);
      setReqEdit(null);
    },
  });
  const save = useMutation({
    mutationFn: () => api.policies.scopeAudience(p.id, edit!.companyId, edit!.all ? null : edit!.audience),
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ["policies"] });
      qc.setQueryData(["policies", "detail", d.id], d);
      setEdit(null);
    },
  });
  return (
    <div className="mb-4 rounded-md border border-slate-200 bg-white px-4 py-2.5 text-sm" data-testid="policy-scope-audiences">
      <div className="mb-1 flex items-center gap-2 text-slate-500">
        <Users size={14} className="text-slate-400" /> {t("psc.audiences")}
      </div>
      <ul className="space-y-1">
        {p.scopeAudiences.map((x) => (
          <li key={x.companyId} className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-slate-800">{name(x.companyId)}</span>
            <span className="text-slate-500">{x.audience ? audienceSummary(x.audience) : t("psc.allEmployees")}</span>
            {x.canEdit &&
              (me.activeCompanyId === x.companyId ? (
                <Button variant="ghost" className="ml-auto px-2 py-1 text-xs" onClick={() => setEdit({ companyId: x.companyId, audience: x.audience ?? { ...EMPTY_AUDIENCE, all: true }, all: !x.audience })}>
                  {t("psc.editAudience")}
                </Button>
              ) : (
                <span className="ml-auto text-xs text-slate-400">{t("psc.switchToEdit")}</span>
              ))}
            {me.activeCompanyId === x.companyId && (
              <div className="flex w-full flex-wrap items-center gap-2 pl-4 text-xs" data-testid="scope-requirements">
                <span className="text-slate-500">{t("psc.requirements")}:</span>
                <span className="text-slate-700">{x.requirements.length ? x.requirements.map((r) => r.ref).join(", ") : t("psc.noRequirements")}</span>
                {x.canEdit && (
                  <Button variant="ghost" className="ml-auto px-2 py-1 text-xs" onClick={() => setReqEdit({ companyId: x.companyId, ids: x.requirements.map((r) => r.id) })}>
                    {t("psc.editRequirements")}
                  </Button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {reqEdit && (
        <Modal
          open
          onClose={() => setReqEdit(null)}
          title={t("psc.requirementsTitle", { company: name(reqEdit.companyId) })}
          footer={
            <>
              <Button variant="secondary" onClick={() => setReqEdit(null)}>
                {t("common.cancelAction")}
              </Button>
              <Button disabled={saveReq.isPending} onClick={() => saveReq.mutate()}>
                {t("usr.ulozit")}
              </Button>
            </>
          }
        >
          <p className="mb-3 text-sm text-slate-500">{t("psc.requirementsHint")}</p>
          <IdMultiSelect
            value={reqEdit.ids}
            onChange={(v) => setReqEdit({ ...reqEdit, ids: v })}
            options={reqOptions}
            known={(p.scopeAudiences.find((x) => x.companyId === reqEdit.companyId)?.requirements ?? []).map((r) => ({ id: r.id, label: r.ref }))}
            placeholder={t("dms.pridatPozadavek")}
            emptyLabel={t("dms.zadnePozadavky")}
          />
          <ErrorBox error={saveReq.error} />
        </Modal>
      )}
      {edit && (
        <Modal
          open
          onClose={() => setEdit(null)}
          title={t("psc.audienceTitle", { company: name(edit.companyId) })}
          footer={
            <>
              <Button variant="secondary" onClick={() => setEdit(null)}>
                {t("common.cancelAction")}
              </Button>
              <Button disabled={save.isPending} onClick={() => save.mutate()}>
                {t("usr.ulozit")}
              </Button>
            </>
          }
        >
          <p className="mb-3 text-sm text-slate-500">{t("psc.audienceHint")}</p>
          <Checkbox checked={edit.all} onChange={(v) => setEdit({ ...edit, all: v })} label={t("psc.allEmployees")} />
          {!edit.all && (
            <div className="mt-3">
              <AudienceEditor value={edit.audience} onChange={(a) => setEdit({ ...edit, audience: a })} />
            </div>
          )}
          <ErrorBox error={save.error} />
        </Modal>
      )}
    </div>
  );
}
