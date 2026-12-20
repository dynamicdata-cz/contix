/** Slovensko – závažný kybernetický bezpečnostný incident (§ 24 ods. 2 zákona č. 69/2018 Z. z., príl. 1 vyhl. 226/2025; v1.215, ADR-291). */
import { Badge, Checkbox, Field, Input } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { SkClassification, SkCriteria } from "@contix/shared";

const FLAGS = ["protectedData", "gdpLoss", "userLossEur", "casualties", "unauthorizedAccess", "otherOperator", "specialRegulation", "largeScale", "largeDamage", "othersDamage"] as const;

export function SkClassificationPanel({
  value,
  onChange,
  classification,
  critical,
  disabled,
}: {
  value: Partial<SkCriteria>;
  onChange: (v: Partial<SkCriteria>) => void;
  classification: SkClassification;
  critical: boolean;
  disabled: boolean;
}) {
  const t = useT();
  const set = <K extends keyof SkCriteria>(k: K, v: SkCriteria[K] | null) => onChange({ ...value, [k]: v });
  const num = (k: "outageMinutes" | "degradedMinutes" | "persons", label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <Input
        type="number"
        min={0}
        step="1"
        value={value[k] ?? ""}
        disabled={disabled}
        onChange={(e) => set(k, e.target.value === "" ? null : Number(e.target.value))}
        data-testid={`sk-${k}`}
      />
    </Field>
  );
  const c = classification;
  // body prílohy č. 1 vyhlášky 226/2025, písmená § 24 ods. 2 zákona
  const code = (m: string) => (m === "large_scale" ? "§ 24/2" : m === "large_damage" ? "§ 24/2 a)" : m === "others_damage" ? "§ 24/2 b)" : `${t("sk.inc.point")} ${m}`);
  return (
    <div className="space-y-3 rounded-md border border-slate-200 p-3" data-testid="sk-classification">
      <div className="text-sm font-medium text-slate-700">{t("sk.inc.title")}</div>
      <p className="text-xs text-slate-500">
        {t("sk.inc.level", { level: critical ? t("sk.inc.levelCritical") : t("sk.inc.levelEssential"), a: String(c.limits[0]), b: String(c.limits[1]) })}
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {num("outageMinutes", t("sk.inc.outageMinutes"), t("sk.inc.outageHint"))}
        {num("degradedMinutes", t("sk.inc.degradedMinutes"))}
        {num("persons", t("sk.inc.persons"), t("sk.inc.personsHint"))}
      </div>
      {c.outageMinutes != null && value.outageMinutes == null && <p className="text-xs text-slate-500">{t("sk.inc.minutesUsed", { m: String(c.outageMinutes) })}</p>}
      <div className="space-y-1.5">
        {FLAGS.map((k) => (
          <Checkbox key={k} checked={!!value[k]} disabled={disabled} onChange={(v) => set(k, v)} label={t(`sk.inc.${k}`)} />
        ))}
      </div>
      {c.met.length > 0 && (
        <div className="flex flex-wrap gap-1.5" data-testid="sk-met">
          {c.met.map((m) => (
            <Badge key={m} tone="red">
              {code(m)}
            </Badge>
          ))}
        </div>
      )}
      <div className={cn("text-sm", c.severe ? "font-medium text-red-700" : "text-slate-600")} data-testid="sk-result">
        {c.severe ? t("sk.inc.severe", { list: c.met.map(code).join(", ") }) : t("sk.inc.notSevere")}
      </div>
    </div>
  );
}
