import { useUrlBatch, useUrlSort } from "@/lib/urlState";
import { ImpactPanel } from "@/components/impact";
import { SupplierThreatsPanel } from "@/components/supplierThreats";
import { TagBar } from "@/components/tags";
import { BulkBar, RowCheck, useSelection } from "@/components/bulk";
import { ProcessGuide } from "@/components/processGuide";
import { SavedViews, SortTh } from "@/components/listTools";
import { useFormGuard } from "@/lib/unsaved";
import { useDebounced } from "@/lib/utils";
import { useUrlFlag, useUrlParam } from "@/lib/urlState";
import { askConfirm } from "@/components/ui/overlay";
import { LinkedRecordsCard } from "@/components/linkedRecords";
import { FrameworkBadge } from "@/components/frameworkBadge";
import { TasksCard } from "@/components/tasks";
import { useCzDecree } from "@/lib/regime";
import { QuestionnairesCard } from "@/components/supplierQuestionnaires";
import { SupplierReportsCard } from "@/components/supplierReports";
import { PersonCertsCard } from "@/components/personCerts";
import { AresLookup } from "@/components/ares";
import { RegulationCard } from "@/components/regulation";
import { QuickAdd } from "@/components/quickAdd";
import { useT } from "@/lib/i18n";
import { LinkedDocsCard } from "@/components/linkedDocs";
import { DoraProviderCard } from "./Dora";
import { TransferButton } from "@/components/transfer";
import { CompanyCell, useGroupView } from "@/components/company";
import { STATUS_COLORS } from "@/components/health";
import { RiskLevelBadge } from "@/components/risk";
import { AssetPicker, IdMultiSelect, UnitSelect, type PickedAsset } from "@/components/pickers";
import { Badge, Button, Card, CardHeader, Checkbox, EmptyState, ErrorBox, Field, Input, Kpi, Modal, PageHeader, Select, SuccessBox, Textarea, type Tone } from "@/components/ui";
import { api } from "@/lib/api";
import { useCan, useModule } from "@/lib/auth";
import { cn, fmtDay } from "@/lib/utils";
import {
  CLAUSE_LABELS,
  CLAUSE_SETS,
  CLAUSE_STATES,
  missingClauses,
  type ClauseSet,
  type ClauseState,
  type ContractDto,
  type ContractInput,
  type RiskLevel,
  type SupplierDetail,
  type SupplierInput,
  sortRows,
} from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { AlertTriangle, FileSignature, Mail, Plus, Trash2, Landmark, Globe2, X } from "lucide-react";
import { useState } from "react";
import { Tabs, useTab } from "@/components/ui/tabs";
import { WombatCard } from "@/components/supplierWombat";
import { Chip, Chips, EditActions, Prose, ViewItem, ViewSection } from "@/components/detailView";

const clauseTone: Record<ClauseState, Tone> = { included: "green", partial: "amber", missing: "red", not_relevant: "slate" };

