/** Rychlé přidání vazby z detailu bez přepnutí do úprav (v1.148, ADR-238): „+ Přidat“ → hledání → kliknutí uloží. */
import { Button, ErrorBox, Input, Modal } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { useMutation } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";

export type QuickOption = { id: string; label: string; hint?: string };

export function QuickAdd({
  title,
  options,
  exclude,
  onAdd,
  testId,
  loading,
  onQuery,
}: {
  title: string;
  options: QuickOption[];
  exclude: string[];
  onAdd: (id: string) => Promise<unknown>;
  testId: string;
  loading?: boolean;
  /** Hledání na serveru (velké seznamy, např. aktiva): rodič podle textu načte `options`. */
  onQuery?: (q: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const add = useMutation({ mutationFn: onAdd, onSuccess: () => setOpen(false) });
  const rows = useMemo(() => {
    const ex = new Set(exclude);
    const n = onQuery ? "" : q.trim().toLocaleLowerCase("cs");
    return options.filter((o) => !ex.has(o.id) && (!n || `${o.label} ${o.hint ?? ""}`.toLocaleLowerCase("cs").includes(n))).slice(0, 50);
  }, [options, exclude, q, onQuery]);
  return (
    <>
      <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => { setQ(""); onQuery?.(""); add.reset(); setOpen(true); }} data-testid={testId}>
        <Plus size={13} /> {t("qadd.add")}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={title}>
        <div className="space-y-3">
          <Input placeholder={t("qadd.search")} value={q} onChange={(e) => (setQ(e.target.value), onQuery?.(e.target.value))} aria-label={t("qadd.search")} />
          <ErrorBox error={add.error} />
          {loading ? (
            <p className="text-sm text-slate-500">{t("qadd.loading")}</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-slate-500">{t("qadd.none")}</p>
          ) : (
            <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200" data-testid={`${testId}-list`}>
              {rows.map((o) => (
                <li key={o.id}>
                  <button type="button" disabled={add.isPending} onClick={() => add.mutate(o.id)} className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50 disabled:opacity-50">
                    <div className="font-medium text-slate-800">{o.label}</div>
                    {o.hint && <div className="line-clamp-1 text-xs text-slate-500">{o.hint}</div>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>
    </>
  );
}
