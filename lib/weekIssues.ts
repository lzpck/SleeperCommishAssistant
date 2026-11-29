import { describeEvidence } from "./describeEvidence";
import type { ManagerFlag } from "./types";

export type WeekState = "ok" | "inactive" | "bye" | "empty" | "review" | "none";

export const WEEK_LABEL: Record<WeekState, string> = {
  ok: "Sem problemas",
  inactive: "Jogador inativo escalado",
  bye: "Jogador em bye escalado",
  empty: "Posição titular vazia",
  review: "Revisão pendente",
  none: "Sem lineup registrado",
};

/** The single state a timeline cell shows; the worst problem wins. */
export function weekState(m: ManagerFlag, week: number): WeekState {
  if (!m.trackedWeeks.includes(week)) return "none";
  if (m.inactiveStarterWeeks.includes(week)) return "inactive";
  if (m.byeStarterWeeks.includes(week)) return "bye";
  if (m.emptyStarterWeeks.includes(week)) return "empty";
  if (m.reviewStarters.some((r) => r.week === week && r.verdict === "needs_review")) return "review";
  return "ok";
}

export type Issue = {
  key: string;
  icon: "alert" | "slot" | "x" | "review";
  tone: string;
  label: string;
  player?: string;
  detail?: string | null;
};

/** Everything that went wrong in one week, with the proof the commissioner needs to judge it. */
export function weekIssues(m: ManagerFlag, week: number): Issue[] {
  const issues: Issue[] = [];
  if (m.byeStarterWeeks.includes(week)) {
    issues.push({ key: "bye", icon: "alert", tone: "text-suspicious", label: WEEK_LABEL.bye });
  }
  if (m.emptyStarterWeeks.includes(week)) {
    issues.push({ key: "empty", icon: "slot", tone: "text-suspicious", label: WEEK_LABEL.empty });
  }
  for (const r of m.reviewStarters.filter((r) => r.week === week)) {
    const confirmed = r.verdict === "confirmed";
    issues.push({
      key: `p-${r.playerId}`,
      icon: confirmed ? "x" : "review",
      tone: confirmed ? "text-inactive" : "text-accent",
      label: confirmed ? "OUT/NA confirmado" : "OUT/NA a confirmar",
      player: r.playerName,
      detail: r.evidence ? describeEvidence(r.evidence) : r.hint,
    });
  }
  return issues;
}
