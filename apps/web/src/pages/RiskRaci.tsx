import { NeedsCompany, useGroupView } from "@/components/company";
import { useRiskNav } from "@/components/riskNav";
import { Badge, Button, Card, CardHeader, ErrorBox, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { RACI_OPTIONAL_LOWER, RACI_ROLES, raciError, type RaciEntries } from "@contix/shared";
import { catLabel, Holders, Letter, LetterSelect, roleLabel } from "@/components/riskRaci";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Printer, RotateCcw } from "lucide-react";
import { useState } from "react";

/**
 * Matice RACI rizik (v1.246, ADR-318): typy hrozeb × bezpečnostní role. Výchozí rozdělení je návrh, společnost ho
 * může upravit; nová rizika se z něj předvyplní. Kdo roli zastává, se bere z funkčních míst.
 */
export function RiskRaciPage() {
  const t = useT();
  const nav = useRiskNav();
  const group = useGroupView();
  return (
    <>
      <PageHeader
        nav={nav}
        title={t("raci.title")}
        subtitle={t("raci.subtitle")}
        actions={
          !group && (
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer size={15} /> {t("raci.print")}
            </Button>
          )
        }
      />
      {group ? <NeedsCompany what={t("raci.title")}>{null}</NeedsCompany> : <Matrix />}
    </>
  );
}


function Matrix() {
  const t = useT();
  const can = useCan();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["risks", "raci", "template"], queryFn: () => api.risks.raciTemplate() });
  const [edit, setEdit] = useState<string | null>(null);
  const reset = useMutation({ mutationFn: api.risks.resetRaciTemplate, onSuccess: () => qc.invalidateQueries({ queryKey: ["risks", "raci"] }) });
  if (q.error) return <ErrorBox error={q.error} />;
  if (!q.data) return null;
  const d = q.data;
  return (
    <div className="space-y-4" data-testid="raci-matrix">
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t("raci.disclaimer")}</p>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2">{t("raci.col.category")}</th>
              {RACI_ROLES.map((r) => (
                <th key={r} className="px-2 py-2 text-center">
                  {roleLabel(t, r)}
                  {d.regime === "lower" && RACI_OPTIONAL_LOWER.includes(r) && <div className="font-normal text-slate-400">{t("raci.optional")}</div>}
                </th>
              ))}
              <th className="px-2 py-2 text-right">{t("raci.col.risks")}</th>
              <th className="print:hidden" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {d.categories.map((c) =>
              edit === c.category ? (
                <EditRow key={c.category} category={c.category} entries={c.entries} onClose={() => setEdit(null)} />
              ) : (
                <tr key={c.category} data-testid="raci-row">
                  <td className="px-4 py-2">
                    {catLabel(t, c.category)}
                    {c.custom && (
                      <span className="ml-2">
                        <Badge tone="violet">{t("raci.custom")}</Badge>
                      </span>
                    )}
                  </td>
                  {RACI_ROLES.map((r) => (
                    <td key={r} className="px-2 py-2 text-center">
                      <Letter l={c.entries[r]} />
                    </td>
                  ))}
                  <td className="px-2 py-2 text-right tabular-nums text-slate-500">{c.risks}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right print:hidden">
                    {can("risks:write") && (
                      <>
                        <button type="button" className="text-slate-400 hover:text-brand-700" aria-label={t("raci.edit", { c: catLabel(t, c.category) })} onClick={() => setEdit(c.category)}>
                          <Pencil size={14} />
                        </button>
                        {c.custom && (
                          <button type="button" className="ml-2 text-slate-400 hover:text-brand-700" aria-label={t("raci.reset", { c: catLabel(t, c.category) })} onClick={() => reset.mutate(c.category)}>
                            <RotateCcw size={14} />
                          </button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
        <ErrorBox error={reset.error} />
      </Card>
      <Card>
        <CardHeader title={t("raci.holders")} subtitle={t("raci.holdersSub")} />
        <ul className="divide-y divide-slate-100 text-sm">
          {RACI_ROLES.map((r) => (
            <li key={r} className="flex flex-wrap gap-2 px-5 py-2">
              <span className="w-48 font-medium text-slate-700">{roleLabel(t, r)}</span>
              <Holders h={d.holders[r]} optional={d.regime === "lower" && RACI_OPTIONAL_LOWER.includes(r)} />
            </li>
          ))}
        </ul>
      </Card>
      <p className="text-xs text-slate-500">{t("raci.legend")}</p>
    </div>
  );
}

function EditRow({ category, entries, onClose }: { category: string; entries: RaciEntries; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [e, setE] = useState<RaciEntries>(entries);
  const err = raciError(e);
  const save = useMutation({
    mutationFn: () => api.risks.setRaciTemplate({ category, entries: e }),
    onSuccess: () => (qc.invalidateQueries({ queryKey: ["risks", "raci"] }), onClose()),
  });
  return (
    <tr className="bg-brand-50/40" data-testid="raci-edit">
      <td className="px-4 py-2 font-medium">{catLabel(t, category)}</td>
      {RACI_ROLES.map((r) => (
        <td key={r} className="px-1 py-2 text-center">
          <LetterSelect value={e[r] ?? null} label={roleLabel(t, r)} onChange={(v) => setE({ ...e, [r]: v ?? undefined })} />
        </td>
      ))}
      <td colSpan={2} className="px-2 py-2 text-right">
        {err && <div className="mb-1 text-xs text-red-700">{t(`raci.err.${err}`)}</div>}
        <ErrorBox error={save.error} />
        <Button className="px-2.5 py-1 text-xs" disabled={!!err || save.isPending} onClick={() => save.mutate()}>
          {t("raci.save")}
        </Button>{" "}
        <Button variant="secondary" className="px-2.5 py-1 text-xs" onClick={onClose}>
          {t("raci.cancel")}
        </Button>
      </td>
    </tr>
  );
}

