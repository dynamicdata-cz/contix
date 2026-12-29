/**
 * Měsíční prohlášení vedení (v1.234, ADR-306): neměnný stav za měsíc a potvrzení seznámení statutárů.
 * Na Přehledu pro vedení – nahoře výzva k potvrzení, pod ní archiv s potvrzeními (důkaz pro kontrolu).
 */
import { Badge, Button, Card, CardHeader, ErrorBox, Input } from "@/components/ui";
import { api } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Printer, ShieldCheck } from "lucide-react";
import { useState } from "react";

export function LeadershipStatementCard() {
  const t = useT();
  const qc = useQueryClient();
  const me = useMe();
  const cur = useQuery({ queryKey: ["leadership", "statement", "current"], queryFn: api.leadership.current });
  const list = useQuery({ queryKey: ["leadership", "statements"], queryFn: api.leadership.list });
  const [note, setNote] = useState("");
  const ack = useMutation({
    mutationFn: (id: string) => api.leadership.ack(id, { note: note.trim() || undefined }),
    onSuccess: () => {
      setNote("");
      qc.invalidateQueries({ queryKey: ["leadership"] });
    },
  });
  const s = cur.data;
  const month = (p: string) => {
    const [y, m] = p.split("-").map(Number);
    return new Date(Date.UTC(y!, m! - 1, 1)).toLocaleDateString(t.locale === "cs" ? "cs-CZ" : "en-GB", { month: "long", year: "numeric" });
  };
  return (
    <Card data-testid="lead-statement">
      <CardHeader
        title={s ? t("ls.title", { month: month(s.period) }) : t("ls.titleShort")}
        subtitle={t("ls.sub")}
        action={
          s && (
            <a href={`/api/leadership/statements/${s.id}/print.html`} target="_blank" rel="noreferrer">
              <Button variant="secondary">
                <Printer size={15} /> {t("ls.print")}
              </Button>
            </a>
          )
        }
      />
      <div className="space-y-4 p-5">
        <ErrorBox error={cur.error ?? ack.error} />
        {s && (
          <>
            {s.acknowledgedByMe ? (
              <p className="flex items-center gap-2 text-sm text-emerald-800" data-testid="ls-done">
                <CheckCircle2 size={18} /> {t("ls.youConfirmed", { at: new Date(s.acks.find((a) => a.userId === me.user.id)?.at ?? s.createdAt).toLocaleDateString() })}
              </p>
            ) : (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm text-amber-900">{t("ls.ask")}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("ls.notePh")} className="max-w-md" data-testid="ls-note" />
                  <Button onClick={() => ack.mutate(s.id)} disabled={ack.isPending} data-testid="ls-ack">
                    <ShieldCheck size={15} /> {t("ls.confirm")}
                  </Button>
                </div>
              </div>
            )}
            {s.acks.length > 0 && (
              <div className="text-sm text-slate-700">
                <span className="text-slate-500">{t("ls.confirmedBy")} </span>
                {s.acks.map((a) => `${a.name} (${new Date(a.at).toLocaleDateString()})`).join(", ")}
              </div>
            )}
          </>
        )}
        {(list.data?.length ?? 0) > 1 && (
          <div>
            <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{t("ls.archive")}</div>
            <ul className="divide-y divide-slate-100 rounded-md border border-slate-200 text-sm" data-testid="ls-archive">
              {list.data!.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                  <span className="w-40 font-medium text-slate-900">{month(x.period)}</span>
                  <span className="flex gap-1">
                    {x.tones.bad > 0 && <Badge tone="red">{x.tones.bad}</Badge>}
                    {x.tones.warn > 0 && <Badge tone="amber">{x.tones.warn}</Badge>}
                    {x.tones.ok > 0 && <Badge tone="green">{x.tones.ok}</Badge>}
                  </span>
                  <span className={cn("text-xs", x.acks.length ? "text-slate-600" : "text-amber-700")}>{x.acks.length ? t("ls.acks", { n: x.acks.length }) : t("ls.noAcks")}</span>
                  <a href={`/api/leadership/statements/${x.id}/print.html`} target="_blank" rel="noreferrer" className="ml-auto text-xs text-brand-700 hover:underline">
                    {t("ls.print")}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}
