import { SUSPICIOUS_STATIC_WEEKS } from "./thresholds";
import type { ManagerFlag } from "./types";

export type SignalSpec = { key: string; text: string; title: string; review?: boolean };

type SignalInput = Pick<
  ManagerFlag,
  | "level"
  | "consecutiveStaticWeeks"
  | "byeStarterWeeks"
  | "inactiveStarterWeeks"
  | "emptyStarterWeeks"
  | "reviewStarters"
>;

/** One key per player-week still waiting for the commissioner's verdict. */
export function pendingReviewKeys(managers: Pick<ManagerFlag, "reviewStarters">[]): Set<string> {
  return new Set(
    managers.flatMap((m) =>
      m.reviewStarters.filter((r) => r.verdict === "needs_review").map((r) => `${r.week}:${r.playerId}`),
    ),
  );
}

export function signalsOf(m: SignalInput): SignalSpec[] {
  const weeks = (a: number[]) => `semana${a.length > 1 ? "s" : ""} ${a.join(", ")}`;
  const pendingReview = pendingReviewKeys([m]).size;
  const out: SignalSpec[] = [];
  // A parked lineup with recent transactions leaves the manager "ok"; showing the chip there would contradict the status.
  if (m.level !== "ok" && m.consecutiveStaticWeeks >= SUSPICIOUS_STATIC_WEEKS)
    out.push({
      key: "static",
      text: `Lineup parado · ${m.consecutiveStaticWeeks} sem.`,
      title: `Lineup sem alterações há ${m.consecutiveStaticWeeks} semanas seguidas`,
    });
  if (m.byeStarterWeeks.length)
    out.push({
      key: "bye",
      text: `Bye escalado · sem. ${m.byeStarterWeeks.join(", ")}`,
      title: `Escalou jogador em bye em ${weeks(m.byeStarterWeeks)}`,
    });
  if (m.inactiveStarterWeeks.length)
    out.push({
      key: "out",
      text: `OUT/NA escalado · sem. ${m.inactiveStarterWeeks.join(", ")}`,
      title: `Escalou jogador OUT/NA em ${weeks(m.inactiveStarterWeeks)}`,
    });
  if (m.emptyStarterWeeks.length)
    out.push({
      key: "empty",
      text: `Slot vazio · sem. ${m.emptyStarterWeeks.join(", ")}`,
      title: `Deixou posição titular vazia em ${weeks(m.emptyStarterWeeks)}`,
    });
  if (pendingReview)
    out.push({
      key: "review",
      text: `Aguarda revisão · ${pendingReview}`,
      title: `${pendingReview} jogador${pendingReview > 1 ? "es" : ""} sem confirmação, para você decidir`,
      review: true,
    });
  return out;
}
