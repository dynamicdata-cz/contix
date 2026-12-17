/** Rozsah platnosti dokumentu ve skupině (v1.200, ADR-283): jen vlastní společnost / celá skupina / vybrané společnosti. */
import { Button, Checkbox, ErrorBox, Modal } from "@/components/ui";
import { api } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { policyScopeOf, type PolicyDetail, type PolicyScope } from "@contix/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Building, Layers } from "lucide-react";
import { useState } from "react";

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
  );
}
