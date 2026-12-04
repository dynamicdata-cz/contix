import { useT } from "@/lib/i18n";
import { RiskLevelBadge } from "@/components/risk";
import { QuickAdd } from "@/components/quickAdd";
import { Button, Card, CardHeader, ErrorBox } from "@/components/ui";
import { api } from "@/lib/api";
import { useCan, useModule } from "@/lib/auth";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { GitBranch, Plus, ShieldAlert, ShieldCheck, Truck, X } from "lucide-react";
import type { ReactNode } from "react";

/**
 * Na detailu aktiva: procesy, rizika, opatření a dodavatelé, kteří se aktiva týkají.
 * v1.151 (ADR-241): vazby jdou přidat („+ Přidat“) i odebrat (✕) přímo odsud – zapíšou se na straně procesu, rizika,
 * opatření nebo dodavatele, takže je druhý detail ukáže hned.
 */
export function AssetGrcCard({ assetId }: { assetId: string }) {
  const t = useT();
  const can = useCan();
  const mod = useModule();
  const qc = useQueryClient();
  const showProc = mod("processes") && can("processes:read");
  const showRisk = mod("risks") && can("risks:read");
  const showCtl = mod("controls") && can("controls:read");
  const showSup = mod("suppliers") && can("suppliers:read");
  const procs = useQuery({ queryKey: ["processes", "asset", assetId], queryFn: () => api.processes.list({ assetId }), enabled: showProc });
  const risks = useQuery({ queryKey: ["risks", "asset", assetId], queryFn: () => api.risks.list({ assetId, limit: 50 }), enabled: showRisk });
  const back = useQuery({ queryKey: ["links", "asset", assetId], queryFn: () => api.links("asset", assetId), enabled: showCtl || showSup, retry: false });
  const ctlItems = back.data?.groups.find((g) => g.kind === "control")?.items ?? [];
  const supItems = back.data?.groups.find((g) => g.kind === "supplier")?.items ?? [];

  // možnosti k přidání se načtou až při otevření okna (QuickAdd je vykreslí z cache)
  const allProcs = useQuery({ queryKey: ["processes", "", ""], queryFn: () => api.processes.list({}), enabled: showProc && can("processes:write") });
  const allRisks = useQuery({ queryKey: ["risks", "list", "all"], queryFn: () => api.risks.list({ limit: 500 }), enabled: showRisk && can("risks:write") });
  const allCtls = useQuery({ queryKey: ["controls", "list", "quick"], queryFn: () => api.controls.list({}), enabled: showCtl && can("controls:write") });
  const allSups = useQuery({ queryKey: ["suppliers", "list", "quick"], queryFn: () => api.suppliers.list({}), enabled: showSup && can("suppliers:write") });

  const refresh = () => {
    for (const k of [["processes"], ["risks"], ["controls"], ["suppliers"], ["links", "asset", assetId], ["asset", assetId]]) qc.invalidateQueries({ queryKey: k });
  };
  const link = useMutation({
    mutationFn: async ({ kind, id, on }: { kind: "process" | "risk" | "control" | "supplier"; id: string; on: boolean }) => {
      if (kind === "process") return api.processes.linkAsset(id, assetId, on);
      if (kind === "risk") return api.risks.link(id, "assets", assetId, on);
      if (kind === "control") return api.controls.linkAsset(id, assetId, on);
      return api.suppliers.link(id, "assets", assetId, on);
    },
    onSuccess: refresh,
  });
  const unlinkBtn = (kind: "process" | "risk" | "control" | "supplier", id: string, name: string, allowed: boolean) =>
    allowed && (
      <button type="button" className="text-slate-400 hover:text-red-600" aria-label={`${t("qadd.unlink")} ${name}`} title={t("qadd.unlink")} disabled={link.isPending} onClick={() => link.mutate({ kind, id, on: false })}>
        <X size={13} />
      </button>
    );

  if (!showProc && !showRisk && !showCtl && !showSup) return null;
  return (
    <Card data-testid="asset-grc">
      <CardHeader
        title={t("ast.vazbyAktiva")}
        action={
          showRisk &&
          can("risks:write") && (
            <Link to="/risks/new" search={{ assetId }}>
              <Button variant="ghost" className="px-2 text-xs">
                <Plus size={14} /> {t("ast.riziko")}
              </Button>
            </Link>
          )
        }
      />
      <div className="space-y-4 px-5 py-4 text-sm">
        <ErrorBox error={link.error} />
        {showProc && (
          <Section
            title={t("ast.pouzivajiProcesy")}
            add={
              can("processes:write") && (
                <QuickAdd testId="qa-asset-process" title={t("qadd.assetProcess")} loading={allProcs.isLoading} options={(allProcs.data ?? []).map((p) => ({ id: p.id, label: `${p.code ? `${p.code} ` : ""}${p.name}` }))} exclude={(procs.data ?? []).map((p) => p.id)} onAdd={(id) => link.mutateAsync({ kind: "process", id, on: true })} />
              )
            }
          >
            {(procs.data ?? []).map((p) => (
              <Row key={p.id} remove={unlinkBtn("process", p.id, p.name, can("processes:write"))}>
                <Link to="/processes/$processId" params={{ processId: p.id }} className="flex min-w-0 items-center gap-2 hover:text-brand-700">
                  <GitBranch size={13} className="shrink-0 text-slate-400" />
                  {p.code && <span className="text-slate-500">{p.code}</span>}
                  <span className="truncate">{p.name}</span>
                </Link>
              </Row>
            ))}
          </Section>
        )}
        {showRisk && (
          <Section
            title={t("ast.rizika")}
            add={
              can("risks:write") && (
                <QuickAdd testId="qa-asset-risk" title={t("qadd.assetRisk")} loading={allRisks.isLoading} options={(allRisks.data?.items ?? []).map((r) => ({ id: r.id, label: `${r.code ? `${r.code} ` : ""}${r.name}` }))} exclude={(risks.data?.items ?? []).map((r) => r.id)} onAdd={(id) => link.mutateAsync({ kind: "risk", id, on: true })} />
              )
            }
          >
            {(risks.data?.items ?? []).map((r) => (
              <Row key={r.id} remove={unlinkBtn("risk", r.id, r.name, can("risks:write"))}>
                <Link to="/risks/$riskId" params={{ riskId: r.id }} className="flex min-w-0 flex-1 items-center gap-2 hover:text-brand-700">
                  <ShieldAlert size={13} className="shrink-0 text-slate-400" />
                  <span className="flex-1 truncate">{r.name}</span>
                  <RiskLevelBadge level={r.level} />
                </Link>
              </Row>
            ))}
          </Section>
        )}
        {showCtl && (
          <Section
            title={t("ast.opatreniAktiva")}
            add={
              can("controls:write") && (
                <QuickAdd testId="qa-asset-control" title={t("qadd.assetControl")} loading={allCtls.isLoading} options={(allCtls.data ?? []).map((c) => ({ id: c.id, label: `${c.code ? `${c.code} ` : ""}${c.name}` }))} exclude={ctlItems.map((c) => c.id)} onAdd={(id) => link.mutateAsync({ kind: "control", id, on: true })} />
              )
            }
          >
            {ctlItems.map((c) => (
              <Row key={c.id} remove={unlinkBtn("control", c.id, c.label, can("controls:write"))}>
                <Link to={c.link as never} className="flex min-w-0 items-center gap-2 hover:text-brand-700">
                  <ShieldCheck size={13} className="shrink-0 text-slate-400" />
                  <span className="truncate">{c.label}</span>
                </Link>
              </Row>
            ))}
          </Section>
        )}
        {showSup && (
          <Section
            title={t("ast.dodavateleAktiva")}
            add={
              can("suppliers:write") && (
                <QuickAdd testId="qa-asset-supplier" title={t("qadd.assetSupplier")} loading={allSups.isLoading} options={(allSups.data ?? []).map((s) => ({ id: s.id, label: s.name }))} exclude={supItems.map((s) => s.id)} onAdd={(id) => link.mutateAsync({ kind: "supplier", id, on: true })} />
              )
            }
          >
            {supItems.map((s) => (
              <Row key={s.id} remove={unlinkBtn("supplier", s.id, s.label, can("suppliers:write"))}>
                <Link to={s.link as never} className="flex min-w-0 items-center gap-2 hover:text-brand-700">
                  <Truck size={13} className="shrink-0 text-slate-400" />
                  <span className="truncate">{s.label}</span>
                </Link>
              </Row>
            ))}
          </Section>
        )}
      </div>
    </Card>
  );
}

function Section({ title, add, children }: { title: string; add?: ReactNode; children: ReactNode[] }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</span>
        {add}
      </div>
      {children.length ? children : <span className="text-slate-400">—</span>}
    </div>
  );
}

function Row({ children, remove }: { children: ReactNode; remove?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 py-0.5">
      <div className="min-w-0 flex-1">{children}</div>
      {remove}
    </div>
  );
}
