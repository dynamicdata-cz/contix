/** DORA – klasifikace incidentu podle nařízení v přenesené pravomoci (EU) 2024/1772 (v1.141, ADR-231). */
import { Badge, Checkbox, Field, Input } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { DORA_REPUTATION, DORA_THRESHOLDS, type DoraClassification, type DoraCriteria, type DoraReputation } from "@contix/shared";

export function DoraClassificationPanel({
  value,
  onChange,
  classification,
  classifiedAt,
  onClassifiedAt,
  disabled,
}: {
  value: Partial<DoraCriteria>;
  onChange: (v: Partial<DoraCriteria>) => void;
  classification: DoraClassification;
  classifiedAt: string;
  onClassifiedAt: (v: string) => void;
  disabled: boolean;
}) {
  const t = useT();
  const set = <K extends keyof DoraCriteria>(k: K, v: DoraCriteria[K] | null) => onChange({ ...value, [k]: v });
  const num = (k: keyof DoraCriteria, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <Input
        type="number"
        min={0}
        step="any"
        value={(value[k] as number | null | undefined) ?? ""}
        disabled={disabled}
        onChange={(e) => set(k, (e.target.value === "" ? null : Number(e.target.value)) as never)}
        data-testid={`dora-${k}`}
      />
    </Field>
  );
  const rep = new Set(value.reputation ?? []);
  const c = classification;
  return (
    <div className="space-y-3 rounded-md border border-slate-200 p-3" data-testid="dora-classification">
      <div className="text-sm font-medium text-slate-700">{t("dora.inc.title")}</div>
      <Checkbox checked={!!value.significantServices} disabled={disabled} onChange={(v) => set("significantServices", v)} label={t("dora.inc.significantServices")} hint={t("dora.inc.significantServicesHint")} />
      <Checkbox checked={!!value.maliciousAccess} disabled={disabled} onChange={(v) => set("maliciousAccess", v)} label={t("dora.inc.maliciousAccess")} hint={t("dora.inc.maliciousAccessHint")} />

      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{t("dora.th.clients")}</div>
      <div className="grid gap-3 sm:grid-cols-2">
        {num("clientsAffected", t("dora.inc.clientsAffected"), t("dora.inc.clientsAffectedHint"))}
        {num("clientsTotal", t("dora.inc.clientsTotal"))}
        {num("counterpartiesAffected", t("dora.inc.counterpartiesAffected"))}
        {num("counterpartiesTotal", t("dora.inc.counterpartiesTotal"))}
        {num("transactionsPct", t("dora.inc.transactionsPct"))}
        {num("transactionsValuePct", t("dora.inc.transactionsValuePct"))}
      </div>
      <Checkbox checked={!!value.significantClients} disabled={disabled} onChange={(v) => set("significantClients", v)} label={t("dora.inc.significantClients")} />

      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{t("dora.th.reputation")}</div>
      <div className="space-y-1.5">
        {DORA_REPUTATION.map((r) => (
          <Checkbox
            key={r}
            checked={rep.has(r)}
            disabled={disabled}
            onChange={(v) => set("reputation", (v ? [...rep, r] : [...rep].filter((x) => x !== r)) as DoraReputation[])}
            label={t(`dora.rep.${r}`)}
          />
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {num("memberStates", t("dora.inc.memberStates"))}
        {num("economicEur", t("dora.inc.economicEur"), t("dora.inc.economicEurHint"))}
      </div>
      <Checkbox checked={!!value.dataImpact} disabled={disabled} onChange={(v) => set("dataImpact", v)} label={t("dora.inc.dataImpact")} />
      <p className="text-xs text-slate-500">{t("dora.inc.durationNote", { h: c.durationHours == null ? "—" : String(c.durationHours) })}</p>

      <div className="flex flex-wrap gap-1.5" data-testid="dora-met">
        {DORA_THRESHOLDS.map((k) => (
          <Badge key={k} tone={c.met.includes(k) ? "red" : "slate"}>
            {t(`dora.th.${k}`)}
          </Badge>
        ))}
      </div>
      <div className={cn("text-sm", c.major ? "font-medium text-red-700" : "text-slate-600")} data-testid="dora-result">
        {c.major ? t("dora.inc.major") : !c.significantServices ? t("dora.inc.notMajorServices") : t("dora.inc.notMajor", { n: c.met.length })}
      </div>
      {c.major && (
        <Field label={t("dora.inc.classifiedAt")} hint={t("dora.inc.classifiedAtHint")}>
          <Input type="datetime-local" value={classifiedAt} disabled={disabled} onChange={(e) => onClassifiedAt(e.target.value)} data-testid="dora-classifiedAt" />
        </Field>
      )}
    </div>
  );
}
