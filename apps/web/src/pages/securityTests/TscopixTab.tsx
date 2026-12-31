import { Badge, Button, Card, CardHeader, Checkbox, EmptyState, ErrorBox, Field, Input, Modal, Select, Textarea } from "@/components/ui";
import { askConfirm } from "@/components/ui/overlay";
import { api } from "@/lib/api";
import { useCan, useMe } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { fmtDate } from "@/lib/utils";
import { TSCOPIX_DEFAULT_CATALOG, TSCOPIX_TOOL_IDS, TSCOPIX_TOOLS, type SecTestRunDto, type SondaSigningKeyDto, type TscopixPreflightDto, type TscopixConnectionDto, type TscopixTool, type TscopixVektorDefDto } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Check, Copy, KeyRound, Pencil, Play, Plus, RefreshCw, ShieldAlert, Square, Trash2, X } from "lucide-react";
import { useState } from "react";
import { useUrlParam } from "@/lib/urlState";

/* ============================================================
 * TscopiX (v1.153, ADR-243): připojení (servisní token pro evidenci, adresa a token control API),
 * spuštění vektoru v rozsahu testů (engagement), stav a zrušení běhu, přijaté dávky evidence.
 * Nálezy z TscopiX jsou mezi ostatními nálezy (záložka Nálezy, detail aktiva, zranitelnosti).
 * v1.156 (ADR-246): připojení bez adresy control API = pull – sonda si úlohy vyzvedává sama (heartbeat, fronta,
 * stav, schválení invazivního kroku, zrušení); stav sondy a schvalování kroků jsou tady.
 * v1.157 (ADR-247): katalog vektorů společnosti (definice kroků, nástroje, parametry, invazivnost) – sonda si ho
 * stahuje; u připojení výběr vektorů, které smí spouštět.
 * v1.159 (ADR-248): v režimu push posílá TscopiX stav běhu webhookem; krok čekající na schválení se schvaluje i tady.
 * ============================================================ */

const RUN_TONE = { queued: "slate", running: "blue", done: "green", failed: "red", cancelled: "slate" } as const;

