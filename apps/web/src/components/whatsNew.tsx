import { Button, Modal } from "@/components/ui";
import { api } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { CONTIX_VERSION, WHATS_NEW, compareVersions, whatsNewSince, type WhatsNewEntry } from "@contix/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { useEffect, useState } from "react";

/* ================= Co je nového (v1.125, ADR-216) ================= */

const OPEN_EVENT = "contix:whats-new";
/** Otevře přehled novinek (nabídka uživatele). */
export const openWhatsNew = () => window.dispatchEvent(new Event(OPEN_EVENT));

function Entries({ list, onNavigate }: { list: WhatsNewEntry[]; onNavigate: () => void }) {
  const t = useT();
  return (
    <div className="space-y-4" data-testid="whats-new-list">
      {list.map((e) => (
        <section key={e.version}>
          <h3 className="mb-1 text-sm font-semibold text-slate-900">{t("wn.version", { v: e.version })}</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
            {e.items.map((it) => (
              <li key={it.text}>
                {t.lbl(it.text)}{" "}
                {it.link && (
                  <Link to={it.link} onClick={onNavigate} className="text-brand-700 hover:underline">
                    {t("wn.open")}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Pruh nad obsahem stránky: jednou po aktualizaci, dokud ho uživatel nezavře. */
export function WhatsNewBanner() {
  const t = useT();
  const me = useMe();
  const qc = useQueryClient();
  const [modal, setModal] = useState<"new" | "all" | null>(null);
  const fresh = whatsNewSince(me.seenVersion, CONTIX_VERSION);
  const seen = useMutation({ mutationFn: api.auth.markSeen, onSuccess: () => qc.invalidateQueries({ queryKey: ["me"] }) });
  useEffect(() => {
    const h = () => setModal("all");
    window.addEventListener(OPEN_EVENT, h);
    return () => window.removeEventListener(OPEN_EVENT, h);
  }, []);
  const close = () => {
    if (modal === "new") seen.mutate();
    setModal(null);
  };
  return (
    <>
      {fresh.length > 0 && !seen.isSuccess && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm text-brand-900" role="status" data-testid="whats-new-banner">
          <Sparkles size={16} className="shrink-0" />
          <span className="min-w-0 flex-1">
            <strong>{t("wn.bannerTitle", { v: CONTIX_VERSION })}</strong> {t.lbl(fresh[0]!.items[0]!.text)}
          </span>
          <Button variant="secondary" onClick={() => setModal("new")}>
            {t("wn.showAll")}
          </Button>
          <Button variant="secondary" onClick={() => seen.mutate()} data-testid="whats-new-dismiss">
            {t("wn.dismiss")}
          </Button>
        </div>
      )}
      {modal && (
        <Modal
          open
          onClose={close}
          title={t("wn.title")}
          footer={
            <Button onClick={close} data-testid="whats-new-close">
              {t("wn.close")}
            </Button>
          }
        >
          <Entries list={modal === "new" ? fresh : WHATS_NEW.filter((e) => compareVersions(e.version, CONTIX_VERSION) <= 0).slice(0, 10)} onNavigate={close} />
        </Modal>
      )}
    </>
  );
}
