import { HostList } from "@/components/hostInventory";
import { PageHeader } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { Link } from "@tanstack/react-router";

/** Servery ze sběračů a agentů (v1.196) – vlastní položka menu; dřív jen dole na stránce Zjišťování a import. */
export function ServersPage() {
  const t = useT();
  return (
    <>
      <PageHeader
        title={t("nav.servers")}
        subtitle={t("srv.subtitle")}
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
