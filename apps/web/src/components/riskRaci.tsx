/** RACI rizika (v1.246, ADR-318): karta v detailu rizika a sdílené prvky matice. */
import { Badge, Button, Card, CardHeader, ErrorBox, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { RACI_DEFAULT_CATEGORY, RACI_LETTERS, RACI_ROLES, raciError, type RaciEntries, type RaciHolder, type RaciRole } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

export const roleLabel = (t: ReturnType<typeof useT>, r: RaciRole) => t(`raci.role.${r}`);
export const catLabel = (t: ReturnType<typeof useT>, c: string) => (c === RACI_DEFAULT_CATEGORY ? t("raci.cat.default") : c);

export function Letter({ l }: { l: string | undefined | null }) {
  if (!l) return <span className="text-slate-300">–</span>;
  return <span className={cn("inline-block w-6 rounded font-semibold", l === "A" ? "bg-brand-600 text-white" : l === "R" ? "bg-brand-100 text-brand-800" : "bg-slate-100 text-slate-700")}>{l}</span>;
}

export function Holders({ h, optional }: { h: RaciHolder[]; optional?: boolean }) {
  const t = useT();
  if (!h.length) return <span className={optional ? "text-slate-400" : "text-amber-700"}>{optional ? t("raci.noneOptional") : t("raci.none")}</span>;
  return (
    <span className="text-slate-600">
      {h.map((x) => `${x.name}${x.users.length ? ` (${x.users.join(", ")})` : ""}`).join("; ")}
    </span>
  );
}

export function LetterSelect({ value, onChange, label }: { value: string | null; onChange: (v: (typeof RACI_LETTERS)[number] | null) => void; label: string }) {
  return (
    <Select className="w-16 py-1 text-xs" value={value ?? ""} aria-label={label} onChange={(x) => onChange((x.target.value || null) as never)}>
      <option value="">–</option>
      {RACI_LETTERS.map((l) => (
        <option key={l} value={l}>
          {l}
        </option>
      ))}
    </Select>
  );
}

export function RiskRaciCard({ riskId, canEdit }: { riskId: string; canEdit: boolean }) {
  const t = useT();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["risks", "raci", riskId], queryFn: () => api.risks.raci(riskId) });
  const [edit, setEdit] = useState<RaciEntries | null>(null);
  const done = (d: unknown) => (qc.setQueryData(["risks", "raci", riskId], d), setEdit(null));
  const save = useMutation({ mutationFn: (e: RaciEntries) => api.risks.setRaci(riskId, { entries: e }), onSuccess: done });
  const reset = useMutation({ mutationFn: () => api.risks.resetRaci(riskId), onSuccess: done });
  const d = q.data;
  if (!d) return null;
  const err = edit ? raciError(edit) : null;
  return (
    <Card className="overflow-hidden" data-testid="risk-raci">
      <CardHeader
        title={t("raci.cardTitle")}
        subtitle={d.fromTemplate ? t("raci.fromTemplate", { c: catLabel(t, d.category) }) : t("raci.ownVersion")}
        action={
          canEdit &&
          !edit && (
            <div className="flex gap-2">
              <Button variant="secondary" className="px-2.5 py-1 text-xs" data-testid="risk-raci-edit" onClick={() => setEdit(Object.fromEntries(d.rows.filter((r) => r.letter).map((r) => [r.role, r.letter])) as RaciEntries)}>
                {t("raci.editRisk")}
              </Button>
              {!d.fromTemplate && (
                <Button variant="secondary" className="px-2.5 py-1 text-xs" disabled={reset.isPending} onClick={() => reset.mutate()}>
                  {t("raci.resetRisk")}
                </Button>
              )}
            </div>
          )
        }
      />
      <table className="w-full text-sm">
        <tbody className="divide-y divide-slate-100">
          <tr>
            <td className="w-48 px-5 py-2 font-medium text-slate-700">{t("raci.owner")}</td>
            <td className="w-20 px-2 py-2 text-center">
              <Letter l="R" />
            </td>
            <td className="px-2 py-2 text-slate-600">{d.owner ? d.owner.name : <span className="text-amber-700">{t("raci.noOwner")}</span>}</td>
          </tr>
          {d.rows.map((r) => (
            <tr key={r.role} className={cn(r.missing && "bg-amber-50/60")} data-testid="risk-raci-row">
              <td className="px-5 py-2 font-medium text-slate-700">{roleLabel(t, r.role)}</td>
              <td className="px-2 py-2 text-center">{edit ? <LetterSelect value={edit[r.role] ?? null} label={roleLabel(t, r.role)} onChange={(v) => setEdit({ ...edit, [r.role]: v ?? undefined })} /> : <Letter l={r.letter} />}</td>
              <td className="px-2 py-2">
                <Holders h={r.holders} optional={r.optional} />
                {r.missing && <span className="ml-2"><Badge tone="amber">{t("raci.missing")}</Badge></span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {edit && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-5 py-3">
          {err && <span className="text-xs text-red-700">{t(`raci.err.${err}`)}</span>}
          <span className="ml-auto" />
          <Button className="px-2.5 py-1 text-xs" disabled={!!err || save.isPending} onClick={() => save.mutate(edit)} data-testid="risk-raci-save">
            {t("raci.save")}
          </Button>
          <Button variant="secondary" className="px-2.5 py-1 text-xs" onClick={() => setEdit(null)}>
            {t("raci.cancel")}
          </Button>
        </div>
      )}
      <ErrorBox error={save.error ?? reset.error} />
      <div className="border-t border-slate-100 px-5 py-2 text-xs text-slate-500">
        <Link to="/risks/raci" className="text-brand-700 hover:underline">
          {t("raci.toMatrix")}
        </Link>
      </div>
    </Card>
  );
}
