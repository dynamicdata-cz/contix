/** Stanovený rozsah řízení KB (§ 12 zákona, v1.138, ADR-227) – sdílené barvy stavů pro detail aktiva a přehled. */
import type { Tone } from "@/components/ui";
import type { ScopeState, SupportingScope } from "@contix/shared";

export const SCOPE_TONE: Record<ScopeState, Tone> = { in_scope: "green", excluded: "slate", unassessed: "amber" };
export const SUPPORT_SCOPE_TONE: Record<SupportingScope, Tone> = { in_scope: "green", unlinked: "amber", outside: "slate" };
