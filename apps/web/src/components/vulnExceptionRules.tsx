import { Badge, Button, Card, CardHeader, Checkbox, ErrorBox, Field, Input, Modal, Select, SuccessBox, Textarea } from "@/components/ui";
import { askConfirm } from "@/components/ui/overlay";
import { api } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { fmtDate, fmtDay } from "@/lib/utils";
import type { VulnExceptionRuleDto, VulnExceptionRuleInput } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

/* ============================================================
 * Pravidla výjimek (v1.189, ADR-276): výjimka / falešně pozitivní pro CVE + produkt + verzi v celé organizaci.
 * CONTIX ji použije na všechny odpovídající nálezy a při každé synchronizaci i na nové.
 * ============================================================ */

type Form = {
  cveId: string;
  product: string;
  version: string;
  versionMode: "exact" | "atLeast" | "any";
  scope: "company" | "group";
  status: "accepted" | "false_positive";
  reason: string;
  until: string;
  autoApply: boolean;
  active: boolean;
};
export type ExceptionRulePrefill = Partial<Pick<Form, "cveId" | "product" | "version">>;

const toInput = (f: Form): VulnExceptionRuleInput => ({
  cveId: f.cveId.trim() || null,
  product: f.product.trim() || null,
  version: f.versionMode === "any" ? null : f.version.trim() || null,
  versionMode: f.versionMode,
  scope: f.scope,
  status: f.status,
  reason: f.reason,
  until: f.until || null,
  autoApply: f.autoApply,
  active: f.active,
});
const fromRule = (r: VulnExceptionRuleDto): Form => ({
  cveId: r.cveId ?? "",
  product: r.product ?? "",
  version: r.version ?? "",
  versionMode: r.versionMode,
  scope: r.scope,
  status: r.status,
  reason: r.reason,
  until: r.until ?? "",
  autoApply: r.autoApply,
  active: r.active,
});
const invalidate = (qc: ReturnType<typeof useQueryClient>) => {
  for (const k of ["vulns", "vuln-summary", "assets", "asset", "vuln-exception-rules"]) qc.invalidateQueries({ queryKey: [k] });
};

