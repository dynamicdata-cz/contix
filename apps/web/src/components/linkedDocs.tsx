/**
 * Dokumentace navázaná na záznam (v0.31) – karta na detailu procesu, aktiva, rizika, dodavatele, opatření.
 * Vazba se nastavuje na kartě dokumentu (Správa dokumentace → dokument → Vazby dokumentu).
 */
import { useT } from "@/lib/i18n";
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useCan, useMe, useModule } from "@/lib/auth";
import { POLICY_LABELS, POLICY_TARGET_LINK_KINDS, type Permission, type PolicyLinkKind, type PolicyTargetLinkKind } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus, X } from "lucide-react";
import { useState } from "react";

/** Oprávnění k zápisu záznamu, ze kterého se navazuje sdílený dokument skupiny (ADR-283). */
const WRITE: Record<PolicyTargetLinkKind, Permission> = { process: "processes:write", asset: "assets:write", risk: "risks:write", supplier: "suppliers:write", control: "controls:write" };
const isTarget = (k: PolicyLinkKind): k is PolicyTargetLinkKind => (POLICY_TARGET_LINK_KINDS as readonly string[]).includes(k);

export function LinkedDocsCard({ kind, id, className }: { kind: PolicyLinkKind; id: string; className?: string }) {
  const t = useT();
  const can = useCan();
  const mod = useModule();
  const enabled = mod("policies") && can("policies:read");
  const q = useQuery({ queryKey: ["policies", "linked", kind, id], queryFn: () => api.policies.linked(kind, id), enabled });
  // sdílené dokumenty skupiny lze navázat z karty záznamu (jen v jedné společnosti, s právem měnit záznam)
  const me = useMe();
  const qc = useQueryClient();
  const canLink = enabled && isTarget(kind) && can(WRITE[kind]) && !!me.activeCompanyId;
  const all = useQuery({ queryKey: ["policies"], queryFn: () => api.policies.list(), enabled: canLink });
  const linkedIds = new Set((q.data ?? []).map((d) => d.id));
  const offer = (all.data ?? []).filter((p) => p.shared && p.status === "active" && !linkedIds.has(p.id));
  const [pick, setPick] = useState("");
  const done = (list: Awaited<ReturnType<typeof api.policies.linked>>) => {
    qc.setQueryData(["policies", "linked", kind, id], list);
    setPick("");
  };
  const add = useMutation({ mutationFn: () => api.policies.linkTarget(pick, kind as PolicyTargetLinkKind, id), onSuccess: done });
  const remove = useMutation({ mutationFn: (policyId: string) => api.policies.unlinkTarget(policyId, kind as PolicyTargetLinkKind, id), onSuccess: done });
  if (!enabled) return null;
  return (
    <Card className={className}>
      <CardHeader title={t("doc.dokumentace")} subtitle={t("doc.ridiciDokumentyNavazaneNaTento")} />
      {canLink && offer.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-2.5" data-testid="link-shared-doc">
          <Select className="min-w-0 flex-1" value={pick} onChange={(e) => setPick(e.target.value)} aria-label={t("psc.linkShared")}>
            <option value="">{t("psc.linkShared")}</option>
            {offer.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code ? `${p.code} ` : ""}
                {p.title} ({p.ownerCompanyName})
              </option>
            ))}
          </Select>
          <Button variant="secondary" disabled={!pick || add.isPending} onClick={() => add.mutate()}>
            <Plus size={14} /> {t("psc.link")}
          </Button>
          <ErrorBox error={add.error ?? remove.error} />
        </div>
      )}
      {(q.data ?? []).length === 0 ? (
        <EmptyState>{q.isLoading ? t("common.loading") : t("doc.zadnyNavazanyDokument")}</EmptyState>
      ) : (
        <ul className="divide-y divide-slate-100">
          {q.data!.map((d) => (
            <li key={d.id} className="flex items-center gap-3 px-5 py-2 text-sm">
              <Link to="/policies/$policyId" params={{ policyId: d.id }} className="flex-1 hover:text-brand-700">
                {d.code && <span className="mr-1.5 text-slate-500">{d.code}</span>}
                {d.title}
              </Link>
              {d.ownerCompanyName && <Badge tone="violet">{t("psc.sharedFrom", { owner: d.ownerCompanyName })}</Badge>}
              <span className="text-xs text-slate-500">{t.lbl(POLICY_LABELS.type[d.docType])}</span>
              {d.currentVersion ? <Badge tone="green">v{d.currentVersion}</Badge> : <Badge tone="amber">{t.lbl(POLICY_LABELS.status[d.status])}</Badge>}
              {d.canUnlink && canLink && (
                <button className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-700" title={t("psc.unlink")} aria-label={t("psc.unlink")} onClick={() => remove.mutate(d.id)}>
                  <X size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Kompaktní výpis navázaných dokumentů (např. v posouzení požadavku v prohlášení o aplikovatelnosti). */
export function LinkedDocsInline({ kind, id }: { kind: PolicyLinkKind; id: string }) {
  const t = useT();
  const can = useCan();
  const mod = useModule();
  const enabled = mod("policies") && can("policies:read");
  const q = useQuery({ queryKey: ["policies", "linked", kind, id], queryFn: () => api.policies.linked(kind, id), enabled });
  if (!enabled) return null;
  return (
    <div>
      <div className="mb-1 text-sm font-medium text-slate-700">{t("doc.navazanaDokumentace")}</div>
      {(q.data ?? []).length === 0 ? (
        <p className="text-sm text-slate-500">{q.isLoading ? t("common.loading") : t("doc.zadnaPozadavekNavazeteNaKarte")}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {q.data!.map((d) => (
            <Link key={d.id} to="/policies/$policyId" params={{ policyId: d.id }} className="inline-flex items-center gap-1 rounded border border-slate-200 px-1.5 py-0.5 text-xs">
              {d.code} {d.title} {d.ownerCompanyName && <span className="text-violet-700">({d.ownerCompanyName})</span>} {d.currentVersion ? <span className="text-emerald-700">v{d.currentVersion}</span> : <span className="text-amber-700">{t.lbl(POLICY_LABELS.status[d.status])}</span>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
