/**
 * Administrace → Menu podle role (v1.228, ADR-300): organizace si upraví položky sekce „Pro vaši roli“
 * pro každý profil. Mění se jen uspořádání menu, oprávnění rozhodují dál. Upozorní na položky, které
 * systémové role profilu neuvidí.
 */
import { askConfirm } from "@/components/ui/overlay";
import { Badge, Button, Card, CardHeader, ErrorBox, Select, SuccessBox } from "@/components/ui";
import { api } from "@/lib/api";
import { useMe, useRefreshMe } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  MODULE_KEYS,
  NAV_KEYS,
  NAV_PRIMARY,
  NAV_PROFILE_MAX,
  NAV_PROFILES,
  ROLE_NAV_PROFILE,
  SYSTEM_ROLES,
  navKeyHiddenFor,
  navKeyLabel,
  navProfileItems,
  type NavProfile,
} from "@contix/shared";
import { useMutation } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useEffect, useState } from "react";

export function AdminNavProfilesPage() {
  const t = useT();
  const me = useMe();
  const refresh = useRefreshMe();
  const [profile, setProfile] = useState<NavProfile>("manager");
  const saved = navProfileItems(profile, me.navProfiles);
  const custom = !!me.navProfiles?.[profile];
  const [items, setItems] = useState<string[]>([...saved]);
  const [done, setDone] = useState<string | null>(null);
  // přepnutí profilu nebo uložení: začít od uloženého stavu
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setItems([...navProfileItems(profile, me.navProfiles)]), [profile, me.navProfiles]);

  const save = useMutation({
    mutationFn: (keys: string[] | null) => api.admin.setNavProfile(profile, keys),
    onSuccess: async (_, keys) => {
      await refresh();
      setDone(keys ? t("navadm.saved") : t("navadm.resetDone"));
    },
  });

  const label = (k: string) => t(navKeyLabel(k) ?? "nav.overview");
  const roles = SYSTEM_ROLES.filter((r) => ROLE_NAV_PROFILE[r.key] === profile);
  const roleName = (key: string) => SYSTEM_ROLES.find((r) => r.key === key)?.name ?? key;
  const available = NAV_KEYS.filter((k) => !items.includes(k)).sort((a, b) => label(a).localeCompare(label(b), "cs"));
  const dirty = items.join("|") !== saved.join("|");
  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d]!, next[i]!];
    setItems(next);
  };

  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-slate-500">{t("navadm.intro")}</p>
      <Card>
        <CardHeader
          title={t("navadm.title")}
          subtitle={roles.length ? t("navadm.roles", { roles: roles.map((r) => r.name).join(", ") }) : undefined}
          action={custom ? <Badge tone="amber">{t("navadm.custom")}</Badge> : <Badge>{t("navadm.default")}</Badge>}
        />
        <div className="space-y-4 p-5">
          <ErrorBox error={save.error} />
          {done && <SuccessBox>{done}</SuccessBox>}
          <Select
            value={profile}
            onChange={(e) => {
              setDone(null);
              setProfile(e.target.value as NavProfile);
            }}
            aria-label={t("navadm.profile")}
            data-testid="navadm-profile"
            className="max-w-sm"
          >
            {NAV_PROFILES.map((p) => (
              <option key={p} value={p}>
                {t(`navp.${p}`)}
              </option>
            ))}
          </Select>

          <ol className="divide-y divide-slate-100 rounded-lg border border-slate-200" data-testid="navadm-items">
            {items.map((k, i) => {
              const hidden = navKeyHiddenFor(k, roles, MODULE_KEYS);
              return (
                <li key={k} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <span className="w-6 text-right text-xs text-slate-400">{i + 1}.</span>
                  <span className="flex-1">
                    {label(k)}
                    {hidden.length > 0 && <span className="ml-2 text-xs text-amber-700">{t("navadm.hidden", { roles: hidden.map(roleName).join(", ") })}</span>}
                  </span>
                  <button type="button" className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("navadm.up", { item: label(k) })}>
                    <ArrowUp size={15} />
                  </button>
                  <button type="button" className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label={t("navadm.down", { item: label(k) })}>
                    <ArrowDown size={15} />
                  </button>
                  <button type="button" className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-30" disabled={items.length === 1} onClick={() => setItems(items.filter((x) => x !== k))} aria-label={t("navadm.remove", { item: label(k) })}>
                    <X size={15} />
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="flex flex-wrap items-center gap-2">
            <Select value="" onChange={(e) => e.target.value && setItems([...items, e.target.value])} disabled={items.length >= NAV_PROFILE_MAX} aria-label={t("navadm.add")} data-testid="navadm-add" className="max-w-sm">
              <option value="">{items.length >= NAV_PROFILE_MAX ? t("navadm.full", { n: NAV_PROFILE_MAX }) : t("navadm.add")}</option>
              {available.map((k) => (
                <option key={k} value={k}>
                  {label(k)}
                </option>
              ))}
            </Select>
          </div>

          <div className={cn("flex flex-wrap gap-2 border-t border-slate-100 pt-4")}>
            <Button disabled={!dirty || save.isPending} onClick={() => save.mutate(items)}>
              {t("navadm.save")}
            </Button>
            <Button variant="secondary" disabled={!dirty} onClick={() => setItems([...saved])}>
              {t("navadm.discard")}
            </Button>
            <Button
              variant="secondary"
              disabled={!custom || save.isPending}
              onClick={async () => {
                if (await askConfirm(t("navadm.resetConfirm"), { title: t("navadm.reset"), confirmLabel: t("navadm.reset"), danger: false })) save.mutate(null);
              }}
            >
              {t("navadm.reset")}
            </Button>
          </div>
          <p className="text-xs text-slate-500">{t("navadm.defaultIs", { items: NAV_PRIMARY[profile].map(label).join(", ") })}</p>
        </div>
      </Card>
    </div>
  );
}
