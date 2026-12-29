/**
 * Kontinuita → Dosah výpadku (v1.230, ADR-302): vyberete aktivum nebo dodavatele a uvidíte, co se zastaví.
 * Výchozí nabídka jsou aktiva seřazená podle rizika (nejdřív to, co nejvíc bolí).
 */
import { ImpactPanel } from "@/components/impact";
import { continuityNav } from "@/components/moduleNav";
import { Card, PageHeader, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useCan, useModule } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

export function ImpactPage() {
  const t = useT();
  const can = useCan();
  const mod = useModule();
  const [pick, setPick] = useState<string>("");
  const assets = useQuery({ queryKey: ["assets", "impact-pick"], queryFn: () => api.assets.list({ sort: "risk", limit: 500 }) });
  const supOn = mod("suppliers") && can("suppliers:read");
  const sups = useQuery({ queryKey: ["suppliers", "impact-pick"], queryFn: () => api.suppliers.list({}), enabled: supOn });
  const [kind, id] = pick ? (pick.split(":") as ["a" | "s", string]) : [null, null];
  return (
    <>
      <PageHeader title={t("imp.pageTitle")} subtitle={t("imp.pageSub")} nav={continuityNav(t)} />
      <Card className="mb-6 p-5">
        <Select value={pick} onChange={(e) => setPick(e.target.value)} aria-label={t("imp.pick")} data-testid="impact-pick" className="max-w-xl">
          <option value="">{t("imp.pick")}</option>
          <optgroup label={t("imp.kAssets")}>
            {(assets.data?.items ?? []).map((a) => (
              <option key={a.id} value={`a:${a.id}`}>
                {a.name}
              </option>
            ))}
          </optgroup>
          {supOn && (
            <optgroup label={t("imp.suppliers")}>
              {(sups.data ?? []).map((s) => (
                <option key={s.id} value={`s:${s.id}`}>
                  {s.name}
                </option>
              ))}
            </optgroup>
          )}
        </Select>
      </Card>
      {kind === "a" && <ImpactPanel asset={id!} />}
      {kind === "s" && <ImpactPanel supplier={id!} />}
    </>
  );
}
