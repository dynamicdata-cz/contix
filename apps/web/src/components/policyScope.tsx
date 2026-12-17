/** Rozsah platnosti dokumentu ve skupině (v1.200, ADR-283): jen vlastní společnost / celá skupina / vybrané společnosti. */
import { AudienceEditor, audienceSummary } from "@/components/audience";
import { Button, Checkbox, ErrorBox, Field, Input, Modal, Select } from "@/components/ui";
import { fmtDay } from "@/lib/utils";
import { api } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { EMPTY_AUDIENCE, policyScopeOf, requirementsOf, type Audience, type PolicyDetail, type PolicyScope } from "@contix/shared";
import { IdMultiSelect } from "@/components/pickers";
import { useDecree } from "@/lib/regime";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
  const [adopt, setAdopt] = useState<{ companyId: string; adoptedAt: string; adoptedByPolicyId: string; versionId: string; note: string } | null>(null);
  const ownDocs = useQuery({ queryKey: ["policies"], queryFn: () => api.policies.list(), enabled: !!adopt });
  const saveAdopt = useMutation({
    mutationFn: () => api.policies.adopt(p.id, adopt!.companyId, { adoptedAt: adopt!.adoptedAt, adoptedByPolicyId: adopt!.adoptedByPolicyId || null, versionId: adopt!.versionId || null, note: adopt!.note.trim() || null }),
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ["policies"] });
      qc.setQueryData(["policies", "detail", d.id], d);
      setAdopt(null);
    },
  });
  const removeAdopt = useMutation({
    mutationFn: (companyId: string) => api.policies.unadopt(p.id, companyId),
    onSuccess: (d) => qc.setQueryData(["policies", "detail", d.id], d),
  });
  const adoptable = p.versions.filter((v) => v.status === "approved" || v.status === "superseded");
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
            <div className="flex w-full flex-wrap items-center gap-2 pl-4 text-xs" data-testid="scope-adoption">
              <span className="text-slate-500">{t("psc.adoption")}:</span>
              {x.adoption ? (
                <span className={x.adoption.outdated ? "text-amber-700" : "text-slate-700"}>
                  {t("psc.adoptedOn", { date: fmtDay(x.adoption.adoptedAt) })}
                  {x.adoption.adoptedBy && ` – ${x.adoption.adoptedBy.code ? `${x.adoption.adoptedBy.code} ` : ""}${x.adoption.adoptedBy.title}`}
                  {" · "}
                  {x.adoption.version
                    ? x.adoption.outdated
                      ? t("psc.adoptedOutdated", { version: x.adoption.version, current: x.adoption.currentVersion ?? "?" })
                      : t("psc.adoptedVersion", { version: x.adoption.version })
                    : t("psc.adoptedCurrent")}
                </span>
              ) : (
                <span className="text-amber-700">{t("psc.notAdopted")}</span>
              )}
              {x.canEdit && me.activeCompanyId === x.companyId && (
                <span className="ml-auto flex gap-1">
                  <Button
                    variant="ghost"
                    className="px-2 py-1 text-xs"
                    onClick={() =>
                      setAdopt({ companyId: x.companyId, adoptedAt: x.adoption?.adoptedAt ?? new Date().toISOString().slice(0, 10), adoptedByPolicyId: x.adoption?.adoptedBy?.id ?? "", versionId: "", note: x.adoption?.note ?? "" })
                    }
                  >
                    {t("psc.recordAdoption")}
                  </Button>
                  {x.adoption && (
                    <Button variant="ghost" className="px-2 py-1 text-xs text-red-700" onClick={() => removeAdopt.mutate(x.companyId)}>
                      {t("psc.removeAdoption")}
                    </Button>
                  )}
                </span>
              )}
            </div>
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
      {adopt && (
        <Modal
          open
          onClose={() => setAdopt(null)}
          title={t("psc.adoptionTitle", { company: name(adopt.companyId) })}
          footer={
            <>
              <Button variant="secondary" onClick={() => setAdopt(null)}>
                {t("common.cancelAction")}
              </Button>
              <Button disabled={saveAdopt.isPending || !adopt.adoptedAt} onClick={() => saveAdopt.mutate()}>
                {t("usr.ulozit")}
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-slate-500">{t("psc.adoptionHint")}</p>
            <Field label={t("psc.adoptedAt")}>
              <Input type="date" value={adopt.adoptedAt} onChange={(e) => setAdopt({ ...adopt, adoptedAt: e.target.value })} />
            </Field>
            <Field label={t("psc.adoptedBy")}>
              <Select value={adopt.adoptedByPolicyId} onChange={(e) => setAdopt({ ...adopt, adoptedByPolicyId: e.target.value })}>
                <option value="">—</option>
                {(ownDocs.data ?? [])
                  .filter((d) => d.companyId === adopt.companyId)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code ? `${d.code} ` : ""}
                      {d.title}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label={t("psc.adoptedWhich")}>
              <Select value={adopt.versionId} onChange={(e) => setAdopt({ ...adopt, versionId: e.target.value })}>
                <option value="">{t("psc.adoptedCurrent")}</option>
                {adoptable.map((v) => (
                  <option key={v.id} value={v.id}>
                    {t("psc.adoptedVersion", { version: v.version })}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("psc.note")}>
              <Input value={adopt.note} maxLength={1000} onChange={(e) => setAdopt({ ...adopt, note: e.target.value })} />
            </Field>
          </div>
          <ErrorBox error={saveAdopt.error} />
        </Modal>
      )}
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
