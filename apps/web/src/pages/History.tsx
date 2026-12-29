/**
 * Stroj času (v1.233, ADR-305): stav k libovolnému dni a co se od té doby změnilo – rizika, opatření,
 * prohlášení o aplikovatelnosti hlavního rámce a platné dokumenty.
 */
import { auditNav } from "@/components/moduleNav";
import { Badge, Card, EmptyState, ErrorBox, Input, PageHeader, type Tone } from "@/components/ui";
import { Tabs } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { ChangeKind, StateChange } from "@contix/shared";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";

const KIND_TONE: Record<ChangeKind, Tone> = { added: "green", removed: "red", changed: "amber", same: "slate" };
const todayIso = () => new Date().toISOString().slice(0, 10);
const monthAgo = () => new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);

export function HistoryPage() {
  const t = useT();
  const [date, setDate] = useState(monthAgo());
  const [tab, setTab] = useState<"risks" | "controls" | "soa" | "docs">("risks");
  const [all, setAll] = useState(false);
  const q = useQuery({ queryKey: ["history", date], queryFn: () => api.history.at(date), enabled: !!date });
  const d = q.data;
  const s = d?.summary;
  const changed = (c: Record<ChangeKind, number>) => c.added + c.removed + c.changed;
  return (
    <>
      <PageHeader nav={auditNav(t)} title={t("tmach.title")} subtitle={t("tmach.subtitle")} />
      <Card className="mb-6 p-5">
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-sm">
            <span className="mb-1 block font-medium text-slate-700">{t("tmach.date")}</span>
            <Input type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} data-testid="tm-date" className="w-48" />
          </label>
          {d && (
            <p className="text-sm text-slate-600" data-testid="tm-basis">
              {d.snapshotDay ? t("tmach.basis", { day: d.snapshotDay }) : d.firstSnapshotDay ? t("tmach.noSnapshotBefore", { first: d.firstSnapshotDay }) : t("tmach.noSnapshots")}
            </p>
          )}
        </div>
        {s && (
          <div className="mt-4 grid gap-4 sm:grid-cols-4">
            <Stat label={t("tmach.k.compliance")} value={`${s.complianceThen ?? "—"} % → ${s.complianceNow ?? "—"} %`} />
            <Stat label={t("tmach.k.risks")} value={changed(s.risks)} />
            <Stat label={t("tmach.k.controls")} value={changed(s.controls) + changed(s.requirements)} />
            <Stat label={t("tmach.k.docs")} value={changed(s.documents)} />
          </div>
        )}
      </Card>
      <ErrorBox error={q.error} />
      {d && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <Tabs
              value={tab}
              onChange={setTab}
              items={[
                { key: "risks" as const, label: t("tmach.tab.risks") },
                { key: "controls" as const, label: t("tmach.tab.controls") },
                { key: "soa" as const, label: t("tmach.tab.soa") },
                { key: "docs" as const, label: t("tmach.tab.docs") },
              ]}
            />
            <label className="ml-auto flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> {t("tmach.showSame")}
            </label>
          </div>
          {tab === "risks" && (
            <ChangeTable
              rows={d.risks}
              all={all}
              cols={[t("tmach.c.risk"), t("tmach.c.level"), t("tmach.c.residual"), t("tmach.c.status")]}
              cell={(x) => [
                <Link key="n" to="/risks/$riskId" params={{ riskId: x.id }} className="text-brand-700 hover:underline">
                  {x.code ? `${x.code} ` : ""}
                  {x.name}
                </Link>,
                x.level ? `${t(`enum.risk.level.${x.level}` as never)} (${x.score ?? "—"})` : "—",
                x.residualLevel ? `${t(`enum.risk.level.${x.residualLevel}` as never)} (${x.residualScore ?? "—"})` : "—",
                x.status,
              ]}
            />
          )}
          {tab === "controls" && (
            <ChangeTable
              rows={d.controls}
              all={all}
              cols={[t("tmach.c.control"), t("tmach.c.cstatus"), t("tmach.c.effect")]}
              cell={(x) => [
                <Link key="n" to="/controls/$controlId" params={{ controlId: x.id }} className="text-brand-700 hover:underline">
                  {x.code ? `${x.code} ` : ""}
                  {x.name}
                </Link>,
                x.status,
                x.effectiveness,
              ]}
            />
          )}
          {tab === "soa" && <ChangeTable rows={d.requirements} all={all} cols={[t("tmach.c.req"), t("tmach.c.applicable"), t("tmach.c.compliance")]} cell={(x) => [x.ref, x.applicable ? t("tmach.yes") : t("tmach.no"), x.compliance]} />}
          {tab === "docs" && (
            <Card className="overflow-x-auto">
              {d.documents.filter((x) => all || x.kind !== "same").length === 0 ? (
                <EmptyState>{t("tmach.noChanges")}</EmptyState>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-2">{t("tmach.c.doc")}</th>
                      <th className="px-4 py-2">{t("tmach.then")}</th>
                      <th className="px-4 py-2">{t("tmach.now")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {d.documents
                      .filter((x) => all || x.kind !== "same")
                      .map((x) => {
                        const doc = x.now ?? x.then!;
                        return (
                          <tr key={doc.id}>
                            <td className="px-4 py-2">
                              <Badge tone={KIND_TONE[x.kind]}>{t(`tmach.kind.${x.kind}`)}</Badge>{" "}
                              <Link to="/policies/$policyId" params={{ policyId: doc.id }} className="text-brand-700 hover:underline">
                                {doc.code ? `${doc.code} ` : ""}
                                {doc.title}
                              </Link>
                            </td>
                            <td className="px-4 py-2">{x.then ? t("tmach.version", { v: x.then.version, d: x.then.approvedAt?.slice(0, 10) ?? "—" }) : "—"}</td>
                            <td className="px-4 py-2">{x.now ? t("tmach.version", { v: x.now.version, d: x.now.approvedAt?.slice(0, 10) ?? "—" }) : "—"}</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              )}
            </Card>
          )}
          {!d.snapshotDay && tab !== "docs" && <p className="mt-3 text-sm text-slate-500">{t("tmach.docsOnly")}</p>}
        </>
      )}
    </>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-xl font-semibold text-slate-900">{value}</div>
    </div>
  );
}

function ChangeTable<T extends { id: string }>({ rows, all, cols, cell }: { rows: StateChange<T>[]; all: boolean; cols: string[]; cell: (x: T) => ReactNode[] }) {
  const t = useT();
  const list = rows.filter((r) => all || r.kind !== "same");
  return (
    <Card className="overflow-x-auto" data-testid="tm-table">
      {list.length === 0 ? (
        <EmptyState>{t("tmach.noChanges")}</EmptyState>
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2">{t("tmach.c.change")}</th>
              {cols.map((c) => (
                <th key={c} className="px-4 py-2">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.map((r) => {
              const thenCells = r.then ? cell(r.then) : null;
              const nowCells = r.now ? cell(r.now) : null;
              const key = (r.now ?? r.then)!.id;
              return (
                <tr key={key} className="align-top">
                  <td className="px-4 py-2">
                    <Badge tone={KIND_TONE[r.kind]}>{t(`tmach.kind.${r.kind}`)}</Badge>
                  </td>
                  {cols.map((_, i) => {
                    const a = thenCells?.[i];
                    const b = nowCells?.[i];
                    const diff = r.kind === "changed" && i > 0 && JSON.stringify(a) !== JSON.stringify(b);
                    return (
                      <td key={i} className={cn("px-4 py-2", diff && "bg-amber-50")}>
                        {i === 0 ? (b ?? a) : r.kind === "changed" && diff ? (
                          <>
                            <span className="text-slate-500 line-through">{a}</span> → <span className="font-medium">{b}</span>
                          </>
                        ) : (
                          (b ?? a)
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Card>
  );
}
