import { useRiskNav } from "@/components/riskNav";
import { askConfirm } from "@/components/ui/overlay";
import { useT } from "@/lib/i18n";
import { Badge, Button, Card, CardHeader, Checkbox, ErrorBox, Field, Input, Modal, PageHeader, Select, Textarea } from "@/components/ui";
import { api } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { AI_SOURCE_ATLAS, AI_SOURCE_LLM, ATLAS_TECHNIQUES, LLM_TOP10, MS_CATALOG, MS_CATALOG_SETS, MS_CATALOG_SOURCE, POLICY_LABELS, type MsCatalogImportDto, type MsCatalogSet, type AiThreatImportDto, type AiThreatSet, type CatalogItemDto, type CatalogItemInput } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { BrainCircuit, Factory, Pencil, Plus, Trash2 } from "lucide-react";
import { SystemChips } from "@/components/riskHierarchy";
import { useState } from "react";

type Kind = "threat" | "weakness";
type Form = CatalogItemInput & { id?: string; kind: Kind; isBuiltin?: boolean };

export function RiskCatalogPage() {
  const riskNav = useRiskNav();
  const t = useT();
  const can = useCan();
  const edit = can("risks:catalog");
  const qc = useQueryClient();
  const [kind, setKind] = useState<Kind>("threat");
  const [showInactive, setShowInactive] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [src, setSrc] = useState<"" | "decree" | "llm" | "atlas" | "ms" | "own">("");
  const [ai, setAi] = useState<{ sets: AiThreatSet[]; result: AiThreatImportDto | null } | null>(null);
  const cat = useQuery({ queryKey: ["risk-catalog"], queryFn: () => api.risks.catalog() });
  const refresh = () => qc.invalidateQueries({ queryKey: ["risk-catalog"] });
  const save = useMutation({
    mutationFn: (f: Form) => {
      const { id, kind: k, isBuiltin, ...body } = f;
      return id ? api.risks.updateCatalog(id, body) : api.risks.createCatalog(k, body);
    },
    onSuccess: () => (refresh(), setForm(null)),
  });
  const setActive = useMutation({ mutationFn: (x: CatalogItemDto) => api.risks.updateCatalog(x.id, { isActive: !x.isActive }), onSuccess: refresh });
  const del = useMutation({ mutationFn: api.risks.deleteCatalog, onSuccess: refresh });
  const importAi = useMutation({
    mutationFn: (sets: AiThreatSet[]) => api.risks.importAiThreats(sets),
    onSuccess: (r) => (refresh(), setAi((a) => (a ? { ...a, result: r } : a))),
  });
  // vzorové katalogy systémů řízení (v1.167)
  const [ms, setMs] = useState<{ sets: MsCatalogSet[]; result: MsCatalogImportDto | null } | null>(null);
  const importMs = useMutation({
    mutationFn: (sets: MsCatalogSet[]) => api.risks.importManagementCatalog(sets),
    onSuccess: (r) => (refresh(), setMs((a) => (a ? { ...a, result: r } : a))),
  });
  const srcOf = (c: CatalogItemDto) =>
    c.isBuiltin ? "decree" : c.source?.startsWith("OWASP Top 10 for LLM") ? "llm" : c.source?.startsWith("MITRE ATLAS") ? "atlas" : c.source === MS_CATALOG_SOURCE ? "ms" : "own";
  const items = (cat.data ?? []).filter((c) => c.kind === kind && (showInactive || c.isActive) && (!src || srcOf(c) === src));

  return (
    <>
      <PageHeader nav={riskNav}
        title={t("rsk.katalogHrozebAZranitelnosti")}
        subtitle={t("rsk.vychoziObsahKategorieHrozebA")}
        actions={
          edit && (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setMs({ sets: [...MS_CATALOG_SETS], result: null })} data-testid="risk-catalog-ms">
                <Factory size={16} /> {t("rsk.ms.button")}
              </Button>
              {kind === "threat" && (
                <Button variant="secondary" onClick={() => setAi({ sets: ["llm"], result: null })} data-testid="risk-catalog-ai">
                  <BrainCircuit size={16} /> {t("rsk.ai.button")}
                </Button>
              )}
              <Button onClick={() => setForm({ kind, code: "", name: "", category: "", description: "", affectsC: true, affectsI: true, affectsA: true, isActive: true })}>
                <Plus size={16} /> {kind === "threat" ? t("rsk.novaHrozba") : t("rsk.novaZranitelnost")}
              </Button>
            </div>
          )
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-4">
        <div className="flex rounded-md border border-slate-300 bg-white p-0.5">
          {(
            [
              ["threat", "Hrozby"],
              ["weakness", "Zranitelnosti"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} onClick={() => setKind(k)} className={cn("rounded px-3 py-1 text-sm", kind === k ? "bg-brand-50 font-medium text-brand-700" : "text-slate-600")}>
              {l}
            </button>
          ))}
        </div>
        <Checkbox checked={showInactive} onChange={setShowInactive} label={t("rsk.zobrazitINeaktivni")} />
        <Select value={src} onChange={(e) => setSrc(e.target.value as typeof src)} className="w-auto max-w-full" aria-label={t("rsk.ai.source")} data-testid="risk-catalog-source">
          <option value="">{t("rsk.ai.allSources")}</option>
          <option value="decree">{t("rsk.ai.srcDecree")}</option>
          <option value="llm">OWASP LLM Top 10</option>
          <option value="atlas">MITRE ATLAS</option>
          <option value="ms">{t("rsk.ms.src")}</option>
          <option value="own">{t("rsk.ai.srcOwn")}</option>
        </Select>
      </div>
      <ErrorBox error={cat.error ?? del.error ?? setActive.error} />
      <Card className="overflow-x-auto">
        <CardHeader title={kind === "threat" ? "Hrozby" : t("rsk.zranitelnostiSlabaMista")} />
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="w-28 px-5 py-2">{t("rsk.kod")}</th>
              <th className="px-3 py-2">{t("rsk.nazev")}</th>
              <th className="px-3 py-2">{t("rsk.kategorie")}</th>
              {kind === "threat" && <th className="px-3 py-2">{t("rsk.ohrozuje")}</th>}
              <th className="px-3 py-2 text-right">{t("rsk.rizik")}</th>
              <th className="w-36" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((x) => (
              <tr key={x.id} className={cn(!x.isActive && "[&>td]:opacity-50")}>
                <td className="whitespace-nowrap px-5 py-2.5 font-mono text-xs">{x.code}</td>
                <td className="px-3 py-2.5">
                  {x.name}
                  {x.isBuiltin && (
                    <span className="ml-2">
                      <Badge tone={x.source?.includes("82/2018") ? "amber" : "slate"}>{x.source?.includes("82/2018") ? t("rsk.vyhl822018Historicka") : t("rsk.vyhl4092025Pril3")}</Badge>
                    </span>
                  )}
                  {!x.isBuiltin && (srcOf(x) === "llm" || srcOf(x) === "atlas") && (
                    <span className="ml-2">
                      <Badge tone="blue">{x.source}</Badge>
                    </span>
                  )}
                  {x.systems.length > 0 && (
                    <span className="ml-2 align-middle">
                      <SystemChips systems={x.systems} />
                    </span>
                  )}
                  {x.description && <div className="line-clamp-3 whitespace-pre-line text-xs text-slate-500" title={x.description}>{x.description}</div>}
                </td>
                <td className="px-3 py-2.5 text-slate-600">{x.category}</td>
                {kind === "threat" && (
                  <td className="px-3 py-2.5 font-mono text-xs" title={t("rsk.duvernostIntegritaDostupnost")}>
                    {x.affectsC ? "C" : "·"}
                    {x.affectsI ? "I" : "·"}
                    {x.affectsA ? "A" : "·"}
                  </td>
                )}
                <td className="px-3 py-2.5 text-right tabular-nums">{x.riskCount ?? 0}</td>
                <td className="px-3 py-2.5 text-right">
                  {edit && (
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" className="px-2 text-xs" onClick={() => setActive.mutate(x)}>
                        {x.isActive ? "Deaktivovat" : "Aktivovat"}
                      </Button>
                      <Button
                        variant="ghost"
                        className="px-1.5"
                        onClick={() =>
                          setForm({
                            id: x.id,
                            kind: x.kind,
                            isBuiltin: x.isBuiltin,
                            code: x.code ?? "",
                            name: x.name,
                            category: x.category ?? "",
                            description: x.description ?? "",
                            affectsC: x.affectsC,
                            affectsI: x.affectsI,
                            affectsA: x.affectsA,
                            isActive: x.isActive,
                          })
                        }
                        aria-label={t("rsk.upravit")}
                      >
                        <Pencil size={14} />
                      </Button>
                      {!x.isBuiltin && (
                        <Button variant="ghost" className="px-1.5 text-red-600" onClick={async () => (await askConfirm(t("rsk.smazat2", { name: x.name }))) && del.mutate(x.id)} aria-label={t("rsk.smazat")}>
                          <Trash2 size={14} />
                        </Button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {ms && (
        <Modal
          open
          onClose={() => setMs(null)}
          title={t("rsk.ms.title")}
          footer={
            <>
              <Button variant="secondary" onClick={() => setMs(null)}>
                {t("common.close")}
              </Button>
              {!ms.result && (
                <Button disabled={!ms.sets.length || importMs.isPending} onClick={() => importMs.mutate(ms.sets)} data-testid="risk-catalog-ms-import">
                  {t("rsk.ai.import")}
                </Button>
              )}
            </>
          }
        >
          <div className="space-y-3 text-sm" data-testid="risk-catalog-ms-dialog">
            <p className="text-slate-600">{t("rsk.ms.intro")}</p>
            {MS_CATALOG_SETS.map((k) => (
              <Checkbox
                key={k}
                checked={ms.sets.includes(k)}
                onChange={(v) => setMs({ result: null, sets: v ? [...ms.sets, k] : ms.sets.filter((x) => x !== k) })}
                label={`${t.lbl(POLICY_LABELS.system[k])} – ${t("rsk.ms.count", { t: MS_CATALOG[k].threats.length, w: MS_CATALOG[k].weaknesses.length })}`}
              />
            ))}
            <p className="text-xs text-slate-500">{t("rsk.ms.note")}</p>
            <ErrorBox error={importMs.error} />
            {ms.result && (
              <p className="rounded bg-emerald-50 px-3 py-2 text-emerald-800" data-testid="risk-catalog-ms-result">
                {t("rsk.ms.result", { added: ms.result.added, existing: ms.result.existing })}
              </p>
            )}
          </div>
        </Modal>
      )}

      {ai && (
        <Modal
          open
          onClose={() => setAi(null)}
          title={t("rsk.ai.title")}
          footer={
            <>
              <Button variant="secondary" onClick={() => setAi(null)}>
                {t("common.close")}
              </Button>
              {!ai.result && (
                <Button disabled={!ai.sets.length || importAi.isPending} onClick={() => importAi.mutate(ai.sets)} data-testid="risk-catalog-ai-import">
                  {t("rsk.ai.import")}
                </Button>
              )}
            </>
          }
        >
          <div className="space-y-3 text-sm" data-testid="risk-catalog-ai-dialog">
            <p className="text-slate-600">{t("rsk.ai.intro")}</p>
            {(
              [
                ["llm", `${AI_SOURCE_LLM} – ${t("rsk.ai.nLlm", { n: LLM_TOP10.length })}`],
                ["atlas", `${AI_SOURCE_ATLAS} – ${t("rsk.ai.nAtlas", { n: ATLAS_TECHNIQUES.length })}`],
              ] as const
            ).map(([k, l]) => (
              <Checkbox
                key={k}
                checked={ai.sets.includes(k)}
                onChange={(v) => setAi({ result: null, sets: v ? [...ai.sets, k] : ai.sets.filter((x) => x !== k) })}
                label={l}
              />
            ))}
            <p className="text-xs text-slate-500">{t("rsk.ai.license")}</p>
            <ErrorBox error={importAi.error} />
            {ai.result && (
              <p className="rounded bg-emerald-50 px-3 py-2 text-emerald-800" data-testid="risk-catalog-ai-result">
                {t("rsk.ai.result", { added: ai.result.added, existing: ai.result.existing })}
              </p>
            )}
          </div>
        </Modal>
      )}

      {form && (
        <Modal
          open
          onClose={() => setForm(null)}
          title={form.id ? t("rsk.upravitPolozkuKatalogu") : form.kind === "threat" ? t("rsk.novaHrozba") : t("rsk.novaZranitelnost")}
          footer={
            <>
              <Button variant="secondary" onClick={() => setForm(null)}>
                {t("common.cancelAction")}
              </Button>
              <Button disabled={!form.name.trim() || save.isPending} onClick={() => save.mutate(form)}>
                {t("rsk.ulozit")}
              </Button>
            </>
          }
        >
          <ErrorBox error={save.error} />
          <div className="grid gap-4 sm:grid-cols-[110px_1fr]">
            <Field label={t("rsk.kod")}>
              <Input value={form.code ?? ""} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder={form.kind === "threat" ? "H18" : "Z13"} />
            </Field>
            <Field label={t("rsk.kategorie")}>
              <Input value={form.category ?? ""} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            </Field>
          </div>
          <Field label={t("rsk.nazev")}>
            <Textarea rows={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label={t("rsk.popis")}>
            <Textarea value={form.description ?? ""} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          {form.kind === "threat" && (
            <div className="flex gap-6">
              <Checkbox checked={!!form.affectsC} onChange={(v) => setForm({ ...form, affectsC: v })} label={t("rsk.duvernost")} />
              <Checkbox checked={!!form.affectsI} onChange={(v) => setForm({ ...form, affectsI: v })} label={t("rsk.integrita")} />
              <Checkbox checked={!!form.affectsA} onChange={(v) => setForm({ ...form, affectsA: v })} label={t("rsk.dostupnost")} />
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
