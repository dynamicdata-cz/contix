import { useCompanyName, useGroupView } from "@/components/company";
import { Badge, Button, Card, CardHeader, Checkbox, EmptyState, ErrorBox, Input, PageHeader, Skeleton, SuccessBox, Textarea } from "@/components/ui";
import { askConfirm } from "@/components/ui/overlay";
import { api } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { useUrlParam } from "@/lib/urlState";
import { cn, fmtDate } from "@/lib/utils";
import type { SurfaceNameDto } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Play, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";

/**
 * Pasivní povrch útoku z Certificate Transparency (v1.241, ADR-313): domény potvrzuje člověk, CONTIX jména jen hledá
 * (crt.sh, DNS, párování s aktivy). Testuje TscopiX – jen jména, která člověk vybere jako cíle běhu.
 */
export function AttackSurfacePage() {
  const t = useT();
  const can = useCan();
  const qc = useQueryClient();
  const domains = useQuery({ queryKey: ["surface", "domains"], queryFn: api.surface.domains });
  const names = useQuery({ queryKey: ["surface", "names"], queryFn: api.surface.names });
  const refresh = useMutation({ mutationFn: api.surface.refresh, onSuccess: () => qc.invalidateQueries({ queryKey: ["surface"] }) });
  const [filter, setFilter] = useState<"new" | "all" | "ignored" | "wildcard">("new");
  const list = (names.data ?? []).filter((n) => (filter === "all" ? true : filter === "wildcard" ? n.wildcard : filter === "ignored" ? n.status === "ignored" : !n.wildcard && n.status === "new"));
  return (
    <>
      <PageHeader
        title={t("asf.title")}
        subtitle={t("asf.subtitle")}
        meta={
          <Link to="/discovery" className="text-sm text-brand-700 hover:underline">
            ← {t("ast.discoveryImport")}
          </Link>
        }
        actions={
          can("assets:write") && (
            <Button variant="secondary" data-testid="asf-refresh" disabled={refresh.isPending || !domains.data?.length} onClick={() => refresh.mutate()}>
              <RefreshCw size={15} /> {t("asf.refresh")}
            </Button>
          )
        }
      />
      <div className="space-y-4" data-testid="asf">
        <ErrorBox error={refresh.error} />
        {refresh.data && (
          <SuccessBox>
            {t("asf.refreshed", { domains: refresh.data.domains, names: refresh.data.names, added: refresh.data.added, matched: refresh.data.matched, tasks: refresh.data.tasks })}
            {refresh.data.errors.length > 0 && ` ${t("asf.errors", { list: refresh.data.errors.join("; ") })}`}
          </SuccessBox>
        )}
        <DomainsCard />
        <Card className="overflow-hidden">
          <CardHeader
            title={t("asf.names")}
            subtitle={t("asf.namesSub")}
            action={
              <div className="flex gap-1 text-xs">
                {(["new", "all", "ignored", "wildcard"] as const).map((f) => (
                  <button key={f} type="button" className={cn("rounded-full px-2.5 py-1", filter === f ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200")} onClick={() => setFilter(f)}>
                    {t(`asf.f.${f}`)}
                  </button>
                ))}
              </div>
            }
          />
          {names.error ? (
            <ErrorBox error={names.error} />
          ) : !names.data ? (
            <Skeleton className="m-5 h-24" />
          ) : list.length === 0 ? (
            <div className="p-5">
              <EmptyState>{names.data.length ? t("asf.emptyFilter") : t("asf.empty")}</EmptyState>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {list.map((n) => (
                <NameRow key={n.id} n={n} />
              ))}
            </ul>
          )}
        </Card>
        <p className="text-xs text-slate-500">{t("asf.foot")}</p>
      </div>
    </>
  );
}

function DomainsCard() {
  const t = useT();
  const can = useCan();
  const qc = useQueryClient();
  const group = useGroupView();
  const coName = useCompanyName();
  const q = useQuery({ queryKey: ["surface", "domains"], queryFn: api.surface.domains });
  const [domain, setDomain] = useState("");
  const [ok, setOk] = useState(false);
  const add = useMutation({
    mutationFn: () => api.surface.addDomain({ domain: domain.trim(), confirmed: true }),
    onSuccess: () => {
      setDomain("");
      setOk(false);
      qc.invalidateQueries({ queryKey: ["surface"] });
    },
  });
  const rm = useMutation({ mutationFn: api.surface.removeDomain, onSuccess: () => qc.invalidateQueries({ queryKey: ["surface"] }) });
  return (
    <Card className="overflow-hidden" data-testid="asf-domains">
      <CardHeader title={t("asf.domains")} subtitle={t("asf.domainsSub")} />
      {(q.data ?? []).length > 0 && (
        <ul className="divide-y divide-slate-100">
          {q.data!.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5 text-sm">
              <span className="font-medium text-slate-800">{d.domain}</span>
              {group && <span className="text-xs text-slate-500">{coName(d.companyId)}</span>}
              <span className="text-xs text-slate-500">
                {t("asf.domainMeta", { names: d.names, unmatched: d.unmatched, by: d.verifiedBy ?? "—", at: fmtDate(d.verifiedAt) })}
                {d.lastCheckAt ? ` · ${t("asf.lastCheck", { at: fmtDate(d.lastCheckAt) })}` : ` · ${t("asf.notChecked")}`}
              </span>
              {d.lastError && <Badge tone="amber">{d.lastError}</Badge>}
              {can("assets:write") && (
                <button type="button" className="ml-auto text-slate-400 hover:text-red-700" aria-label={t("asf.removeDomain", { d: d.domain })} onClick={async () => (await askConfirm(t("asf.removeConfirm", { d: d.domain }))) && rm.mutate(d.id)}>
                  <Trash2 size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {can("assets:write") && (
        <div className="space-y-2 border-t border-slate-100 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Input className="w-64" placeholder={t("asf.domainPh")} aria-label={t("asf.domain")} value={domain} onChange={(e) => setDomain(e.target.value)} />
            <Button data-testid="asf-add-domain" disabled={!domain.trim() || !ok || add.isPending} onClick={() => add.mutate()}>
              <Plus size={15} /> {t("asf.addDomain")}
            </Button>
          </div>
          <Checkbox checked={ok} onChange={setOk} label={t("asf.confirmOwn")} />
          <ErrorBox error={add.error ?? rm.error} />
        </div>
      )}
    </Card>
  );
}

function NameRow({ n }: { n: SurfaceNameDto }) {
  const t = useT();
  const can = useCan();
  const qc = useQueryClient();
  const [focus] = useUrlParam("name", "");
  const [ignoring, setIgnoring] = useState(false);
  const [reason, setReason] = useState("");
  const done = () => qc.invalidateQueries({ queryKey: ["surface"] });
  const asset = useMutation({ mutationFn: () => api.surface.createAsset(n.id), onSuccess: done });
  const ignore = useMutation({ mutationFn: () => api.surface.ignore(n.id, reason.trim()), onSuccess: done });
  const dns =
    n.dnsStatus === "ok" ? n.dnsA.join(", ") || t("asf.dns.ipv6") : n.dnsStatus ? t(`asf.dns.${n.dnsStatus}`) : t("asf.dns.unknown");
  return (
    <li className={cn("space-y-1.5 px-5 py-3", focus === n.id && "bg-brand-50/50")} data-testid="asf-name">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-slate-800">{n.name}</span>
        {n.wildcard && <Badge tone="slate">{t("asf.wildcard")}</Badge>}
        {n.status === "matched" && <Badge tone="green">{t("asf.st.matched")}</Badge>}
        {n.status === "new" && !n.wildcard && <Badge tone="amber">{t("asf.st.new")}</Badge>}
        {n.status === "ignored" && <Badge tone="slate">{t("asf.st.ignored")}</Badge>}
        {n.foreign && <Badge tone="violet">{t("asf.foreign")}</Badge>}
        {(n.dnsStatus === "nxdomain" || n.dnsStatus === "noaddress") && <Badge tone="slate">{t("asf.noRecord")}</Badge>}
      </div>
      <div className="text-xs text-slate-500">
        {t("asf.dns")}: {dns}
        {n.dnsCname && ` · CNAME ${n.dnsCname}`}
        {n.issuer && ` · ${t("asf.issuer", { i: n.issuer })}`}
        {n.validTo && ` · ${t("asf.validTo", { d: n.validTo })}`}
        {n.lastSeen && ` · ${t("asf.lastSeen", { d: n.lastSeen })}`}
        {n.assetId && (
          <>
            {" · "}
            <Link to="/assets/$assetId" params={{ assetId: n.assetId }} className="text-brand-700 hover:underline">
              {n.assetName ?? t("asf.asset")}
            </Link>
          </>
        )}
        {n.reason && ` · ${n.reason}`}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {can("assets:write") && n.status === "new" && !n.wildcard && (
          <>
            <Button variant="secondary" className="px-2.5 py-1 text-xs" data-testid="asf-create-asset" disabled={asset.isPending} onClick={() => asset.mutate()}>
              {t("asf.createAsset")}
            </Button>
            <Button variant="secondary" className="px-2.5 py-1 text-xs" data-testid="asf-ignore" onClick={() => setIgnoring(!ignoring)}>
              {t("asf.ignore")}
            </Button>
          </>
        )}
        {/* „Otestovat“ jen u spárovaného jména (ne zástupného) – dialog běhu jen předvyplní, cíl potvrdí člověk */}
        {can("sectests:run") && n.status === "matched" && !n.wildcard && (
          <Link to="/security-tests" search={{ tab: "tscopix", runTarget: n.name } as never} className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-brand-500 hover:text-brand-700" data-testid="asf-test">
            <Play size={12} /> {t("asf.test")}
          </Link>
        )}
      </div>
      {ignoring && (
        <div className="flex flex-wrap items-start gap-2">
          <Textarea className="min-h-12 flex-1" placeholder={t("asf.ignorePh")} aria-label={t("asf.ignoreReason")} value={reason} onChange={(e) => setReason(e.target.value)} />
          <Button disabled={reason.trim().length < 5 || ignore.isPending} data-testid="asf-ignore-save" onClick={() => ignore.mutate()}>
            {t("asf.save")}
          </Button>
        </div>
      )}
      <ErrorBox error={asset.error ?? ignore.error} />
    </li>
  );
}
