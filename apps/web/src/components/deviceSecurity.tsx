import { Badge, Button, Card, CardHeader, ErrorBox } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { fmtDate } from "@/lib/utils";
import {
  DEVICE_PROFILE_LABELS,
  DEVICE_PROFILES,
  DeviceChecklist,
  deviceChecksFor,
  DEVICE_CHECK_VALID_DAYS,
  evaluateFirmware,
  firmwareInputOf,
  type AssetDto,
  type DeviceCheckState,
  type DeviceProfile,
} from "@contix/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

/** Typy aktiv bez agenta, u kterých se hlídá firmware a ruční kontrolní seznam (v1.209, ADR-285). */
export const DEVICE_SECURITY_TYPES = ["network_device", "security_device", "storage", "iot_ot"] as const;

const defaultProfile = (assetType: string): DeviceProfile => (assetType === "storage" ? "nas" : "router");

/** Firmware podle katalogu výrobce a ruční kontrolní seznam zabezpečení zařízení. */
export function DeviceSecurityCard({ asset }: { asset: AssetDto & { canEdit?: boolean } }) {
  const t = useT();
  const qc = useQueryClient();
  const tx = (x: { cs: string; en: string }) => (t.locale === "cs" ? x.cs : x.en);
  const fw = evaluateFirmware(firmwareInputOf(asset));
  const parsed = DeviceChecklist.safeParse((asset.attributes ?? {}).deviceChecklist);
  const list = parsed.success ? parsed.data : null;
  const profile = list?.profile ?? defaultProfile(asset.assetType);
  const save = useMutation({
    mutationFn: (v: { profile: DeviceProfile; items: Record<string, { state: DeviceCheckState } | null> }) => api.assets.deviceChecklist(asset.id, v),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["asset", asset.id] });
      qc.invalidateQueries({ queryKey: ["assets"] });
    },
  });
  const now = Date.now();
  const checks = deviceChecksFor(profile);
  const states: { s: DeviceCheckState; label: string; tone: "green" | "red" | "slate" }[] = [
    { s: "ok", label: t("dev.ok"), tone: "green" },
    { s: "fail", label: t("dev.fail"), tone: "red" },
    { s: "na", label: t("dev.na"), tone: "slate" },
  ];
  return (
    <Card className="lg:col-span-3" data-testid="device-security">
      <CardHeader title={t("dev.title")} subtitle={t("dev.subtitle")} />
      <div className="space-y-4 px-5 py-4 text-sm">
        <section data-testid="device-firmware">
          <h3 className="mb-1 font-medium">{t("dev.fw")}</h3>
          {!fw ? (
            <p className="text-slate-500">{t("dev.fwUnknown")}</p>
          ) : (
            <div className="space-y-1">
              <p>
                {fw.product}: <span className="font-mono">{fw.version}</span>{" "}
                {fw.eol?.passed ? <Badge tone="red">{t("dev.fwEol", { date: fw.eol.date })}</Badge> : fw.open.length ? <Badge tone="red">{t("dev.fwVuln")}</Badge> : fw.upToDate ? <Badge tone="green">{t("dev.fwCurrent")}</Badge> : <Badge tone="amber">{t("dev.fwOlder", { latest: fw.latest ?? "" })}</Badge>}
              </p>
              {fw.open.map((a) => (
                <p key={a.ids[0]} className="text-slate-700">
                  <a className="underline" href={a.url} target="_blank" rel="noreferrer">{a.ids.join(", ")}</a> – {tx(a.title)} ({t("dev.fixedIn", { v: a.fixedIn })})
                </p>
              ))}
              {fw.path.length > 0 && <p className="text-slate-700">{t("dev.path")}: <span className="font-mono">{[fw.version, ...fw.path].join(" → ")}</span></p>}
            </div>
          )}
        </section>
        <section>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className="font-medium">{t("dev.checklist")}</h3>
            <select
              className="rounded border border-slate-300 px-2 py-1 text-sm"
              aria-label={t("dev.profile")}
              value={profile}
              disabled={!asset.canEdit || save.isPending}
              onChange={(e) => save.mutate({ profile: e.target.value as DeviceProfile, items: {} })}
            >
              {DEVICE_PROFILES.map((p) => (
                <option key={p} value={p}>{tx(DEVICE_PROFILE_LABELS[p])}</option>
              ))}
            </select>
            <span className="text-xs text-slate-500">{t("dev.validity", { days: DEVICE_CHECK_VALID_DAYS })}</span>
          </div>
          <ErrorBox error={save.error} />
          <ul className="divide-y divide-slate-100">
            {checks.map((c) => {
              const it = list?.profile === profile ? list.items[c.id] : undefined;
              const expired = it && now - new Date(it.at).getTime() > DEVICE_CHECK_VALID_DAYS * 86_400_000;
              return (
                <li key={c.id} className="flex flex-wrap items-start justify-between gap-2 py-2" data-testid={`device-check-${c.id}`}>
                  <div className="min-w-0 flex-1">
                    <p>
                      {tx(c.title)} {c.sev === "high" && <Badge tone="amber">{t("dev.high")}</Badge>}
                    </p>
                    <p className="text-xs text-slate-500">{tx(c.how)}</p>
                    {it && (
                      <p className={expired ? "text-xs text-amber-700" : "text-xs text-slate-500"}>
                        {t("dev.confirmed", { date: fmtDate(it.at), by: it.by ?? "" })}{expired ? ` – ${t("dev.expired")}` : ""}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-1">
                    {states.map((s) => (
                      <Button
                        key={s.s}
                        className="px-2 py-1 text-xs"
                        variant={it?.state === s.s ? "primary" : "secondary"}
                        disabled={!asset.canEdit || save.isPending}
                        onClick={() => save.mutate({ profile, items: { [c.id]: { state: s.s } } })}
                      >
                        {s.label}
                      </Button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </Card>
  );
}