/** Popis rozsahu pravidla jednou větou: „CVE-… · FortiClient VPN 7.4.3.6002 a novější“. */
export function useRuleSummary() {
  const t = useT();
  return (r: Pick<VulnExceptionRuleDto, "cveId" | "product" | "version" | "versionMode">) =>
    [
      r.cveId ?? t("vex.anyCve"),
      r.product ? `${r.product}${r.versionMode === "any" || !r.version ? ` · ${t("vex.allVersions")}` : r.versionMode === "atLeast" ? ` ${r.version} ${t("vex.andNewer")}` : ` ${r.version}`}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
}

export function ExceptionRuleModal({ rule, prefill, onClose }: { rule?: VulnExceptionRuleDto; prefill?: ExceptionRulePrefill; onClose: (msg?: string) => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [f, setF] = useState<Form>(() =>
    rule
      ? fromRule(rule)
      : {
          cveId: prefill?.cveId ?? "",
          product: prefill?.product ?? "",
          version: prefill?.version ?? "",
          versionMode: prefill?.version ? "exact" : "any",
          scope: "company",
          status: "false_positive",
          reason: "",
          until: "",
          autoApply: true,
          active: true,
        },
  );
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const scopeOk = !!(f.cveId.trim() || f.product.trim()) && (f.versionMode === "any" || !!f.version.trim());
  const preview = useMutation({ mutationFn: () => api.vulns.previewExceptionRule({ ...toInput(f), reason: "náhled pravidla" }) });
  useEffect(() => {
    if (!scopeOk) return;
    const h = setTimeout(() => preview.mutate(), 300);
    return () => clearTimeout(h);
  }, [f.cveId, f.product, f.version, f.versionMode, f.scope]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = useMutation({
    mutationFn: () => (rule ? api.vulns.updateExceptionRule(rule.id, toInput(f)) : api.vulns.createExceptionRule(toInput(f))),
    onSuccess: (r) => {
      invalidate(qc);
      onClose(t("vex.saved", { n: r.applied }));
    },
  });
  const p = preview.data;
  return (
    <Modal
      open
      onClose={() => onClose()}
      title={rule ? t("vex.editTitle") : t("vex.newTitle")}
      footer={
        <>
          <Button variant="secondary" onClick={() => onClose()}>
            {t("common.cancelAction")}
          </Button>
          <Button disabled={!scopeOk || f.reason.trim().length < 5 || save.isPending} onClick={() => save.mutate()} data-testid="vex-save">
            {t("vex.save")}
          </Button>
        </>
      }
    >
      <p className="text-sm text-slate-600">{t("vex.intro")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="CVE" hint={t("vex.cveHint")}>
          <Input value={f.cveId} onChange={(e) => set("cveId", e.target.value)} placeholder="CVE-2026-70465" data-testid="vex-cve" />
        </Field>
        <Field label={t("vex.product")} hint={t("vex.productHint")}>
          <Input value={f.product} onChange={(e) => set("product", e.target.value)} placeholder="FortiClient VPN" data-testid="vex-product" />
        </Field>
        <Field label={t("vex.versionMode")}>
          <Select value={f.versionMode} onChange={(e) => set("versionMode", e.target.value as Form["versionMode"])} data-testid="vex-mode">
            <option value="exact">{t("vex.mode.exact")}</option>
            <option value="atLeast">{t("vex.mode.atLeast")}</option>
            <option value="any">{t("vex.mode.any")}</option>
          </Select>
        </Field>
        {f.versionMode !== "any" && (
          <Field label={t("vex.version")}>
            <Input value={f.version} onChange={(e) => set("version", e.target.value)} placeholder="7.4.3.6002" data-testid="vex-version" />
          </Field>
        )}
        <Field label={t("vex.scope")}>
          <Select value={f.scope} onChange={(e) => set("scope", e.target.value as Form["scope"])}>
            <option value="company">{t("vex.scope.company")}</option>
            <option value="group">{t("vex.scope.group")}</option>
          </Select>
        </Field>
        <Field label={t("vex.status")}>
          <Select value={f.status} onChange={(e) => set("status", e.target.value as Form["status"])} data-testid="vex-status">
            <option value="false_positive">{t("vex.status.false_positive")}</option>
            <option value="accepted">{t("vex.status.accepted")}</option>
          </Select>
        </Field>
      </div>
      <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm" data-testid="vex-preview">
        {!scopeOk ? (
          <span className="text-slate-500">{t("vex.needScope")}</span>
        ) : !p ? (
          "…"
        ) : (
          <>
            <span className="font-medium text-slate-900">{t("vex.previewN", { n: p.findings, a: p.assets })}</span>
            {p.sampleAssets.length > 0 && <span className="text-slate-600"> ({p.sampleAssets.join(", ")}{p.assets > p.sampleAssets.length ? ", …" : ""})</span>}
            {p.excludedVersions.length > 0 && (
              <div className="mt-1 text-xs text-amber-800">
                {t("vex.excluded")} {p.excludedVersions.map((x) => `${x.version || "?"} (${x.count})`).join(", ")}
              </div>
            )}
          </>
        )}
      </div>
      <Field label={t("vex.reason")} hint={t("vex.reasonHint")}>
        <Textarea rows={2} value={f.reason} onChange={(e) => set("reason", e.target.value)} data-testid="vex-reason" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("vex.until")} hint={t("vex.untilHint")}>
          <Input type="date" value={f.until} onChange={(e) => set("until", e.target.value)} data-testid="vex-until" />
        </Field>
        <div className="flex flex-col justify-end gap-2 pb-1">
          <Checkbox checked={f.autoApply} onChange={(v) => set("autoApply", v)} label={t("vex.autoApply")} />
          {rule && <Checkbox checked={f.active} onChange={(v) => set("active", v)} label={t("vex.activeLabel")} />}
        </div>
      </div>
      <ErrorBox error={save.error ?? preview.error} />
    </Modal>
  );
}

export function VulnExceptionRulesCard() {
  const t = useT();
  const can = useCan();
  const qc = useQueryClient();
  const write = can("assets:write");
  const summary = useRuleSummary();
  const rules = useQuery({ queryKey: ["vuln-exception-rules"], queryFn: api.vulns.exceptionRules });
  const [edit, setEdit] = useState<VulnExceptionRuleDto | "new" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => api.vulns.deleteExceptionRule(id),
    onSuccess: (r) => {
      invalidate(qc);
      setMsg(t("vex.deleted", { n: r.released }));
    },
  });
  return (
    <Card className="mb-6" data-testid="vex-card">
      <CardHeader
        title={t("vex.title")}
        subtitle={t("vex.sub")}
        action={
          write && (
            <Button variant="secondary" onClick={() => setEdit("new")} data-testid="vex-new">
              <Plus size={15} /> {t("vex.new")}
            </Button>
          )
        }
      />
      {msg && (
        <div className="px-5 pt-3">
          <SuccessBox>{msg}</SuccessBox>
        </div>
      )}
      <ErrorBox error={rules.error ?? remove.error} />
      {(rules.data?.length ?? 0) === 0 ? (
        <p className="px-5 py-4 text-sm text-slate-500">{t("vex.empty")}</p>
      ) : (
        <ul className="divide-y divide-slate-100" data-testid="vex-rules">
          {rules.data!.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5 text-sm">
              <ShieldCheck size={16} className="text-slate-400" />
              <span className="font-medium text-slate-900">{summary(r)}</span>
              <Badge tone={r.status === "false_positive" ? "slate" : "violet"}>{t(`vex.status.${r.status}`)}</Badge>
              {!r.active ? <Badge tone="slate">{t("vex.inactive")}</Badge> : r.expired ? <Badge tone="amber">{t("vex.expired")}</Badge> : null}
              {r.scope === "group" && <Badge tone="blue">{t("vex.scope.group")}</Badge>}
              <span className="text-xs text-slate-500">
                {t("vex.appliedN", { n: r.applied, a: r.assets })}
                {r.until && ` · ${t("vex.untilShort", { d: fmtDay(r.until) })}`}
                {!r.autoApply && ` · ${t("vex.once")}`}
                {r.createdByName && ` · ${r.createdByName}`}
                {r.lastAppliedAt && ` · ${fmtDate(r.lastAppliedAt)}`}
              </span>
              <span className="w-full text-xs text-slate-600">{r.reason}</span>
              {write && (
                <span className="ml-auto flex gap-1">
                  <Button variant="secondary" className="px-2 py-1 text-xs" onClick={() => setEdit(r)}>
                    {t("vex.edit")}
                  </Button>
                  <Button variant="secondary" className="px-2 py-1" onClick={async () => (await askConfirm(t("vex.deleteConfirm", { n: r.applied }))) && remove.mutate(r.id)} aria-label={t("vex.delete")}>
                    <Trash2 size={14} />
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {edit && (
        <ExceptionRuleModal
          rule={edit === "new" ? undefined : edit}
          onClose={(m) => {
            setEdit(null);
            if (m) setMsg(m);
          }}
        />
      )}
    </Card>
  );
}
