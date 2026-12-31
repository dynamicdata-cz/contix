/** Připravený postup opravy u balíčku hardeningu (v1.245, ADR-317): pevné šablony, ke stažení – nic se nespouští. */
import { Button, Modal } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { ansiblePlaybook, fixRunbook, hardeningFixFor, powershellScript } from "@contix/shared";
import { Check, Copy, Download, Wrench } from "lucide-react";
import { useState } from "react";

function download(name: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function FixPlanButton({ checkId, title, hosts }: { checkId: string; title: string; hosts: string[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!hardeningFixFor(checkId)) return null;
  return (
    <>
      <Button variant="secondary" className="px-2.5 py-1 text-xs" data-testid="hfx-open" onClick={() => setOpen(true)}>
        <Wrench size={13} /> {t("hfx.open")}
      </Button>
      {open && <FixPlanModal checkId={checkId} title={title} hosts={hosts} onClose={() => setOpen(false)} />}
    </>
  );
}

function FixPlanModal({ checkId, title, hosts, onClose }: { checkId: string; title: string; hosts: string[]; onClose: () => void }) {
  const t = useT();
  const lang = t.locale === "cs" ? "cs" : "en";
  const fx = hardeningFixFor(checkId)!;
  const runbook = fixRunbook(checkId, title, hosts, lang)!;
  const script = fx.family === "linux" ? ansiblePlaybook(checkId, title, hosts)! : powershellScript(checkId, title)!;
  const [tab, setTab] = useState<"runbook" | "script">("runbook");
  const base = `contix-${checkId.replace(/[^a-z0-9]+/gi, "-")}`;
  const text = tab === "runbook" ? runbook : script;
  return (
    <Modal open wide onClose={onClose} title={t("hfx.title", { title })}>
      <div className="space-y-3" data-testid="hfx-modal">
        <p className="rounded bg-amber-50 p-2.5 text-sm text-amber-900">{fx.caution[lang]}</p>
        <p className="text-xs text-slate-500">{t("hfx.intro")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 text-xs">
            {(["runbook", "script"] as const).map((k) => (
              <button key={k} type="button" className={`rounded-full px-2.5 py-1 ${tab === k ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`} onClick={() => setTab(k)}>
                {k === "runbook" ? t("hfx.runbook") : fx.family === "linux" ? "Ansible" : "PowerShell"}
              </button>
            ))}
          </div>
          <span className="ml-auto" />
          <CopyButton text={text} />
          <Button variant="secondary" className="px-2.5 py-1 text-xs" data-testid="hfx-download-md" onClick={() => download(`${base}.md`, runbook, "text/markdown")}>
            <Download size={13} /> {t("hfx.downloadRunbook")}
          </Button>
          <Button variant="secondary" className="px-2.5 py-1 text-xs" data-testid="hfx-download-script" onClick={() => download(fx.family === "linux" ? `${base}.yml` : `${base}.ps1`, script)}>
            <Download size={13} /> {fx.family === "linux" ? t("hfx.downloadAnsible") : t("hfx.downloadPs")}
          </Button>
        </div>
        <pre className="max-h-[55vh] overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3 text-xs" data-testid="hfx-text">{text}</pre>
      </div>
    </Modal>
  );
}

function CopyButton({ text }: { text: string }) {
  const t = useT();
  const [ok, setOk] = useState(false);
  return (
    <Button
      variant="secondary"
      className="px-2.5 py-1 text-xs"
      onClick={() =>
        void navigator.clipboard?.writeText(text).then(() => {
          setOk(true);
          setTimeout(() => setOk(false), 1500);
        })
      }
    >
      {ok ? <Check size={13} /> : <Copy size={13} />} {t("hfx.copy")}
    </Button>
  );
}
