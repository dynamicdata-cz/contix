import { Button, Card, CardHeader, ErrorBox, Field, Input, Modal, PageHeader, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useCan, useMe } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { cn, fmtDate, fmtDay, formatLocale } from "@/lib/utils";
import { DEADLINE_BASIS_LABELS, FINDING_LABELS, DEADLINE_BASES, type CalendarItemDto, type DeadlineBasis, type UnifiedFindingDto } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CalendarDays, Download, Rss } from "lucide-react";
import { useMemo, useState } from "react";

/* ============================================================
 * Kalendář zákonných lhůt s exportem do kalendáře (.ics) a karta „Tento týden“ na Přehledu (v1.98, ADR-192).
 * ============================================================ */

const BASIS_CLS: Record<DeadlineBasis, string> = {
  zkb: "bg-red-50 text-red-800 ring-red-200",
  measures: "bg-brand-50 text-brand-800 ring-brand-200",
  gdpr: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  aiact: "bg-violet-50 text-violet-800 ring-violet-200",
  cra: "bg-amber-50 text-amber-900 ring-amber-200",
  internal: "bg-slate-50 text-slate-700 ring-slate-200",
};

const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

function BasisTag({ b }: { b: DeadlineBasis }) {
  const t = useT();
  return <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset", BASIS_CLS[b])}>{t.lbl(DEADLINE_BASIS_LABELS[b])}</span>;
}

/** Termín: den stejně jako u ostatních dat (31. 12. 2026), u termínu s časem navíc hodina v místním čase. */
function DueText({ i, compact }: { i: CalendarItemDto; compact?: boolean }) {
  let d = fmtDay(i.due);
  if (i.due.length > 10) {
    const dt = new Date(i.due);
    const day = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    d = `${fmtDay(day)} ${dt.toLocaleTimeString(formatLocale(), { hour: "2-digit", minute: "2-digit" })}`;
  }
  return <span className={cn("whitespace-nowrap tabular-nums", compact ? "w-32 shrink-0 pt-px text-xs" : "text-sm", i.urgency === "overdue" ? "font-semibold text-red-700" : i.urgency === "today" ? "font-semibold text-amber-700" : "text-slate-600")}>{d}</span>;
}

export function CalendarPage() {
  const t = useT();
  const [months, setMonths] = useState(12);
  const [legal, setLegal] = useState(true);
  const [basis, setBasis] = useState<DeadlineBasis | "">("");
  const [feeds, setFeeds] = useState(false);
  const from = today();
  const to = plusDays(from, Math.round(months * 30.5));
  const q = useQuery({ queryKey: ["calendar", from, to, legal], queryFn: () => api.calendar.list({ from, to, legal: legal ? "1" : "0" }) });
  const items = (q.data?.items ?? []).filter((i) => !basis || i.basis === basis);
  const overdue = items.filter((i) => i.urgency === "overdue");
  const groups = useMemo(() => {
    const m = new Map<string, CalendarItemDto[]>();
    for (const i of items) if (i.urgency !== "overdue") (m.get(i.due.slice(0, 7)) ?? m.set(i.due.slice(0, 7), []).get(i.due.slice(0, 7))!).push(i);
    return [...m.entries()];
  }, [items]);
  const monthName = (ym: string) => new Date(`${ym}-01T12:00:00Z`).toLocaleDateString(t.locale, { month: "long", year: "numeric" });

  return (
    <>
      <PageHeader
        title={t("cal.title")}
        subtitle={t("cal.sub")}
        actions={
          <>
          <Button variant="secondary" onClick={() => setFeeds(true)} data-testid="cal-feed-open">
            <Rss size={16} /> {t("cal.feed.open")}
          </Button>
          <a href={api.calendar.icsUrl({ from, to, legal: legal ? "1" : "0" })} className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50" data-testid="cal-ics">
            <Download size={16} /> {t("cal.ics")}
          </a>
          </>
        }
      />
      <ErrorBox error={q.error} />
      {feeds && <FeedsModal onClose={() => setFeeds(false)} />}
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
        <label className="inline-flex items-center gap-2">
          <input type="checkbox" checked={legal} onChange={(e) => setLegal(e.target.checked)} data-testid="cal-legal" /> {t("cal.onlyLegal")}
        </label>
        <select className="rounded-md border border-slate-300 bg-white px-2 py-1.5" value={basis} onChange={(e) => setBasis(e.target.value as DeadlineBasis | "")} aria-label={t("cal.basis")}>
          <option value="">{t("cal.allBases")}</option>
          {DEADLINE_BASES.filter((b) => !legal || b !== "internal").map((b) => (
            <option key={b} value={b}>
              {t.lbl(DEADLINE_BASIS_LABELS[b])}
            </option>
          ))}
        </select>
        <select className="rounded-md border border-slate-300 bg-white px-2 py-1.5" value={months} onChange={(e) => setMonths(Number(e.target.value))} aria-label={t("cal.period")}>
          {[3, 6, 12, 24].map((m) => (
            <option key={m} value={m}>
              {t("cal.months", { n: m })}
            </option>
          ))}
        </select>
        <span className="text-xs text-slate-500">{t("cal.icsHint")}</span>
      </div>

      {q.data && !items.length && (
        <Card className="p-6 text-sm text-slate-600" data-testid="cal-empty">
          {t("cal.empty")}
        </Card>
      )}
      {overdue.length > 0 && (
        <Card className="mb-6 overflow-hidden border-red-200" data-testid="cal-overdue">
          <CardHeader title={t("cal.overdue", { n: overdue.length })} />
          <ItemList items={overdue} />
        </Card>
      )}
      <div className="space-y-6">
        {groups.map(([ym, list]) => (
          <Card key={ym} className="overflow-hidden" data-testid="cal-month">
            <CardHeader title={monthName(ym)} subtitle={t("cal.count", { n: list.length })} />
            <ItemList items={list} />
          </Card>
        ))}
      </div>
    </>
  );
}