export function TscopixTab({ runs }: { runs: SecTestRunDto[] }) {
  const t = useT();
  const can = useCan();
  const qc = useQueryClient();
  const conns = useQuery({ queryKey: ["sectests", "tscopix", "connections"], queryFn: api.secTests.tscopix.connections });
  const subs = useQuery({ queryKey: ["sectests", "tscopix", "submissions"], queryFn: api.secTests.tscopix.submissions });
  const [edit, setEdit] = useState<TscopixConnectionDto | "new" | null>(null);
  const [token, setToken] = useState<string | null>(null);
  // „Otestovat“ z povrchu útoku (v1.241): jen předvyplní cíl, běh vždy potvrdí člověk
  const [runTarget, setRunTarget] = useUrlParam("runTarget", "");
  const [start, setStart] = useState(() => !!runTarget);
  const rotate = useMutation({ mutationFn: api.secTests.tscopix.rotate, onSuccess: (r) => setToken(r.token) });
  const remove = useMutation({ mutationFn: api.secTests.tscopix.remove, onSuccess: () => qc.invalidateQueries({ queryKey: ["sectests"] }) });
  const refresh = useMutation({ mutationFn: api.secTests.tscopix.refresh, onSuccess: () => qc.invalidateQueries({ queryKey: ["sectests"] }) });
  const cancel = useMutation({ mutationFn: api.secTests.tscopix.cancel, onSuccess: () => qc.invalidateQueries({ queryKey: ["sectests"] }) });
  const decide = useMutation({ mutationFn: (v: { id: string; stepId: string; approve: boolean }) => api.secTests.tscopix.decide(v.id, v.stepId, { approve: v.approve }), onSuccess: () => qc.invalidateQueries({ queryKey: ["sectests"] }) });
  const list = conns.data ?? [];
  const startable = list.filter((c) => c.enabled && (c.mode === "pull" || (c.hasControlToken && c.url)));
  const tRuns = runs.filter((r) => r.source === "tscopix").slice(0, 30);
  const evidenceUrl = `${window.location.origin}/api/v1/evidence:submit`;
  return (
    <div className="space-y-4" data-testid="tscopix">
      <Card className="p-5 text-sm text-slate-600">
        <p>{t("tsx.intro")}</p>
        <p className="mt-2">
          {t("tsx.evidenceUrl")} <code className="break-all rounded bg-slate-100 px-1.5 py-0.5 text-xs">{evidenceUrl}</code>
        </p>
      </Card>

      <Card>
        <CardHeader
          title={t("tsx.connections")}
          subtitle={t("tsx.connectionsSub")}
          action={
            can("admin:settings") && (
              <Button variant="secondary" onClick={() => setEdit("new")}>
                <Plus size={15} /> {t("tsx.newConnection")}
              </Button>
            )
          }
        />
        <ErrorBox error={conns.error ?? rotate.error ?? remove.error} />
        {!list.length ? (
          <EmptyState>{t("tsx.noConnections")}</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100" data-testid="tsx-connections">
            {list.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                    {c.name} {c.enabled ? <Badge tone="green">{t("tsx.enabled")}</Badge> : <Badge>{t("tsx.disabled")}</Badge>}
                    {c.insecure && <Badge tone="amber">{t("tsx.insecure")}</Badge>}
                    <Badge tone="slate">{c.mode === "pull" ? t("tsx.mode.pull") : t("tsx.mode.push")}</Badge>
                    {c.mode === "pull" &&
                      (c.sonda ? (
                        <span data-testid="tsx-sonda-state">
                          <Badge tone={c.sonda.online ? "green" : "red"}>{c.sonda.online ? t("tsx.sonda.online") : t("tsx.sonda.offline")}</Badge>
                        </span>
                      ) : (
                        <Badge tone="amber">{t("tsx.sonda.never")}</Badge>
                      ))}
                  </div>
                  {c.mode === "push" && (
                    <div className="text-xs text-slate-500" data-testid="tsx-webhook">
                      {t("tsx.webhook.info", { url: `${typeof window !== "undefined" ? window.location.origin : ""}/api/v1/tscopix/runs/webhook` })}{" "}
                      {c.lastWebhookAt ? t("tsx.webhook.last", { at: fmtDate(c.lastWebhookAt) }) : t("tsx.webhook.never")}
                    </div>
                  )}
                  {c.mode === "pull" && c.sonda && (
                    <div className="text-xs text-slate-500" data-testid="tsx-sonda">
                      {t("tsx.sonda.info", { id: c.sonda.id, version: c.sonda.version ?? "—", status: c.sonda.status, at: fmtDate(c.sonda.lastSeenAt) })}
                    </div>
                  )}
                  <div className="text-xs text-slate-500">
                    {c.mode === "push" && `${c.url} · `}
                    {t("tsx.token")} <code>{c.tokenPrefix}…</code>
                    {c.mode === "push" && ` · ${c.hasControlToken ? t("tsx.controlTokenSet") : t("tsx.controlTokenMissing")}`} · {t("tsx.submissions", { n: c.submissions })}
                    {c.lastSubmissionAt ? ` · ${t("tsx.last")} ${fmtDate(c.lastSubmissionAt)}` : ""}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {t("tsx.vektors")} {c.vektors.map((v) => v.id).join(", ") || "—"}
                    {c.vektorIds && ` · ${t("tsx.cat.selected")}`}
                    {c.mode === "pull" && c.sonda?.catalogVersion && (
                      <span data-testid="tsx-cat-sync" className={c.sonda.catalogVersion === c.catalogVersion ? "text-green-700" : "text-amber-700"}>
                        {" · "}
                        {c.sonda.catalogVersion === c.catalogVersion ? t("tsx.cat.synced") : t("tsx.cat.stale")}
                      </span>
                    )}
                    {c.mode === "pull" && c.sonda?.tools && ` · ${t("tsx.cat.tools", { tools: c.sonda.tools.join(", ") })}`}
                  </div>
                </div>
                {can("admin:settings") && (
                  <div className="flex gap-1">
                    <Button variant="ghost" className="px-2 text-xs" onClick={() => setEdit(c)} aria-label={`${t("tsx.edit")} ${c.name}`}>
                      <Pencil size={14} />
                    </Button>
                    <Button variant="ghost" className="px-2 text-xs" onClick={async () => (await askConfirm(t("tsx.rotateConfirm"))) && rotate.mutate(c.id)} aria-label={`${t("tsx.rotate")} ${c.name}`} title={t("tsx.rotate")}>
                      <KeyRound size={14} />
                    </Button>
                    <Button variant="ghost" className="px-2 text-xs text-red-700" onClick={async () => (await askConfirm(t("tsx.deleteConfirm", { name: c.name }))) && remove.mutate(c.id)} aria-label={`${t("tsx.delete")} ${c.name}`}>
                      <Trash2 size={14} />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader
          title={t("tsx.runs")}
          subtitle={t("tsx.runsSub")}
          action={
            can("sectests:run") &&
            startable.length > 0 && (
              <Button onClick={() => setStart(true)}>
                <Play size={15} /> {t("tsx.startRun")}
              </Button>
            )
          }
        />
        <ErrorBox error={refresh.error ?? cancel.error ?? decide.error} />
        {!tRuns.length ? (
          <EmptyState>{t("tsx.noRuns")}</EmptyState>
        ) : (
          <table className="w-full text-sm" data-testid="tsx-runs">
            <tbody className="divide-y divide-slate-100">
              {tRuns.map((r) => (
                <tr key={r.id}>
                  <td className="px-5 py-2">
                    <Link to="/security-tests/runs/$runId" params={{ runId: r.id }} className="font-medium text-brand-700 hover:underline">
                      {r.testId.startsWith("tscopix:") ? r.testId.slice(8) : t("tsx.evidenceRun")}
                    </Link>
                    <div className="truncate text-xs text-slate-500">
                      {r.externalId} · {r.scopeName} · {r.targets.join(", ") || "—"}
                    </div>
                    {r.tscopix && (r.tscopix.mode === "pull" || r.tscopix.state === "awaiting-approval") && <PullState r={r} canApprove={can("sectests:approve")} busy={decide.isPending} onDecide={(approve) => r.tscopix?.pendingStep && decide.mutate({ id: r.id, stepId: r.tscopix.pendingStep.id, approve })} />}
                  </td>
                  <td className="px-3 py-2 text-xs text-slate-500">{fmtDate(r.createdAt)}</td>
                  <td className="px-3 py-2">
                    <Badge tone={RUN_TONE[r.status]}>{t(`st.rstatus.${r.status}`)}</Badge>
                  </td>
                  <td className="px-3 py-2 text-right text-xs text-slate-600">
                    {r.stats.findings ? t("tsx.findingsN", { n: r.stats.findings }) : ""}
                    {!!r.stats.incomplete && (
                      <span className="ml-1" data-testid="tsx-incomplete" title={t("tsx.incompleteHint")}>
                        <Badge tone="amber">{t("tsx.incomplete", { n: r.stats.incomplete })}</Badge>
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {can("sectests:run") && r.probeId && (r.status === "queued" || r.status === "running") && (
                      <div className="flex justify-end gap-1">
                        {r.tscopix?.mode !== "pull" && (
                          <Button variant="ghost" className="px-2 text-xs" disabled={refresh.isPending} onClick={() => refresh.mutate(r.id)} aria-label={t("tsx.refresh")} title={t("tsx.refresh")}>
                            <RefreshCw size={14} />
                          </Button>
                        )}
                        <Button variant="ghost" className="px-2 text-xs text-red-700" disabled={cancel.isPending} onClick={async () => (await askConfirm(t("tsx.cancelConfirm"))) && cancel.mutate(r.id)} aria-label={t("tsx.cancel")} title={t("tsx.cancel")}>
                          <Square size={14} />
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <SigningCard />
      <CatalogCard />

      <Card>
        <CardHeader title={t("tsx.received")} subtitle={t("tsx.receivedSub")} />
        <ErrorBox error={subs.error} />
        {!(subs.data ?? []).length ? (
          <EmptyState>{t("tsx.noReceived")}</EmptyState>
        ) : (
          <table className="w-full text-sm" data-testid="tsx-submissions">
            <tbody className="divide-y divide-slate-100">
              {(subs.data ?? []).slice(0, 30).map((s) => (
                <tr key={s.id}>
                  <td className="px-5 py-2 text-xs text-slate-500">{fmtDate(s.createdAt)}</td>
                  <td className="px-3 py-2 font-mono text-xs">{s.idempotencyKey}</td>
                  <td className="px-3 py-2 text-xs">{t("tsx.receivedCounts", { accepted: Number(s.response.accepted ?? 0), mapped: Number(s.response.mapped ?? 0), unmapped: Number(s.response.unmapped ?? 0) })}</td>
                  <td className="px-3 py-2 text-right">
                    {s.runId && (
                      <Link to="/security-tests/runs/$runId" params={{ runId: s.runId }} className="text-xs text-brand-700 hover:underline">
                        {t("tsx.openRun")}
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {edit && <ConnectionForm c={edit === "new" ? null : edit} onClose={() => setEdit(null)} onToken={setToken} />}
      {start && startable.length > 0 && (
        <StartRun
          conns={startable}
          initialTargets={runTarget}
          onClose={() => {
            setStart(false);
            setRunTarget("");
          }}
        />
      )}
      {token && <TokenModal token={token} onClose={() => setToken(null)} />}
    </div>
  );
}

/** Stav běhu v režimu pull: čeká na sondu, krok ke schválení (Schválit / Zamítnout), rozhodnutí, žádost o zrušení. */
function PullState({ r, canApprove, busy, onDecide }: { r: SecTestRunDto; canApprove: boolean; busy: boolean; onDecide: (approve: boolean) => void }) {
  const t = useT();
  const x = r.tscopix!;
  const step = x.pendingStep;
  const decided = step ? x.approvals[step.id] : undefined;
  return (
    <div className="mt-1 space-y-1 text-xs" data-testid="tsx-pull-state">
      {r.status === "queued" && x.mode === "pull" && <p className="text-slate-500">{t("tsx.pull.waiting")}</p>}
      {r.status === "running" && x.state === "awaiting-approval" && step && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5 text-amber-900" data-testid="tsx-approval">
          <p>
            <b>{t("tsx.pull.awaiting")}</b> {step.description || step.id}
          </p>
          {decided ? (
            <p className="mt-0.5">{t(decided.approve ? "tsx.pull.approvedBy" : "tsx.pull.rejectedBy", { name: decided.by })}</p>
          ) : canApprove ? (
            <div className="mt-1 flex gap-1">
              <Button className="px-2 py-1 text-xs" disabled={busy} onClick={async () => (await askConfirm(t("tsx.pull.approveConfirm", { step: step.description || step.id }))) && onDecide(true)}>
                <Check size={13} /> {t("tsx.pull.approve")}
              </Button>
              <Button variant="secondary" className="px-2 py-1 text-xs" disabled={busy} onClick={() => onDecide(false)}>
                <X size={13} /> {t("tsx.pull.reject")}
              </Button>
            </div>
          ) : (
            <p className="mt-0.5">{t("tsx.pull.needApprover")}</p>
          )}
        </div>
      )}
      {x.cancelRequested && r.status === "running" && <p className="text-red-700">{t("tsx.pull.cancelRequested")}</p>}
    </div>
  );
}

function TokenModal({ token, onClose }: { token: string; onClose: () => void }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <Modal open onClose={onClose} title={t("tsx.tokenTitle")} footer={<Button onClick={onClose}>{t("tsx.done")}</Button>}>
      <div className="space-y-3 text-sm" data-testid="tsx-token">
        <p>{t("tsx.tokenOnce")}</p>
        <code className="block break-all rounded bg-slate-100 p-3 text-xs">{token}</code>
        <Button
          variant="secondary"
          onClick={() => {
            void navigator.clipboard?.writeText(token);
            setCopied(true);
          }}
        >
          <Copy size={14} /> {copied ? t("tsx.copied") : t("tsx.copy")}
        </Button>
        <p className="text-xs text-slate-500">{t("tsx.tokenEnv")}</p>
      </div>
    </Modal>
  );
}

function ConnectionForm({ c, onClose, onToken }: { c: TscopixConnectionDto | null; onClose: () => void; onToken: (t: string) => void }) {
  const t = useT();
  const me = useMe();
  const qc = useQueryClient();
  const [name, setName] = useState(c?.name ?? "TscopiX");
  const [companyId, setCompany] = useState(c?.companyId ?? me.activeCompanyId ?? me.companies[0]?.id ?? "");
  const [url, setUrl] = useState(c?.url ?? "");
  const [controlToken, setControlToken] = useState("");
  const [insecure, setInsecure] = useState(c?.insecure ?? false);
  const [enabled, setEnabled] = useState(c?.enabled ?? true);
  const [vektorIds, setVektorIds] = useState<string[] | null>(c?.vektorIds ?? null);
  const catalog = useQuery({ queryKey: ["sectests", "tscopix-vektors", companyId], queryFn: () => api.secTests.tscopix.vektors(companyId), enabled: !!companyId });
  const save = useMutation({
    mutationFn: async () => {
      const body = {
        name,
        companyId,
        url: url.trim(),
        insecure,
        enabled,
        ...(controlToken.trim() ? { controlToken: controlToken.trim() } : {}),
        vektorIds,
      };
      if (c) return { token: null, conn: await api.secTests.tscopix.update(c.id, body) };
      const r = await api.secTests.tscopix.create(body);
      return { token: r.token, conn: r.connection };
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["sectests"] });
      onClose();
      if (r.token) onToken(r.token);
    },
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={c ? t("tsx.editConnection") : t("tsx.newConnection")}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("st.cancel")}
          </Button>
          <Button disabled={save.isPending || !name.trim() || !companyId} onClick={() => save.mutate()}>
            {t("st.save")}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("tsx.name")}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={t("tsx.company")} hint={t("tsx.companyHint")}>
            <Select value={companyId} disabled={!!c} onChange={(e) => setCompany(e.target.value)}>
              {me.companies.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={t("tsx.url")} hint={t("tsx.urlHint")}>
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://tscopix.firma.local:8443" />
        </Field>
        <Field label={t("tsx.controlToken")} hint={c?.hasControlToken ? t("tsx.controlTokenKeep") : t("tsx.controlTokenHint")}>
          <Input type="password" autoComplete="off" value={controlToken} onChange={(e) => setControlToken(e.target.value)} />
        </Field>
        <Field label={t("tsx.cat.forConn")} hint={t("tsx.cat.forConnHint")}>
          <div className="space-y-1.5" data-testid="tsx-conn-vektors">
            <Checkbox checked={vektorIds === null} onChange={(v) => setVektorIds(v ? null : (catalog.data ?? []).filter((x) => x.enabled).map((x) => x.vektorId))} label={t("tsx.cat.all")} />
            {vektorIds !== null && (
              <div className="grid gap-1 pl-6 sm:grid-cols-2">
                {(catalog.data ?? []).map((v) => (
                  <Checkbox
                    key={v.id}
                    checked={vektorIds.includes(v.vektorId)}
                    onChange={(on) => setVektorIds(on ? [...vektorIds, v.vektorId] : vektorIds.filter((x) => x !== v.vektorId))}
                    label={`${v.vektorId} – ${v.name}${v.enabled ? "" : ` (${t("tsx.cat.off")})`}`}
                  />
                ))}
              </div>
            )}
          </div>
        </Field>
        <div className="flex flex-wrap gap-4">
          <Checkbox checked={enabled} onChange={setEnabled} label={t("tsx.enabledLabel")} />
          <Checkbox checked={insecure} onChange={setInsecure} label={t("tsx.insecureLabel")} />
        </div>
        {!c && <p className="text-xs text-slate-500">{t("tsx.tokenWillShow")}</p>}
        <ErrorBox error={save.error} />
      </div>
    </Modal>
  );
}

/** Katalog vektorů společnosti (v1.157, ADR-247): co sondy smí spouštět a jak; `invasive` je autoritativní. */
function CatalogCard() {
  const t = useT();
  const me = useMe();
  const can = useCan();
  const qc = useQueryClient();
  const [companyId, setCompany] = useState(me.activeCompanyId ?? me.companies[0]?.id ?? "");
  const q = useQuery({ queryKey: ["sectests", "tscopix-vektors", companyId], queryFn: () => api.secTests.tscopix.vektors(companyId), enabled: !!companyId });
  const [edit, setEdit] = useState<TscopixVektorDefDto | "new" | null>(null);
  const del = useMutation({
    mutationFn: async (v: TscopixVektorDefDto) => (await askConfirm(t("tsx.cat.deleteConfirm", { id: v.vektorId }), { danger: true })) && api.secTests.tscopix.deleteVektor(v.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sectests"] }),
  });
  const editable = can("admin:settings");
  const defaults = useMutation({ mutationFn: () => api.secTests.tscopix.addDefaultVektors(companyId), onSuccess: () => qc.invalidateQueries({ queryKey: ["sectests"] }) });
  const missing = TSCOPIX_DEFAULT_CATALOG.filter((d) => q.data && !q.data.some((v) => v.vektorId === d.id));
  return (
    <Card data-testid="tsx-catalog">
      <CardHeader
        title={t("tsx.cat.title")}
        subtitle={t("tsx.cat.sub")}
        action={
          <div className="flex gap-2">
            {me.companies.length > 1 && (
              <Select value={companyId} onChange={(e) => setCompany(e.target.value)} aria-label={t("tsx.company")}>
                {me.companies.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </Select>
            )}
            {editable && (
              <Button variant="secondary" className="shrink-0 whitespace-nowrap" onClick={() => setEdit("new")}>
                <Plus size={15} /> {t("tsx.cat.add")}
              </Button>
            )}
          </div>
        }
      />
      <ErrorBox error={q.error ?? del.error ?? defaults.error} />
      {editable && missing.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 bg-slate-50 px-5 py-2.5 text-xs text-slate-600" data-testid="tsx-cat-defaults">
          <span className="flex-1">{t("tsx.cat.missingDefaults", { list: missing.map((d) => d.id).join(", ") })}</span>
          <Button variant="secondary" className="shrink-0 px-2 py-1 text-xs" disabled={defaults.isPending} onClick={() => defaults.mutate()}>
            <Plus size={13} /> {t("tsx.cat.addDefaults")}
          </Button>
        </div>
      )}
      <ul className="divide-y divide-slate-100">
        {(q.data ?? []).map((v) => (
          <li key={v.id} className="flex flex-wrap items-start gap-3 px-5 py-3 text-sm" data-testid={`tsx-vektor-${v.vektorId}`}>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <code className="text-xs">{v.vektorId}</code>
                <span className="font-medium">{v.name}</span>
                <Badge tone="slate">v{v.version}</Badge>
                {!v.enabled && <Badge tone="slate">{t("tsx.cat.off")}</Badge>}
                {v.invasive && (
                  <Badge tone="red">
                    <ShieldAlert size={11} className="mr-1 inline" />
                    {t("tsx.cat.invasive")}
                  </Badge>
                )}
              </div>
              {v.description && <p className="mt-0.5 text-xs text-slate-500">{v.description}</p>}
              <ol className="mt-1 list-decimal pl-5 text-xs text-slate-600">
                {v.steps.map((st, i) => (
                  <li key={i}>
                    <code>{st.tool}</code>
                    {Object.entries(st.params).map(([k, val]) => ` ${k}=${val}`)}
                    {st.invasive && <span className="text-red-700"> · {t("tsx.cat.invasiveStep")}</span>}
                  </li>
                ))}
              </ol>
              <p className="mt-0.5 text-xs text-slate-400">{t("tsx.cat.updated", { date: fmtDate(v.updatedAt), by: v.updatedBy ?? "CONTIX" })}</p>
            </div>
            {editable && (
              <div className="flex gap-1">
                <Button variant="ghost" className="px-2" onClick={() => setEdit(v)} aria-label={t("tsx.cat.edit")} title={t("tsx.cat.edit")}>
                  <Pencil size={14} />
                </Button>
                <Button variant="ghost" className="px-2 text-red-700" onClick={() => del.mutate(v)} aria-label={t("tsx.cat.delete")} title={t("tsx.cat.delete")}>
                  <Trash2 size={14} />
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {edit && <VektorForm v={edit === "new" ? null : edit} companyId={companyId} onClose={() => setEdit(null)} />}
    </Card>
  );
}

type StepDraft = { tool: TscopixTool; params: Record<string, string>; invasive: boolean };

function VektorForm({ v, companyId, onClose }: { v: TscopixVektorDefDto | null; companyId: string; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [id, setId] = useState(v?.vektorId ?? "VEC-");
  const [name, setName] = useState(v?.name ?? "");
  const [version, setVersion] = useState(v?.version ?? "1.0");
  const [description, setDescription] = useState(v?.description ?? "");
  const [enabled, setEnabled] = useState(v?.enabled ?? true);
  const [steps, setSteps] = useState<StepDraft[]>(v?.steps.map((s) => ({ tool: s.tool as TscopixTool, params: { ...s.params }, invasive: s.invasive })) ?? [{ tool: "nmap", params: {}, invasive: false }]);
  const set = (i: number, p: Partial<StepDraft>) => setSteps(steps.map((s, j) => (j === i ? { ...s, ...p } : s)));
  const move = (i: number, d: -1 | 1) => {
    const n = [...steps];
    [n[i], n[i + d]] = [n[i + d]!, n[i]!];
    setSteps(n);
  };
  const save = useMutation({
    mutationFn: () => {
      const body = { id: id.trim(), name, version: version.trim(), description, enabled, steps };
      return v ? api.secTests.tscopix.updateVektor(v.id, body) : api.secTests.tscopix.createVektor(companyId, body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sectests"] });
      onClose();
    },
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={v ? t("tsx.cat.editTitle", { id: v.vektorId }) : t("tsx.cat.newTitle")}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("st.cancel")}
          </Button>
          <Button disabled={save.isPending || !name.trim() || !id.trim() || !steps.length} onClick={() => save.mutate()}>
            {t("st.save")}
          </Button>
        </>
      }
    >
      <div className="space-y-3" data-testid="tsx-vektor-form">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t("tsx.cat.id")} hint={v ? t("tsx.cat.idLocked") : undefined}>
            <Input value={id} disabled={!!v} onChange={(e) => setId(e.target.value)} className="font-mono" />
          </Field>
          <Field label={t("tsx.cat.name")}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={t("tsx.cat.version")} hint={t("tsx.cat.versionHint")}>
            <Input value={version} onChange={(e) => setVersion(e.target.value)} />
          </Field>
        </div>
        <Field label={t("tsx.cat.description")}>
          <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="space-y-2">
          <p className="text-sm font-medium">{t("tsx.cat.steps")}</p>
          {steps.map((s, i) => {
            const spec = TSCOPIX_TOOLS[s.tool].params as Record<string, { label: string; placeholder: string }>;
            return (
              <div key={i} className={`rounded-md border p-3 ${s.invasive ? "border-red-200 bg-red-50/40" : "border-slate-200"}`} data-testid={`tsx-step-${i}`}>
                <div className="flex flex-wrap items-end gap-2">
                  <span className="pb-2 text-xs text-slate-500">{i + 1}.</span>
                  <Field label={t("tsx.cat.tool")} className="min-w-[16rem] flex-1">
                    <Select value={s.tool} onChange={(e) => set(i, { tool: e.target.value as TscopixTool, params: {} })}>
                      {TSCOPIX_TOOL_IDS.map((k) => (
                        <option key={k} value={k}>
                          {t.lbl(TSCOPIX_TOOLS[k].label)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  {Object.entries(spec).map(([k, p]) => (
                    <Field key={k} label={t.lbl(p.label)}>
                      <Input value={s.params[k] ?? ""} placeholder={p.placeholder} onChange={(e) => set(i, { params: { ...s.params, [k]: e.target.value } })} className="font-mono text-xs" />
                    </Field>
                  ))}
                  <div className="flex gap-1 pb-1">
                    <Button variant="ghost" className="px-2" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("tsx.cat.up")}>
                      <ArrowUp size={14} />
                    </Button>
                    <Button variant="ghost" className="px-2" disabled={i === steps.length - 1} onClick={() => move(i, 1)} aria-label={t("tsx.cat.down")}>
                      <ArrowDown size={14} />
                    </Button>
                    <Button variant="ghost" className="px-2 text-red-700" disabled={steps.length === 1} onClick={() => setSteps(steps.filter((_, j) => j !== i))} aria-label={t("tsx.cat.removeStep")}>
                      <Trash2 size={14} />
                    </Button>
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-500">{t("tsx.cat.target", { target: t.lbl(TSCOPIX_TOOLS[s.tool].target) })}</p>
                <div className="mt-1">
                  <Checkbox checked={s.invasive} onChange={(on) => set(i, { invasive: on })} label={t("tsx.cat.invasiveLabel")} />
                </div>
              </div>
            );
          })}
          <Button variant="secondary" onClick={() => setSteps([...steps, { tool: "nmap", params: {}, invasive: false }])}>
            <Plus size={14} /> {t("tsx.cat.addStep")}
          </Button>
        </div>
        <Checkbox checked={enabled} onChange={setEnabled} label={t("tsx.cat.enabled")} />
        <p className="text-xs text-slate-500">{t("tsx.cat.invasiveNote")}</p>
        <ErrorBox error={save.error} />
      </div>
    </Modal>
  );
}

function StartRun({ conns, onClose, initialTargets = "" }: { conns: TscopixConnectionDto[]; onClose: () => void; initialTargets?: string }) {
  const t = useT();
  const qc = useQueryClient();
  const scopes = useQuery({ queryKey: ["sectests", "scopes"], queryFn: api.secTests.scopes });
  const [connectionId, setConn] = useState(conns[0]?.id ?? "");
  const conn = conns.find((c) => c.id === connectionId);
  const usable = (scopes.data ?? []).filter((s) => s.status === "approved" && s.engagementCode && s.authorizationRef && s.companyId === conn?.companyId);
  const [scopeId, setScope] = useState("");
  const scope = usable.find((s) => s.id === scopeId) ?? usable[0];
  const [vektorId, setVektor] = useState(conn?.vektors[0]?.id ?? "");
  const [targets, setTargets] = useState(initialTargets);
  const list = targets.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
  // v1.241 (ADR-313): předkontrola cílů – výjimky podle přeložené IP, cizí infrastruktura, jména z CT bez aktiva
  const [pre, setPre] = useState<(TscopixPreflightDto & { scopeReasons: Record<string, string | null> }) | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [note, setNote] = useState("");
  const check = useMutation({ mutationFn: () => api.secTests.tscopix.preflight({ connectionId, scopeId: scope!.id, vektorId, targets: list }), onSuccess: setPre });
  const run = useMutation({
    mutationFn: () => api.secTests.tscopix.start({ connectionId, scopeId: scope!.id, vektorId, targets: list, confirmForeign: confirmed ? (pre?.foreign ?? []).map((f) => f.target) : [], foreignNote: confirmed ? note.trim() : "" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sectests"] });
      onClose();
    },
  });
  const reset = () => {
    setPre(null);
    setConfirmed(false);
  };
  const needsConfirm = !!pre?.foreign.length;
  const ready = !!pre && !pre.blocked && (!needsConfirm || (confirmed && note.trim().length >= 5));
  return (
    <Modal
      open
      onClose={onClose}
      title={t("tsx.startRun")}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("st.cancel")}
          </Button>
          {!pre ? (
            <Button data-testid="tsx-preflight" disabled={check.isPending || !scope || !vektorId || !list.length} onClick={() => check.mutate()}>
              {t("tsx.pre.check")}
            </Button>
          ) : (
            <Button data-testid="tsx-start-run" disabled={run.isPending || !ready} onClick={() => run.mutate()}>
              <Play size={15} /> {t("tsx.start")}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-3" data-testid="tsx-start">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("tsx.connection")}>
            <Select value={connectionId} onChange={(e) => (setConn(e.target.value), reset())}>
              {conns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("tsx.vektor")}>
            <Select value={vektorId} onChange={(e) => (setVektor(e.target.value), reset())}>
              {(conn?.vektors ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.id}
                  {v.name ? ` – ${v.name}` : ""}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={t("tsx.engagement")} hint={t("tsx.engagementHint")}>
          <Select value={scope?.id ?? ""} onChange={(e) => (setScope(e.target.value), reset())}>
            {!usable.length && <option value="">{t("tsx.noEngagement")}</option>}
            {usable.map((s) => (
              <option key={s.id} value={s.id}>
                {s.engagementCode} · {s.name} ({s.authorizationRef})
              </option>
            ))}
          </Select>
        </Field>
        {scope && <p className="text-xs text-slate-500">{t("tsx.scopeTargets", { targets: scope.targets.join(", ") })}</p>}
        <Field label={t("tsx.targets")} hint={t("tsx.targetsHint")}>
          <Textarea
            rows={3}
            value={targets}
            onChange={(e) => {
              setTargets(e.target.value);
              reset();
            }}
            placeholder="10.0.0.5"
          />
        </Field>
        {pre && <PreflightResult pre={pre} />}
        {needsConfirm && (
          <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-sm" data-testid="tsx-foreign">
            <div className="font-medium text-amber-900">{t("tsx.pre.foreignTitle")}</div>
            <ul className="list-disc pl-5 text-xs text-amber-900">
              {pre!.foreign.map((f) => (
                <li key={f.target}>{t("tsx.pre.foreignItem", { target: f.target, cname: f.cname })}</li>
              ))}
            </ul>
            <p className="text-xs text-amber-900">{t("tsx.pre.foreignHint")}</p>
            <Checkbox checked={confirmed} onChange={setConfirmed} label={t("tsx.pre.foreignConfirm")} />
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("tsx.pre.foreignNotePh")} aria-label={t("tsx.pre.foreignNote")} />
          </div>
        )}
        <ErrorBox error={check.error ?? run.error} />
      </div>
    </Modal>
  );
}

/** Výsledek předkontroly cílů (v1.241). */
function PreflightResult({ pre }: { pre: TscopixPreflightDto & { scopeReasons: Record<string, string | null> } }) {
  const t = useT();
  return (
    <ul className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs" data-testid="tsx-pre">
      {pre.targets.map((x) => {
        const why = pre.scopeReasons[x.target];
        const bad = !!why || x.excluded.length > 0 || x.hostRequired;
        return (
          <li key={x.target} className={bad ? "text-red-700" : "text-slate-700"}>
            <span className="font-medium">{x.target}</span>
            {x.dns && (x.dns.status === "ok" ? ` → ${[...x.dns.a, ...x.dns.aaaa].join(", ")}` : ` → ${t(`tsx.pre.dns.${x.dns.status}` as never)}`)}
            {x.dns?.cname && ` (CNAME ${x.dns.cname})`}
            {why && ` – ${why}`}
            {x.excluded.length > 0 && ` – ${t("tsx.pre.excluded", { ips: x.excluded.join(", ") })}`}
            {x.hostRequired && ` – ${t("tsx.pre.hostRequired")}`}
            {x.foreign && <span className="text-amber-800"> – {t("tsx.pre.foreign")}</span>}
            {x.unknownAsset && <span className="text-amber-800"> – {t("tsx.pre.unknownAsset")}</span>}
            {!bad && !x.foreign && !x.unknownAsset && " ✓"}
          </li>
        );
      })}
      {pre.blocked && <li className="pt-1 font-medium text-red-700">{t("tsx.pre.blocked")}</li>}
    </ul>
  );
}

/** Podpis úloh pro sondy (v1.243, ADR-315): veřejný klíč do konfigurace sondy, výměna a vypnutí klíče. */
function SigningCard() {
  const t = useT();
  const can = useCan();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["tscopix", "signing"], queryFn: api.secTests.tscopix.signing });
  const done = (d: unknown) => qc.setQueryData(["tscopix", "signing"], d);
  const rotate = useMutation({ mutationFn: api.secTests.tscopix.rotateSigning, onSuccess: done });
  const disable = useMutation({ mutationFn: api.secTests.tscopix.disableSigning, onSuccess: done });
  const remove = useMutation({ mutationFn: api.secTests.tscopix.removeSigningKey, onSuccess: done });
  const admin = can("admin:settings");
  const a = q.data?.active ?? null;
  const retired = (q.data?.keys ?? []).filter((k) => !k.active);
  return (
    <Card data-testid="tsx-signing">
      <CardHeader
        title={t("tsx.sig.title")}
        subtitle={t("tsx.sig.subtitle")}
        action={
          admin && (
            <div className="flex gap-2">
              <Button
                variant={a ? "secondary" : "primary"}
                data-testid="tsx-sig-rotate"
                disabled={rotate.isPending}
                onClick={async () => (!a || (await askConfirm(t("tsx.sig.rotateConfirm")))) && rotate.mutate()}
              >
                <KeyRound size={15} /> {a ? t("tsx.sig.rotate") : t("tsx.sig.create")}
              </Button>
              {a && (
                <Button variant="secondary" disabled={disable.isPending} onClick={async () => (await askConfirm(t("tsx.sig.disableConfirm"))) && disable.mutate()}>
                  {t("tsx.sig.disable")}
                </Button>
              )}
            </div>
          )
        }
      />
      <div className="space-y-3 p-5 pt-0 text-sm">
        <ErrorBox error={q.error ?? rotate.error ?? disable.error ?? remove.error} />
        {!a ? (
          <p className="text-slate-600">{t("tsx.sig.off")}</p>
        ) : (
          <SigningKey k={a} />
        )}
        <p className="text-xs text-slate-500">{t("tsx.sig.howto")}</p>
        {retired.length > 0 && (
          <div>
            <div className="mb-1 text-xs font-medium text-slate-600">{t("tsx.sig.retired")}</div>
            <ul className="divide-y divide-slate-100 rounded border border-slate-200">
              {retired.map((k) => (
                <li key={k.kid} className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs">
                  <span className="font-mono">{k.kid}</span>
                  <span className="text-slate-500">{t("tsx.sig.retiredAt", { d: fmtDate(k.retiredAt!) })}</span>
                  <CopyButton text={k.publicKey} label={t("tsx.sig.copyKey")} />
                  {admin && (
                    <button type="button" className="ml-auto text-slate-400 hover:text-red-700" aria-label={t("tsx.sig.remove", { kid: k.kid })} onClick={async () => (await askConfirm(t("tsx.sig.removeConfirm", { kid: k.kid }))) && remove.mutate(k.kid)}>
                      <Trash2 size={14} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}

function SigningKey({ k }: { k: SondaSigningKeyDto }) {
  const t = useT();
  return (
    <div className="space-y-2" data-testid="tsx-sig-active">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="green">{t("tsx.sig.on")}</Badge>
        <span className="font-mono text-xs">{k.kid}</span>
        <span className="text-xs text-slate-500">{t("tsx.sig.created", { d: fmtDate(k.createdAt), by: k.createdByName ?? "—" })}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <code className="break-all rounded bg-slate-50 px-2 py-1 text-xs" data-testid="tsx-sig-public">{k.publicKey}</code>
        <CopyButton text={k.publicKey} label={t("tsx.sig.copyKey")} />
        <CopyButton text={k.publicKeyPem} label={t("tsx.sig.copyPem")} />
      </div>
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [ok, setOk] = useState(false);
  return (
    <Button
      variant="secondary"
      className="px-2 py-1 text-xs"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setOk(true);
          setTimeout(() => setOk(false), 1500);
        });
      }}
    >
      {ok ? <Check size={12} /> : <Copy size={12} />} {label}
    </Button>
  );
}
