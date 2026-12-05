import { Badge, Button, Card, CardHeader, Checkbox, EmptyState, ErrorBox, Field, Input, Modal, Select, Textarea } from "@/components/ui";
import { askConfirm } from "@/components/ui/overlay";
import { api } from "@/lib/api";
import { useCan, useMe } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { fmtDate } from "@/lib/utils";
import { TSCOPIX_DEFAULT_VEKTORS, type SecTestRunDto, type TscopixConnectionDto } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, Copy, KeyRound, Pencil, Play, Plus, RefreshCw, Square, Trash2, X } from "lucide-react";
import { useState } from "react";

/* ============================================================
 * TscopiX (v1.153, ADR-243): připojení (servisní token pro evidenci, adresa a token control API),
 * spuštění vektoru v rozsahu testů (engagement), stav a zrušení běhu, přijaté dávky evidence.
 * Nálezy z TscopiX jsou mezi ostatními nálezy (záložka Nálezy, detail aktiva, zranitelnosti).
 * v1.156 (ADR-246): připojení bez adresy control API = pull – sonda si úlohy vyzvedává sama (heartbeat, fronta,
 * stav, schválení invazivního kroku, zrušení); stav sondy a schvalování kroků jsou tady.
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
  const [start, setStart] = useState(false);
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
                  <div className="mt-1 text-xs text-slate-500">{t("tsx.vektors")} {c.vektors.map((v) => v.id).join(", ") || "—"}</div>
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
                    {r.tscopix?.mode === "pull" && <PullState r={r} canApprove={can("sectests:approve")} busy={decide.isPending} onDecide={(approve) => r.tscopix?.pendingStep && decide.mutate({ id: r.id, stepId: r.tscopix.pendingStep.id, approve })} />}
                  </td>
                  <td className="px-3 py-2 text-xs text-slate-500">{fmtDate(r.createdAt)}</td>
                  <td className="px-3 py-2">
                    <Badge tone={RUN_TONE[r.status]}>{t(`st.rstatus.${r.status}`)}</Badge>
                  </td>
                  <td className="px-3 py-2 text-right text-xs text-slate-600">{r.stats.findings ? t("tsx.findingsN", { n: r.stats.findings }) : ""}</td>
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
      {start && <StartRun conns={startable} onClose={() => setStart(false)} />}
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
      {r.status === "queued" && <p className="text-slate-500">{t("tsx.pull.waiting")}</p>}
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
  const [vektors, setVektors] = useState((c?.vektors ?? TSCOPIX_DEFAULT_VEKTORS).map((v) => `${v.id}${v.name ? ` | ${v.name}` : ""}`).join("\n"));
  const save = useMutation({
    mutationFn: async () => {
      const body = {
        name,
        companyId,
        url: url.trim(),
        insecure,
        enabled,
        ...(controlToken.trim() ? { controlToken: controlToken.trim() } : {}),
        vektors: vektors
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
          .map((l) => {
            const [id, ...rest] = l.split("|");
            return { id: id!.trim(), name: rest.join("|").trim() };
          }),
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
        <Field label={t("tsx.vektorsLabel")} hint={t("tsx.vektorsHint")}>
          <Textarea rows={4} value={vektors} onChange={(e) => setVektors(e.target.value)} className="font-mono text-xs" />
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

function StartRun({ conns, onClose }: { conns: TscopixConnectionDto[]; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const scopes = useQuery({ queryKey: ["sectests", "scopes"], queryFn: api.secTests.scopes });
  const [connectionId, setConn] = useState(conns[0]?.id ?? "");
  const conn = conns.find((c) => c.id === connectionId);
  const usable = (scopes.data ?? []).filter((s) => s.status === "approved" && s.engagementCode && s.authorizationRef && s.companyId === conn?.companyId);
  const [scopeId, setScope] = useState("");
  const scope = usable.find((s) => s.id === scopeId) ?? usable[0];
  const [vektorId, setVektor] = useState(conn?.vektors[0]?.id ?? "");
  const [targets, setTargets] = useState("");
  const run = useMutation({
    mutationFn: () => api.secTests.tscopix.start({ connectionId, scopeId: scope!.id, vektorId, targets: targets.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sectests"] });
      onClose();
    },
  });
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
          <Button disabled={run.isPending || !scope || !vektorId || !targets.trim()} onClick={() => run.mutate()}>
            <Play size={15} /> {t("tsx.start")}
          </Button>
        </>
      }
    >
      <div className="space-y-3" data-testid="tsx-start">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("tsx.connection")}>
            <Select value={connectionId} onChange={(e) => setConn(e.target.value)}>
              {conns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("tsx.vektor")}>
            <Select value={vektorId} onChange={(e) => setVektor(e.target.value)}>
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
          <Select value={scope?.id ?? ""} onChange={(e) => setScope(e.target.value)}>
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
          <Textarea rows={3} value={targets} onChange={(e) => setTargets(e.target.value)} placeholder="10.0.0.5" />
        </Field>
        <ErrorBox error={run.error} />
      </div>
    </Modal>
  );
}