function ItemList({ items, compact }: { items: CalendarItemDto[]; compact?: boolean }) {
  const t = useT();
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((i) => (
        <li key={i.key} className={cn("flex gap-x-3 gap-y-1", compact ? "items-start px-4 py-2 text-sm" : "flex-wrap items-center px-5 py-3")} data-testid="cal-item">
          <DueText i={i} compact={compact} />
          <Link
            to={i.link}
            title={compact ? i.title : undefined}
            className={cn("min-w-0 flex-1 text-slate-900 [overflow-wrap:anywhere] hover:text-brand-700 hover:underline", compact ? "line-clamp-2" : "font-medium")}
          >
            {i.title}
          </Link>
          {!compact && <BasisTag b={i.basis} />}
          {!compact && (i.detail || i.ownerName) && <p className="w-full text-xs text-slate-500">{[i.detail, i.ownerName && t("cal.owner", { name: i.ownerName })].filter(Boolean).join(" · ")}</p>}
        </li>
      ))}
    </ul>
  );
}

/* ---------- Přehled: „Co mám udělat tento týden“ ---------- */

export function WeekCard({ className }: { className?: string }) {
  const t = useT();
  const can = useCan();
  const from = today();
  const to = plusDays(from, 7);
  const cal = useQuery({ queryKey: ["calendar", "week", from], queryFn: () => api.calendar.list({ from, to, legal: "1" }), staleTime: 5 * 60_000 });
  const setup = useQuery({ queryKey: ["setup"], queryFn: api.setup.get, enabled: can("admin:settings"), staleTime: 5 * 60_000 });
  const crit = useQuery({ queryKey: ["findings", "week", "critical"], queryFn: () => api.findings.list({ severity: "critical", limit: 50 }), staleTime: 5 * 60_000 });
  const high = useQuery({ queryKey: ["findings", "week", "high"], queryFn: () => api.findings.list({ severity: "high", limit: 50 }), staleTime: 5 * 60_000 });

  const steps = (setup.data?.steps ?? []).filter((s) => !s.optional && (s.status === "todo" || s.status === "partial"));
  const deadlines = cal.data?.items ?? [];
  // kritické nálezy vždy, vysoké jen po termínu nebo s termínem do týdne
  const findings: UnifiedFindingDto[] = [...(crit.data?.items ?? []), ...(high.data?.items ?? []).filter((f) => f.dueDate && f.dueDate <= to)].sort((a, b) => b.priority - a.priority);
  if (!cal.data && !crit.data && !setup.data) return null;
  const total = steps.length + deadlines.length + findings.length;

  return (
    <Card className={cn("overflow-hidden", className)} data-testid="week-card">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-3">
        <CalendarDays size={18} className="text-brand-600" />
        <h2 className="text-base font-semibold text-slate-900">{t("week.title")}</h2>
        <span className="text-sm text-slate-500">{total ? t("week.sub", { n: total }) : t("week.none")}</span>
        <Link to="/calendar" className="ml-auto text-sm text-brand-600 hover:underline">
          {t("week.toCalendar")}
        </Link>
      </div>
      {total > 0 && (
        <div className="grid divide-y divide-slate-100 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          <WeekCol title={t("week.deadlines")} n={deadlines.length} empty={t("week.noDeadlines")} testid="week-deadlines">
            <ItemList items={deadlines.slice(0, 5)} compact />
          </WeekCol>
          <WeekCol title={t("week.findings")} n={findings.length} empty={t("week.noFindings")} testid="week-findings" more={findings.length > 5 ? { to: "/findings", label: t("dash.more", { n: findings.length - 5 }) } : undefined}>
            <ul className="divide-y divide-slate-100">
              {findings.slice(0, 5).map((f) => (
                <li key={f.key} className="flex items-center gap-2 px-4 py-2 text-sm">
                  <span className={cn("rounded px-1.5 text-[11px] font-semibold uppercase", f.severity === "critical" ? "bg-red-600 text-white" : "bg-orange-100 text-orange-800")}>{t.lbl(FINDING_LABELS.severity[f.severity])}</span>
                  <Link to={f.link} className="min-w-0 flex-1 truncate text-slate-900 hover:text-brand-700 hover:underline" title={f.title}>
                    {f.title}
                  </Link>
                  {f.dueDate && <span className={cn("whitespace-nowrap text-xs tabular-nums", f.dueDate < from ? "font-semibold text-red-700" : "text-slate-500")}>{fmtDay(f.dueDate)}</span>}
                </li>
              ))}
            </ul>
          </WeekCol>
          {can("admin:settings") ? (
            <WeekCol title={t("week.setup")} n={steps.length} empty={t("week.noSetup")} testid="week-setup">
              <ul className="divide-y divide-slate-100">
                {steps.slice(0, 5).map((s) => (
                  <li key={s.key} className="px-4 py-2 text-sm">
                    <Link to={s.link} className="text-slate-900 hover:text-brand-700 hover:underline">
                      {s.title}
                    </Link>
                    {s.detail[0] && <p className="truncate text-xs text-slate-500">{s.detail[0]}</p>}
                  </li>
                ))}
              </ul>
            </WeekCol>
          ) : (
            <div />
          )}
        </div>
      )}
    </Card>
  );
}

