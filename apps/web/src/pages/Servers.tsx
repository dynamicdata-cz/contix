import { HostList } from "@/components/hostInventory";
import { assetsNav } from "@/components/moduleNav";
import { PageHeader } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { Link } from "@tanstack/react-router";

/**
 * Hardening zařízení (v1.198): servery, stanice a notebooky hlášené sběrači a agenty CONTIX – záložka Aktiv.
 * V1.196 to byla samostatná položka menu „Servery“; adresa /servers přesměruje sem.
 */
export function AssetHardeningPage() {
  const t = useT();
  return (
    <>
      <PageHeader
        nav={assetsNav(t)}
        title={t("ahd.title")}
        subtitle={t("ahd.subtitle")}
        actions={
          <Link to="/discovery/map" className="text-sm text-brand-700 hover:underline">
            {t("imap.open")} →
          </Link>
        }
      />
      <HostList />
    </>
  );
}
