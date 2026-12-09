/* Nápověda k pojmům řízení rizik (v1.187, ADR-274): tečkované podtržení a vysvětlení po najetí myší / fokusu. */
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { GlossaryTerm } from "@contix/shared";
import type { ReactNode } from "react";

export function Term({ k, children, className }: { k: GlossaryTerm; children?: ReactNode; className?: string }) {
  const t = useT();
  const desc = t.dyn(`gl.${k}.d`, "");
  return (
    <abbr title={desc} tabIndex={0} className={cn("cursor-help underline decoration-slate-400 decoration-dotted underline-offset-2 [text-decoration-skip-ink:none]", className)} data-term={k}>
      {children ?? t.dyn(`gl.${k}.t`, k)}
    </abbr>
  );
}