function WeekCol({ title, n, empty, children, testid, more }: { title: string; n: number; empty: string; children: React.ReactNode; testid: string; more?: { to: string; label: string } }) {
  return (
    <div data-testid={testid}>
      <h3 className="flex items-center gap-2 px-4 pt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {title} {n > 0 && <span className="rounded-full bg-slate-100 px-1.5 text-slate-700">{n}</span>}
      </h3>
      {n ? children : <p className="px-4 py-3 text-sm text-slate-500">{empty}</p>}
      {more && (
        <Link to={more.to} className="block px-4 pb-3 text-xs text-brand-700 hover:underline">
          {more.label}
        </Link>
      )}
    </div>
  );
}



/* ---------- odběr kalendáře adresou (v1.101) ---------- */

function FeedsModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const me = useMe();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["calendar", "feeds"], queryFn: api.calendar.feeds });
  const [name, setName] = useState(t("cal.icsName"));
  const [companyId, setCompanyId] = useState("");
  const [legal, setLegal] = useState(true);
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const create = useMutation({
    mutationFn: () => api.calendar.createFeed({ name, companyId: companyId || null, legalOnly: legal }),
    onSuccess: (r) => (setUrl(r.url), setCopied(false), qc.invalidateQueries({ queryKey: ["calendar", "feeds"] })),
  });
  const revoke = useMutation({ mutationFn: (id: string) => api.calendar.revokeFeed(id), onSuccess: () => qc.invalidateQueries({ queryKey: ["calendar", "feeds"] }) });
  const companies = me.companies ?? [];
  return (
    <Modal open wide title={t("cal.feed.title")} onClose={onClose}>
      <p className="mb-4 text-sm text-slate-600">{t("cal.feed.hint")}</p>
      {url ? (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3" data-testid="cal-feed-url">
          <p className="mb-2 text-sm font-medium text-emerald-900">{t("cal.feed.created")}</p>
          <code className="block break-all rounded bg-white px-2 py-1.5 text-xs text-slate-800">{url}</code>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="secondary" className="text-xs" onClick={() => void navigator.clipboard?.writeText(url).then(() => setCopied(true))}>
              {copied ? t("cal.feed.copied") : t("cal.feed.copy")}
            </Button>
            <a href={url.replace(/^https?:/, "webcal:")} className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50">
              {t("cal.feed.webcal")}
            </a>
          </div>
        </div>
      ) : (
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <Field label={t("cal.feed.name")}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          {companies.length > 1 && (
            <Field label={t("cal.feed.company")}>
              <Select value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                <option value="">{t("cal.feed.allCompanies")}</option>
                {companies.map((co) => (
                  <option key={co.id} value={co.id}>
                    {co.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={legal} onChange={(e) => setLegal(e.target.checked)} /> {t("cal.feed.legal")}
          </label>
          <div className="sm:col-span-2">
            <Button onClick={() => create.mutate()} disabled={create.isPending || !name.trim()} data-testid="cal-feed-create">
              {t("cal.feed.create")}
            </Button>
          </div>
        </div>
      )}
      <ErrorBox error={list.error ?? create.error ?? revoke.error} />
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{t("cal.feed.list")}</h3>
      {list.data && !list.data.length && <p className="text-sm text-slate-500">{t("cal.feed.none")}</p>}
      <ul className="divide-y divide-slate-100">
        {(list.data ?? []).map((f) => (
          <li key={f.id} className="flex flex-wrap items-center gap-2 py-2 text-sm" data-testid="cal-feed-item">
            <div className="min-w-0 flex-1">
              <div className="font-medium text-slate-900">{f.name}</div>
              <div className="text-xs text-slate-500">
                {[f.companyName ?? t("cal.feed.allCompanies"), f.legalOnly ? t("cal.feed.legal") : null, f.lastUsedAt ? t("cal.feed.used", { date: fmtDate(f.lastUsedAt) }) : t("cal.feed.unused")]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
            <Button variant="secondary" className="px-2 py-1 text-xs" onClick={() => window.confirm(t("cal.feed.revokeConfirm", { name: f.name })) && revoke.mutate(f.id)} disabled={revoke.isPending}>
              {t("cal.feed.revoke")}
            </Button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