export function SuppliersPage() {
  const t = useT();
  const group = useGroupView();
  const can = useCan();
  const [q, setQ] = useUrlParam("q");
  const [onlySig, setOnlySig] = useUrlFlag("significant");
  // útvar z adresy (odkaz z Organizace, v1.80)
  const [unit, setUnit] = useUrlParam("unit");
  const dq = useDebounced(q);
  const [sort, setSort] = useUrlSort<"name" | "significant" | "contracts" | "links" | "review" | "gaps">();
  const batch = useUrlBatch();
  const list = useQuery({ queryKey: ["suppliers", dq, onlySig, unit], queryFn: () => api.suppliers.list({ q: dq || undefined, significant: onlySig ? "true" : undefined, unit: unit || undefined }) });
  const threatSum = useQuery({ queryKey: ["suppliers", "threats", "summary"], queryFn: api.suppliers.threatSummary, staleTime: 60_000 });
  const rows = sort
    ? sortRows(list.data ?? [], (s) => (sort.key === "name" ? s.name : sort.key === "significant" ? (s.significant ? 1 : 0) : sort.key === "contracts" ? s.contractCount : sort.key === "links" ? s.riskCount + s.assetCount : sort.key === "review" ? (s.lastReviewAt ?? "") : s.gaps.length), sort.dir)
    : (list.data ?? []);
  const withGaps = rows.filter((s) => s.gaps.length).length;
  const selection = useSelection();
  const canBulk = can("suppliers:write");
  return (
    <>
      <PageHeader badge={<FrameworkBadge />}
        title={t("sup.dodavatele")}
        subtitle={t("sup.9VyhlC4092025")}
        actions={
          <div className="flex gap-2">
            <Link to="/suppliers/locations">
              <Button variant="secondary">
                <Globe2 size={16} /> {t("loc.open")}
              </Button>
            </Link>
            <Link to="/suppliers/dora">
              <Button variant="secondary">
                <Landmark size={16} /> {t("dora.title")}
              </Button>
            </Link>
            {can("suppliers:write") && (
              <Link to="/suppliers/new">
                <Button>
                  <Plus size={16} /> {t("sup.novyDodavatel")}
                </Button>
              </Link>
            )}
          </div>
        }
      />
      <ProcessGuide id="suppliers" />
      <ErrorBox error={list.error} />
      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center gap-4">
          <Input className="max-w-xs" placeholder={t("sup.hledatNazevNeboIco")} value={q} onChange={(e) => setQ(e.target.value)} />
          <UnitSelect className="w-56" value={unit || null} onChange={(v) => setUnit(v ?? "")} emptyLabel={t("org.f.anyUnit")} ariaLabel={t("org.f.unit")} />
          <Checkbox checked={onlySig} onChange={setOnlySig} label={t("sup.jenVyznamniDodavatele")} />
          <div className="ml-auto">
            <SavedViews
              page="suppliers"
              state={{ q, significant: onlySig ? "1" : "", sort: sort ? `${sort.key}:${sort.dir}` : "" }}
              onApply={(v) => batch({ q: String(v.q ?? ""), significant: String(v.significant ?? ""), sort: String(v.sort ?? "") })}
              onReset={() => batch({ q: "", significant: "", sort: "" })}
            />
          </div>
          {withGaps > 0 && (
            <span className="ml-auto inline-flex items-center gap-1.5 text-sm text-amber-900">
              <AlertTriangle size={15} color={STATUS_COLORS.serious} /> {withGaps} {t("sup.sNesplnenymiPovinnostmi9")}
            </span>
          )}
        </div>
      </Card>
      <Card className="overflow-x-auto">
        {rows.length === 0 ? (
          <EmptyState>{t("sup.zadniDodavatele")}</EmptyState>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                {canBulk && (
                  <th className="w-8 pl-5">
                    <RowCheck checked={rows.length > 0 && rows.every((s) => selection.has(s.id))} onChange={(v) => selection.setAll(rows.map((s) => s.id), v)} label={t("bulk.selectAll")} />
                  </th>
                )}
                <SortTh k="name" label={t("sup.dodavatel")} sort={sort} onSort={setSort} className="pl-5" />
                <SortTh k="significant" label={t("sup.vyznam")} sort={sort} onSort={setSort} firstDir="desc" />
                <SortTh k="contracts" label={t("sup.smlouvy")} sort={sort} onSort={setSort} firstDir="desc" />
                <SortTh k="links" label={t("sup.rizikaAktiva")} sort={sort} onSort={setSort} firstDir="desc" />
                <th className="px-3 py-2">{t("sup.informovan")}</th>
                <SortTh k="review" label={t("sup.prezkum")} sort={sort} onSort={setSort} />
                <SortTh k="gaps" label={t("sup.mezery9")} sort={sort} onSort={setSort} firstDir="desc" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((s) => (
                <tr key={s.id} className={cn("hover:bg-slate-50", s.status === "ended" && "text-slate-400")}>
                  {canBulk && (
                    <td className="pl-5">
                      <RowCheck checked={selection.has(s.id)} onChange={(v) => selection.toggle(s.id, v)} label={t("bulk.selectRow", { name: s.name })} />
                    </td>
                  )}
                  <td className="px-5 py-2.5">
                    <Link to="/suppliers/$supplierId" params={{ supplierId: s.id }} className="font-medium hover:text-brand-700">
                      {s.name}
                    </Link>
                    {!!threatSum.data?.bySupplier[s.id] && (
                      <Link to="/suppliers/$supplierId" params={{ supplierId: s.id }} search={{ tab: "threats" } as never} className="ml-2" data-testid="sth-badge">
                        <Badge tone="red">{t("sth.badge", { n: threatSum.data.bySupplier[s.id] })}</Badge>
                      </Link>
                    )}
                    {group && <div><CompanyCell id={s.companyId} /></div>}
                    <div className="text-xs text-slate-500">
                      {s.ico ? t("sup.ico", { ico: s.ico }) : t("sup.bezIco")}
                      {s.country && ` · ${s.country}`}
                      {s.status === "ended" && t("sup.ukoncen")}
                      {s.ownerUnitName && ` · ${s.ownerUnitName}`}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    {s.significant ? <Badge tone="violet">{t("sup.vyznamny")}</Badge> : <span className="text-xs text-slate-400">—</span>}
                    {s.dataOutsideCz && (
                      <div className="mt-0.5">
                        <Badge tone="amber">{t("sup.mimoCr")}</Badge>
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">
                    {s.contractCount}
                    {s.missingClauses > 0 && <span className="ml-1 text-xs text-red-700">{t("sup.chybi", { missingClauses: s.missingClauses })}</span>}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-slate-600">
                    {s.riskCount} / {s.assetCount}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600">{s.notifiedAt ? fmtDay(s.notifiedAt) : "—"}</td>
                  <td className={cn("px-3 py-2.5 whitespace-nowrap", s.reviewDue ? "font-medium text-red-700" : "text-slate-600")}>
                    {s.lastReviewAt ? fmtDay(s.lastReviewAt) : "—"}
                    {s.reviewDue && " ⚠"}
                  </td>
                  <td className="px-3 py-2.5 text-xs">
                    {s.gaps.length ? (
                      <span className="inline-flex items-center gap-1 text-amber-800" title={s.gaps.join("\n")}>
                        <AlertTriangle size={13} color={STATUS_COLORS.serious} /> {s.gaps.length}
                      </span>
                    ) : s.significant ? (
                      <span className="text-emerald-700">{t("sup.vPoradku")}</span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {canBulk && (
          <div className="px-3 pb-3">
            <BulkBar entity="suppliers" ids={selection.sel} onClear={selection.clear} />
          </div>
        )}
      </Card>
    </>
  );
}

export function SupplierDetailPage() {
  const { supplierId } = useParams({ strict: false }) as { supplierId: string };
  const q = useQuery({ queryKey: ["suppliers", "detail", supplierId], queryFn: () => api.suppliers.get(supplierId) });
  if (!q.data) return <ErrorBox error={q.error} />;
  return <SupplierEditor key={q.data.id} s={q.data} />;
}

export const SupplierNewPage = () => <SupplierEditor s={null} />;

type Form = Required<Omit<SupplierInput, "assetIds" | "status" | "companyId">> & { status: "active" | "ended"; assets: PickedAsset[] };

function SupplierEditor({ s }: { s: SupplierDetail | null }) {
  const t = useT();
  const can = useCan();
  const mod = useModule();
  const qc = useQueryClient();
  const nav = useNavigate();
  const edit = s ? s.canEdit : can("suppliers:write");
  const [f, setF] = useState<Form>({
    name: s?.name ?? "",
    ico: s?.ico ?? "",
    address: s?.address ?? "",
    country: s?.country ?? t("sup.ceskaRepublika"),
    contactName: s?.contactName ?? "",
    contactEmail: s?.contactEmail ?? "",
    contactPhone: s?.contactPhone ?? "",
    supplyDescription: s?.supplyDescription ?? "",
    significant: s?.significant ?? false,
    significanceReason: s?.significanceReason ?? "",
    dataOutsideCz: s?.dataOutsideCz ?? false,
    rulesAcknowledgedAt: s?.rulesAcknowledgedAt ?? "",
    notifiedAt: s?.notifiedAt ?? "",
    notificationRef: s?.notificationRef ?? "",
    riskAssessedAt: s?.riskAssessedAt ?? "",
    lastReviewAt: s?.lastReviewAt ?? "",
    reviewIntervalMonths: s?.reviewIntervalMonths ?? 12,
    status: s?.status ?? "active",
    notes: s?.notes ?? "",
    ownerUnitId: s?.ownerUnitId ?? null,
    processIds: s?.processes.map((p) => p.id) ?? [],
    riskIds: s?.risks.map((r) => r.id) ?? [],
    assets: s?.assets ?? [],
  });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  /** Detail se otevře jako přehled; formulář až po „Upravit“ (v1.84). */
  const [initialForm] = useState(f);
  const [editing, setEditing] = useState(!s);
  const [tab, setTab] = useTab(["overview", "contracts", "regulation", "access", "links", "threats", "impact"] as const, "overview");
  const threatSum = useQuery({ queryKey: ["suppliers", "threats", "summary"], queryFn: api.suppliers.threatSummary, enabled: !!s, staleTime: 60_000 });
  const processes = useQuery({ queryKey: ["processes", "", ""], queryFn: () => api.processes.list({}), enabled: mod("processes") && can("processes:read") });
  const risks = useQuery({ queryKey: ["risks", "list", "all"], queryFn: () => api.risks.list({ limit: 500 }), enabled: mod("risks") && can("risks:read") });
  const [contract, setContract] = useState<ContractDto | "new" | null>(null);

  const nz = (v: string | null | undefined) => (v ? v : null);
  const body = (): SupplierInput => {
    const { assets, ...rest } = f;
    return {
      ...rest,
      ico: f.ico || null,
      address: nz(f.address),
      country: nz(f.country),
      contactName: nz(f.contactName),
      contactEmail: nz(f.contactEmail),
      contactPhone: nz(f.contactPhone),
      supplyDescription: nz(f.supplyDescription),
      significanceReason: nz(f.significanceReason),
      rulesAcknowledgedAt: nz(f.rulesAcknowledgedAt),
      notifiedAt: nz(f.notifiedAt),
      notificationRef: nz(f.notificationRef),
      riskAssessedAt: nz(f.riskAssessedAt),
      lastReviewAt: nz(f.lastReviewAt),
      notes: nz(f.notes),
      assetIds: assets.map((a) => a.id),
    };
  };
  const done = (d: SupplierDetail) => {
    qc.invalidateQueries({ queryKey: ["suppliers"] });
    qc.setQueryData(["suppliers", "detail", d.id], d);
    if (s) setEditing(false);
    if (!s) nav({ to: "/suppliers/$supplierId", params: { supplierId: d.id } });
  };
  const save = useMutation({ mutationFn: () => (s ? api.suppliers.update(s.id, body()) : api.suppliers.create(body())), onSuccess: done });
  const guard = useFormGuard(save);
  const del = useMutation({
    mutationFn: () => api.suppliers.remove(s!.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["suppliers"] });
      nav({ to: "/suppliers" });
    },
  });
  const delContract = useMutation({
    mutationFn: (id: string) => api.suppliers.deleteContract(s!.id, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["suppliers"] }),
  });

  return (
    <div {...guard.bind}>
      {s && <TagBar entityType="supplier" entityId={s.id} canEdit={can("suppliers:write")} />}
      <PageHeader
        title={s ? s.name : t("sup.novyDodavatel")}
        subtitle={s ? `${s.significant ? t("sup.vyznamnyDodavatel") : "Dodavatel"}${s.ico ? (" " + t("sup.ico2", { ico: s.ico })) : ""}` : t("sup.vyznamnyDodavatel2PismH")}
        actions={
          <>
            {s?.significant && (
              <a href={api.suppliers.notificationUrl(s.id)} target="_blank" rel="noreferrer">
                <Button variant="secondary">
                  <Mail size={16} /> {t("sup.oznameniDle9Odst3")}
                </Button>
              </a>
            )}
            {s && can("suppliers:write") && <TransferButton entity="suppliers" id={s.id} companyId={s.companyId} />}
            {s && can("suppliers:write") && (
              <Button variant="danger" aria-label={t("common.delete")} title={t("common.delete")} onClick={async () => (await askConfirm(t("sup.smazatDodavateleVcetneSmluv"))) && del.mutate()}>
                <Trash2 size={16} />
              </Button>
            )}
            <EditActions
              isNew={!s}
              editing={editing}
              canEdit={edit}
              onEdit={() => (setTab("overview"), setEditing(true))}
              onCancel={() => (setF(initialForm), setEditing(false))}
              onSave={() => save.mutate()}
              saving={save.isPending}
              saveDisabled={!f.name.trim()}
              saveLabel={s ? t("sup.ulozit") : t("common.create")}
            />
          </>
        }
      />
      {s && s.gaps.length > 0 && (
        <div className="mb-4 space-y-1 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {s.gaps.map((g) => (
            <div key={g} className="flex items-start gap-2">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" color={STATUS_COLORS.serious} /> {g}
            </div>
          ))}
        </div>
      )}
      {save.isSuccess && !editing && <SuccessBox>{t("sup.ulozeno")}</SuccessBox>}
      <ErrorBox error={save.error ?? del.error ?? delContract.error} />

      {s && !editing && (
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { key: "overview" as const, label: t("detail.tab.overview") },
            { key: "contracts" as const, label: t("sup.tab.contracts"), badge: s.contracts.length ? <Badge>{s.contracts.length}</Badge> : undefined },
            { key: "regulation" as const, label: t("sup.tab.regulation") },
            { key: "access" as const, label: t("sup.tab.access"), badge: s.wombat && (s.wombat.manifestPending || s.wombat.undocumented.length || s.wombat.state.status === "error") ? <Badge tone="amber">!</Badge> : undefined },
            { key: "links" as const, label: t("detail.tab.links") },
            { key: "threats" as const, label: t("sth.tab"), badge: s.id && threatSum.data?.bySupplier[s.id] ? <Badge tone="red">{threatSum.data.bySupplier[s.id]}</Badge> : undefined },
            ...(can("assets:read") ? [{ key: "impact" as const, label: t("imp.tab") }] : []),
          ]}
        />
      )}
      {s && !editing && tab === "overview" && (
        <SupplierOverview
          s={s}
          onTab={setTab}
          onUpdated={(nd) => {
            qc.invalidateQueries({ queryKey: ["suppliers"] });
            qc.setQueryData(["suppliers", "detail", nd.id], nd);
            setF((x) => ({ ...x, assets: nd.assets, processIds: nd.processes.map((p) => p.id), riskIds: nd.risks.map((r) => r.id) }));
          }}
        />
      )}

      {(!s || editing) && (
      <>
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("sup.identifikaceAKontakt")} />
          <div className="space-y-4 p-5">
            <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
              <Field label={t("sup.nazev")}>
                <Input value={f.name} disabled={!edit} onChange={(e) => set("name", e.target.value)} />
              </Field>
              <Field label={t("sup.ico3")}>
                <Input value={f.ico ?? ""} disabled={!edit} maxLength={8} inputMode="numeric" onChange={(e) => set("ico", e.target.value.replace(/\D/g, ""))} />
              </Field>
            </div>
            {edit && (
              <AresLookup
                initial={f.ico || f.name}
                onPick={(a) => setF((x) => ({ ...x, name: a.name, ico: a.ico, address: a.address ?? x.address, country: a.country ?? x.country }))}
              />
            )}
            <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
              <Field label={t("sup.sidlo")}>
                <Input value={f.address ?? ""} disabled={!edit} onChange={(e) => set("address", e.target.value)} />
              </Field>
              <Field label={t("sup.stat")}>
                <Input value={f.country ?? ""} disabled={!edit} onChange={(e) => set("country", e.target.value)} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t("sup.kontaktniOsoba")}>
                <Input value={f.contactName ?? ""} disabled={!edit} onChange={(e) => set("contactName", e.target.value)} />
              </Field>
              <Field label={t("sup.eMail")}>
                <Input type="email" value={f.contactEmail ?? ""} disabled={!edit} onChange={(e) => set("contactEmail", e.target.value)} />
              </Field>
              <Field label={t("sup.telefon")}>
                <Input value={f.contactPhone ?? ""} disabled={!edit} onChange={(e) => set("contactPhone", e.target.value)} />
              </Field>
            </div>
            <Field label={t("sup.predmetPlneni")}>
              <Textarea rows={2} value={f.supplyDescription ?? ""} disabled={!edit} onChange={(e) => set("supplyDescription", e.target.value)} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("sup.stav")}>
                <Select value={f.status} disabled={!edit} onChange={(e) => set("status", e.target.value as Form["status"])}>
                  <option value="active">{t("sup.aktivni")}</option>
                  <option value="ended">{t("sup.spolupraceUkoncena")}</option>
                </Select>
              </Field>
              <Field label={t("sup.ownerUnit")} hint={t("sup.ownerUnitHint")}>
                <UnitSelect value={f.ownerUnitId} onChange={(v) => set("ownerUnitId", v)} disabled={!edit} companyId={s?.companyId} ariaLabel={t("sup.ownerUnit")} emptyLabel={t("sup.ownerUnitNone")} />
              </Field>
            </div>
          </div>
        </Card>
        <Card>
          <CardHeader title={t("sup.povinnostiDle9")} subtitle={t("sup.datumDolozeniJednotlivychKrokuZaznam")} />
          <div className="space-y-4 p-5">
            <Checkbox
              checked={f.significant}
              disabled={!edit}
              onChange={(v) => set("significant", v)}
              label={t("sup.vyznamnyDodavatel")}
              hint={t("sup.dodavatelKterySePodiliNa")}
            />
            {f.significant && (
              <Field label={t("sup.oduvodneniVyznamnosti")}>
                <Textarea rows={2} value={f.significanceReason ?? ""} disabled={!edit} onChange={(e) => set("significanceReason", e.target.value)} />
              </Field>
            )}
            <Checkbox
              checked={f.dataOutsideCz}
              disabled={!edit}
              onChange={(v) => set("dataOutsideCz", v)}
              label={t("sup.zpracovavaDataNeboProvozujeAktiva")}
              hint={t("sup.zohledneteVHodnoceniRizikHrozby")}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("sup.hodnoceniRizikPredUzavrenimSmlouvy")} hint={t("sup.9Odst2PismA")}>
                <Input type="date" value={f.riskAssessedAt ?? ""} disabled={!edit} onChange={(e) => set("riskAssessedAt", e.target.value)} />
              </Field>
              <Field label={t("sup.seznameniSPravidlyProDodavatele")} hint={t("sup.9Odst1PismB")}>
                <Input type="date" value={f.rulesAcknowledgedAt ?? ""} disabled={!edit} onChange={(e) => set("rulesAcknowledgedAt", e.target.value)} />
              </Field>
              <Field label={t("sup.informovaniOEvidenci")} hint={t("sup.9Odst1PismE")}>
                <Input type="date" value={f.notifiedAt ?? ""} disabled={!edit} onChange={(e) => set("notifiedAt", e.target.value)} />
              </Field>
              <Field label={t("sup.cJDokladODoruceni")}>
                <Input value={f.notificationRef ?? ""} disabled={!edit} onChange={(e) => set("notificationRef", e.target.value)} />
              </Field>
              <Field label={t("sup.posledniPrezkumPlneni")} hint={t("sup.9Odst1PismG")}>
                <Input type="date" value={f.lastReviewAt ?? ""} disabled={!edit} onChange={(e) => set("lastReviewAt", e.target.value)} />
              </Field>
              <Field label={t("sup.intervalPrezkumuMes")}>
                <Input type="number" min={1} max={36} value={f.reviewIntervalMonths} disabled={!edit} onChange={(e) => set("reviewIntervalMonths", Number(e.target.value) || 12)} />
              </Field>
            </div>
          </div>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title={t("sup.vazby")} subtitle={t("sup.aktivaAProcesyNaKterych")} />
        <div className="grid gap-6 p-5 lg:grid-cols-3">
          <div>
            <div className="mb-2 text-sm font-medium text-slate-700">{t("sup.aktiva")}</div>
            <AssetPicker value={f.assets} onChange={(v) => set("assets", v)} disabled={!edit} />
          </div>
          {mod("processes") && can("processes:read") && (
            <div>
              <div className="mb-2 text-sm font-medium text-slate-700">{t("sup.procesy")}</div>
              <IdMultiSelect
                linkKind="process"
                value={f.processIds}
                onChange={(v) => set("processIds", v)}
                disabled={!edit}
                placeholder={t("sup.pridatProces")}
                emptyLabel={t("sup.zadneProcesy")}
                options={(processes.data ?? []).map((p) => ({ id: p.id, label: `${p.code ? `${p.code} ` : ""}${p.name}` }))}
                known={(s?.processes ?? []).map((p) => ({ id: p.id, label: `${p.code ? `${p.code} ` : ""}${p.name}` }))}
              />
            </div>
          )}
          {mod("risks") && can("risks:read") && (
            <div>
              <div className="mb-2 text-sm font-medium text-slate-700">{t("sup.rizika")}</div>
              <IdMultiSelect
                linkKind="risk"
                value={f.riskIds}
                onChange={(v) => set("riskIds", v)}
                disabled={!edit}
                placeholder={t("sup.pridatRiziko")}
                emptyLabel={t("sup.zadnaRizika")}
                options={(risks.data?.items ?? []).map((r) => ({ id: r.id, label: `${r.code ? `${r.code} ` : ""}${r.name}` }))}
                known={(s?.risks ?? []).map((r) => ({ id: r.id, label: `${r.code ? `${r.code} ` : ""}${r.name}` }))}
              />
              {s && s.risks.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {s.risks.map((r) => (
                    <Link key={r.id} to="/risks/$riskId" params={{ riskId: r.id }} className="inline-flex items-center gap-1 text-xs hover:underline">
                      {r.code ?? r.name} <RiskLevelBadge level={r.level as RiskLevel | null} score={null} />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      </>
      )}

      {s && !editing && tab === "contracts" && (
      <>
        <Card className="mt-2 overflow-hidden" data-testid="supplier-contracts">
          <CardHeader
            title={t("sup.smlouvy")}
            subtitle={t("sup.kontrolaObsahuSmlouvyProtiRelevantnim")}
            action={
              edit && (
                <Button variant="secondary" className="px-2.5 py-1.5 text-xs" onClick={() => setContract("new")}>
                  <FileSignature size={14} /> {t("sup.pridatSmlouvu")}
                </Button>
              )
            }
          />
          {s.contracts.length === 0 ? (
            <EmptyState>{t("sup.zadnaSmlouva")}</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100">
              {s.contracts.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <button className="font-medium hover:text-brand-700" onClick={() => setContract(c)}>
                      {c.title}
                      {c.number && <span className="ml-1.5 text-slate-500">({c.number})</span>}
                    </button>
                    <div className="text-xs text-slate-500">
                      {c.validFrom ? fmtDay(c.validFrom) : "?"} – {c.validTo ? fmtDay(c.validTo) : t("sup.neurcito")} · {c.clauseSet === "cz410" ? t("sup.prilohaC2Vyhl410") : t("sup.prilohaC5Vyhl409")}
                      {c.expired && <span className="ml-1 text-slate-400">{t("sup.vyprsela")}</span>}
                    </div>
                  </div>
                  <ClauseSummary set={c.clauseSet} clauses={c.clauses} />
                  {edit && (
                    <Button variant="ghost" className="px-1.5 py-1 text-red-700" onClick={async () => (await askConfirm(t("sup.smazatSmlouvu"))) && delContract.mutate(c.id)} aria-label={t("sup.smazatSmlouvu2")}>
                      <Trash2 size={13} />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <QuestionnairesCard supplier={s} edit={edit} />
        <SupplierReportsCard supplierId={s.id} edit={can("suppliers:write")} />
        {mod("awareness") && can("awareness:read") && <PersonCertsCard supplierId={s.id} title={t("pc.supplierTitle")} />}
      </>
      )}
      {s && !editing && tab === "regulation" && (
        <>
          <RegulationCard className="mt-2" subjectKind="supplier" subjectId={s.id} ico={s.ico ?? null} canEdit={edit} />
          <DoraProviderCard supplierId={s.id} name={s.name} dora={s.dora ?? {}} edit={edit} />
        </>
      )}
      {s && !editing && tab === "access" && <WombatCard s={s} edit={edit} />}
      {s && !editing && tab === "threats" && <SupplierThreatsPanel supplierId={s.id} />}
      {s && !editing && tab === "impact" && <ImpactPanel supplier={s.id} />}
      {s && !editing && tab === "links" && (
        <>
          <LinkedRecordsCard target="supplier" id={s.id} className="mt-2" />
          <TasksCard kind="supplier" id={s.id} className="mt-6" />
          <LinkedDocsCard kind="supplier" id={s.id} className="mt-6" />
        </>
      )}
      {s && contract && <ContractModal supplier={s} contract={contract === "new" ? null : contract} edit={edit} onClose={() => setContract(null)} onDone={done} />}
    </div>
  );
}

/** Přehled dodavatele (v1.84): význam, smlouvy a § 9 v dlaždicích, kontakt a povinnosti vlevo, vazby vpravo. */
function SupplierOverview({ s, onTab, onUpdated }: { s: SupplierDetail; onTab: (k: "overview" | "contracts" | "regulation" | "access" | "links") => void; onUpdated: (d: SupplierDetail) => void }) {
  const t = useT();
  const can = useCan();
  const mod = useModule();
  // rychlé vazby z přehledu (v1.148): aktiva, procesy a rizika bez přepnutí do úprav
  const qe = s.canEdit;
  const [aq, setAq] = useState("");
  const daq = useDebounced(aq);
  const assetsQ = useQuery({ queryKey: ["assets", "quick", daq], queryFn: () => api.assets.list({ q: daq.trim() || undefined, limit: 50, offset: 0 }), enabled: qe });
  const procQ = useQuery({ queryKey: ["processes", "", ""], queryFn: () => api.processes.list({}), enabled: qe && mod("processes") && can("processes:read") });
  const riskQ = useQuery({ queryKey: ["risks", "list", "all"], queryFn: () => api.risks.list({ limit: 500 }), enabled: qe && mod("risks") && can("risks:read") });
  // v1.151: vazby po jedné (bez přepisu celého seznamu) + odebrání ✕
  const link = async (kind: "assets" | "processes" | "risks", id: string, on: boolean) => onUpdated(await api.suppliers.link(s.id, kind, id, on));
  const [unlinkErr, setUnlinkErr] = useState<unknown>(null);
  const unlinkX = (kind: "assets" | "processes" | "risks", id: string, name: string) =>
    qe && (
      <button type="button" className="text-slate-400 hover:text-red-600" aria-label={`${t("qadd.unlink")} ${name}`} title={t("qadd.unlink")} onClick={() => link(kind, id, false).catch(setUnlinkErr)}>
        <X size={12} />
      </button>
    );
  const date = (v: string | null | undefined) => (v ? fmtDay(v) : <span className="text-amber-700">{t("sup.ov.missing")}</span>);
  const active = s.contracts.filter((c) => !c.expired).length;
  return (
    <div className="mt-4 space-y-6" data-testid="supplier-overview">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label={t("sup.ov.kind")} value={<span className="text-lg">{s.significant ? t("sup.vyznamnyDodavatel") : t("sup.ov.regular")}</span>} note={s.status === "ended" ? t("sup.spolupraceUkoncena") : t("sup.aktivni")} />
        <Kpi label={t("sup.smlouvy")} value={active} note={t("sup.ov.contractsNote", { n: s.contracts.length, missing: s.missingClauses })} noteTone={s.missingClauses ? "amber" : undefined} onClick={() => onTab("contracts")} />
        <Kpi label={t("sup.ov.gaps")} value={s.gaps.length} tone={s.gaps.length ? "amber" : "green"} note={s.significant ? t("sup.ov.gapsNote") : t("sup.ov.notSignificant")} />
        <Kpi
          label={t("sup.posledniPrezkumPlneni")}
          value={<span className="text-lg">{s.lastReviewAt ? fmtDay(s.lastReviewAt) : "—"}</span>}
          tone={s.reviewDue ? "amber" : "slate"}
          note={s.reviewDue ? t("sup.ov.reviewDue") : t("sup.ov.interval", { n: s.reviewIntervalMonths })}
        />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <ViewSection title={t("sup.identifikaceAKontakt")}>
            <ViewItem label={t("sup.ico3")}>{s.ico}</ViewItem>
            <ViewItem label={t("sup.sidlo")}>{[s.address, s.country].filter(Boolean).join(", ")}</ViewItem>
            <ViewItem label={t("sup.kontaktniOsoba")}>{s.contactName}</ViewItem>
            <ViewItem label={t("sup.ov.contact")}>
              {s.contactEmail || s.contactPhone ? (
                <span className="flex flex-col">
                  {s.contactEmail && <a href={`mailto:${s.contactEmail}`} className="text-brand-700 hover:underline">{s.contactEmail}</a>}
                  {s.contactPhone && <span>{s.contactPhone}</span>}
                </span>
              ) : null}
            </ViewItem>
            <ViewItem label={t("sup.predmetPlneni")} wide>
              <Prose text={s.supplyDescription} />
            </ViewItem>
            {s.significant && (
              <ViewItem label={t("sup.oduvodneniVyznamnosti")} wide>
                <Prose text={s.significanceReason} />
              </ViewItem>
            )}
          </ViewSection>
          <ViewSection title={t("sup.povinnostiDle9")} subtitle={t("sup.datumDolozeniJednotlivychKrokuZaznam")}>
            <ViewItem label={t("sup.hodnoceniRizikPredUzavrenimSmlouvy")}>{date(s.riskAssessedAt)}</ViewItem>
            <ViewItem label={t("sup.seznameniSPravidlyProDodavatele")}>{date(s.rulesAcknowledgedAt)}</ViewItem>
            <ViewItem label={t("sup.informovaniOEvidenci")}>
              {s.notifiedAt ? `${fmtDay(s.notifiedAt)}${s.notificationRef ? ` · ${s.notificationRef}` : ""}` : date(null)}
            </ViewItem>
            <ViewItem label={t("sup.zpracovavaDataNeboProvozujeAktiva")}>{s.dataOutsideCz ? t("sup.ov.yes") : t("sup.ov.no")}</ViewItem>
          </ViewSection>
        </div>
        <div className="space-y-6">
          <ViewSection title={t("sup.vazby")} subtitle={t("sup.aktivaAProcesyNaKterych")} cols={1}>
            <ViewItem label={t("sup.ownerUnit")}>{s.ownerUnitName}</ViewItem>
            <ViewItem label={t("sup.aktiva")}>
              <Chips empty={t("rsk.ov.none")}>
                {s.assets.map((a) => (
                  <Chip key={a.id}>
                    <Link to="/assets/$assetId" params={{ assetId: a.id }} className="hover:text-brand-700">
                      {a.name}
                    </Link>
                    {unlinkX("assets", a.id, a.name)}
                  </Chip>
                ))}
              </Chips>
              <ErrorBox error={unlinkErr} />
              {qe && (
                <QuickAdd
                  testId="qa-supplier-asset"
                  title={t("qadd.asset")}
                  loading={assetsQ.isLoading}
                  onQuery={setAq}
                  options={(assetsQ.data?.items ?? []).map((a) => ({ id: a.id, label: a.name }))}
                  exclude={s.assets.map((a) => a.id)}
                  onAdd={(id) => link("assets", id, true)}
                />
              )}
            </ViewItem>
            {mod("processes") && can("processes:read") && (
              <ViewItem label={t("sup.procesy")}>
                <Chips empty={t("sup.zadneProcesy")}>
                  {s.processes.map((p) => (
                    <Chip key={p.id}>
                      <Link to="/processes/$processId" params={{ processId: p.id }} className="hover:text-brand-700">
                        {p.code ? `${p.code} ` : ""}
                        {p.name}
                      </Link>
                      {unlinkX("processes", p.id, p.name)}
                    </Chip>
                  ))}
                </Chips>
                {qe && (
                  <QuickAdd
                    testId="qa-supplier-process"
                    title={t("qadd.process")}
                    loading={procQ.isLoading}
                    options={(procQ.data ?? []).map((p) => ({ id: p.id, label: `${p.code ? `${p.code} ` : ""}${p.name}` }))}
                    exclude={s.processes.map((p) => p.id)}
                    onAdd={(id) => link("processes", id, true)}
                  />
                )}
              </ViewItem>
            )}
            {mod("risks") && can("risks:read") && (
              <ViewItem label={t("sup.rizika")}>
                <Chips empty={t("sup.zadnaRizika")}>
                  {s.risks.map((r) => (
                    <Chip key={r.id}>
                      <Link to="/risks/$riskId" params={{ riskId: r.id }} className="hover:text-brand-700">
                        {r.code ?? r.name}
                      </Link>
                      <RiskLevelBadge level={r.level as RiskLevel | null} score={null} />
                      {unlinkX("risks", r.id, r.code ?? r.name)}
                    </Chip>
                  ))}
                </Chips>
                {qe && (
                  <QuickAdd
                    testId="qa-supplier-risk"
                    title={t("qadd.supplierRisk")}
                    loading={riskQ.isLoading}
                    options={(riskQ.data?.items ?? []).map((r) => ({ id: r.id, label: `${r.code ? `${r.code} ` : ""}${r.name}` }))}
                    exclude={s.risks.map((r) => r.id)}
                    onAdd={(id) => link("risks", id, true)}
                  />
                )}
              </ViewItem>
            )}
          </ViewSection>
          {s.notes && (
            <ViewSection title={t("sup.ov.notes")} cols={1}>
              <ViewItem label="">
                <Prose text={s.notes} />
              </ViewItem>
            </ViewSection>
          )}
        </div>
      </div>
    </div>
  );
}

function ClauseSummary({ set, clauses }: { set: ClauseSet; clauses: Record<string, ClauseState> }) {
  const t = useT();
  const all = CLAUSE_SETS[set];
  const n = (st: ClauseState) => all.filter((c) => clauses[c.key] === st).length;
  const missing = missingClauses(set, clauses);
  return (
    <div className="flex items-center gap-1.5 text-xs">
      <Badge tone="green">{t("sup.obsazeno", { p: n("included") })}</Badge>
      {missing > 0 && <Badge tone="red">{t("sup.chybiNeposouzeno", { missing: missing })}</Badge>}
      {n("not_relevant") > 0 && <Badge>{t("sup.nerelevantni", { p: n("not_relevant") })}</Badge>}
    </div>
  );
}

function ContractModal({
  supplier,
  contract,
  edit,
  onClose,
  onDone,
}: {
  supplier: SupplierDetail;
  contract: ContractDto | null;
  edit: boolean;
  onClose: () => void;
  onDone: (d: SupplierDetail) => void;
}) {
  const t = useT();
  const decree = useCzDecree();
  const [f, setF] = useState<Required<ContractInput>>({
    title: contract?.title ?? "",
    number: contract?.number ?? "",
    validFrom: contract?.validFrom ?? "",
    validTo: contract?.validTo ?? "",
    clauseSet: contract?.clauseSet ?? decree,
    clauses: contract?.clauses ?? {},
    sla: contract?.sla ?? "",
    exitStrategy: contract?.exitStrategy ?? "",
    documentUrl: contract?.documentUrl ?? "",
    note: contract?.note ?? "",
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const save = useMutation({
    mutationFn: () => {
      const nz = (v: string | null | undefined) => (v ? v : null);
      const body: ContractInput = {
        ...f,
        number: nz(f.number),
        validFrom: nz(f.validFrom),
        validTo: nz(f.validTo),
        sla: nz(f.sla),
        exitStrategy: nz(f.exitStrategy),
        documentUrl: nz(f.documentUrl),
        note: nz(f.note),
      };
      return contract ? api.suppliers.updateContract(supplier.id, contract.id, body) : api.suppliers.addContract(supplier.id, body);
    },
    onSuccess: (d) => {
      onDone(d);
      onClose();
    },
  });
  const set_ = f.clauseSet as ClauseSet;
  const clauses = CLAUSE_SETS[set_];
  const allTo = (st: ClauseState) => set("clauses", Object.fromEntries(clauses.map((c) => [c.key, f.clauses[c.key] ?? st])));
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={contract ? contract.title : t("sup.novaSmlouva")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("common.close")}
          </Button>
          {edit && (
            <Button disabled={save.isPending || !f.title.trim()} onClick={() => save.mutate()}>
              {t("sup.ulozit")}
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
        <Field label={t("sup.nazevSmlouvy")}>
          <Input value={f.title} disabled={!edit} onChange={(e) => set("title", e.target.value)} />
        </Field>
        <Field label={t("sup.cislo")}>
          <Input value={f.number ?? ""} disabled={!edit} onChange={(e) => set("number", e.target.value)} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("sup.platnostOd")}>
          <Input type="date" value={f.validFrom ?? ""} disabled={!edit} onChange={(e) => set("validFrom", e.target.value)} />
        </Field>
        <Field label={t("sup.platnostDo")}>
          <Input type="date" value={f.validTo ?? ""} disabled={!edit} onChange={(e) => set("validTo", e.target.value)} />
        </Field>
        <Field label={t("sup.pozadavkyDle")}>
          <Select value={f.clauseSet} disabled={!edit} onChange={(e) => set("clauseSet", e.target.value as ClauseSet)}>
            <option value="cz409">{t("sup.prilohaC5Vyhl4092")}</option>
            <option value="cz410">{t("sup.prilohaC2Vyhl4102")}</option>
          </Select>
        </Field>
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <div className="text-sm font-medium text-slate-700">{t("sup.ustanoveniSmlouvy")}</div>
          {edit && (
            <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => allTo("missing")}>
              {t("sup.neposouzenaOznacitChybi")}
            </Button>
          )}
        </div>
        <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
          {clauses.map((c) => {
            const st = f.clauses[c.key];
            return (
              <li key={c.key} className="flex items-start gap-3 px-3 py-2 text-sm">
                <span className="w-5 shrink-0 font-semibold text-slate-500">{c.key})</span>
                <div className="flex-1">
                  <div className="text-slate-800">{c.text}</div>
                  {c.points && (
                    <ul className="mt-0.5 text-xs text-slate-500">
                      {c.points.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  )}
                </div>
                {edit ? (
                  <Select
                    className="w-36 shrink-0 py-1 text-xs"
                    value={st ?? ""}
                    onChange={(e) => {
                      const next = { ...f.clauses };
                      if (e.target.value) next[c.key] = e.target.value as ClauseState;
                      else delete next[c.key];
                      set("clauses", next);
                    }}
                  >
                    <option value="">{t("sup.neposouzeno")}</option>
                    {CLAUSE_STATES.map((x) => (
                      <option key={x} value={x}>
                        {t.lbl(CLAUSE_LABELS[x])}
                      </option>
                    ))}
                  </Select>
                ) : st ? (
                  <Badge tone={clauseTone[st]}>{t.lbl(CLAUSE_LABELS[st])}</Badge>
                ) : (
                  <span className="text-xs text-slate-400">{t("sup.neposouzeno2")}</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <Field label={t("sup.slaUrovenSluzeb")}>
        <Textarea rows={2} value={f.sla ?? ""} disabled={!edit} onChange={(e) => set("sla", e.target.value)} />
      </Field>
      <Field label={t("sup.exitStrategie")} hint={t("sup.podminkyUkonceniZPohleduBezpecnosti")}>
        <Textarea rows={2} value={f.exitStrategy ?? ""} disabled={!edit} onChange={(e) => set("exitStrategy", e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("sup.odkazNaDokument")} hint={t("sup.spisovaSluzbaDms")}>
          <Input value={f.documentUrl ?? ""} disabled={!edit} onChange={(e) => set("documentUrl", e.target.value)} />
        </Field>
        <Field label={t("sup.poznamka")}>
          <Input value={f.note ?? ""} disabled={!edit} onChange={(e) => set("note", e.target.value)} />
        </Field>
      </div>
      <ErrorBox error={save.error} />
    </Modal>
  );
}
