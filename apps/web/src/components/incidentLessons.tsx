import { Badge, Button, Card, CardHeader, ErrorBox, SuccessBox } from "@/components/ui";
import { AiSuggestPanel } from "@/components/ai";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { TASK_LABELS } from "@contix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

/** Úkoly z poučení incidentu (v1.137, ADR-226): návrh podle pravidel + AI asistent; založí se jen vybrané. */
export function LessonTasksCard({ incidentId, canApply }: { incidentId: string; canApply: boolean }) {
  const t = useT();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["incidents", "lesson-tasks", incidentId], queryFn: () => api.incidents.lessonTasks(incidentId) });
  const [sel, setSel] = useState<Set<number> | null>(null);
  const items = q.data?.items ?? [];
  const chosen = sel ?? new Set(items.map((_, i) => i));
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["incidents", "lesson-tasks", incidentId] });
    void qc.invalidateQueries({ queryKey: ["tasks"] });
  };
  const create = useMutation({
    mutationFn: () => api.incidents.createLessonTasks(incidentId, { items: items.filter((_, i) => chosen.has(i)).map(({ title, description, targetKind, targetId, priority }) => ({ title, description, targetKind, targetId, priority })) }),
    onSuccess: () => (setSel(null), refresh()),
  });
  return (
    <>
      {items.length > 0 && (
        <Card className="mt-6" data-testid="incident-lesson-tasks">
          <CardHeader title={t("inc.lessons.title")} subtitle={t("inc.lessons.hint")} />
          <ul className="divide-y divide-slate-100">
            {items.map((it, i) => (
              <li key={`${it.targetKind}-${it.title}`} className="flex gap-3 px-5 py-2.5 text-sm">
                {q.data?.canCreate && (
                  <input
                    type="checkbox"
                    aria-label={it.title}
                    className="mt-1"
                    checked={chosen.has(i)}
                    onChange={(e) => {
                      const n = new Set(chosen);
                      if (e.target.checked) n.add(i);
                      else n.delete(i);
                      setSel(n);
                    }}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{it.title}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Badge tone={it.priority === "high" ? "red" : it.priority === "low" ? "slate" : "amber"}>{t.lbl(TASK_LABELS.priority[it.priority])}</Badge>
                    {it.targetLabel && <Badge tone="blue">{it.targetLabel}</Badge>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {q.data?.canCreate && (
            <div className="flex items-center gap-3 border-t border-slate-100 px-5 py-3">
              <Button disabled={!chosen.size || create.isPending} onClick={() => create.mutate()}>
                {t("inc.lessons.create", { n: chosen.size })}
              </Button>
              <ErrorBox error={create.error} />
            </div>
          )}
        </Card>
      )}
      {create.data && (
        <div className="mt-3">
          <SuccessBox>{t("inc.lessons.created", { n: create.data.created })}</SuccessBox>
        </div>
      )}
      <div className="mt-6 empty:hidden">
        <AiSuggestPanel useCase="incident_lessons" entityId={incidentId} canApply={canApply} onApplied={refresh} />
      </div>
    </>
  );
}
