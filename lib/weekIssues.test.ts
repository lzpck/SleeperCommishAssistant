import { test } from "node:test";
import assert from "node:assert/strict";
import { weekIssues, weekState } from "./weekIssues";
import type { ManagerFlag } from "./types";

const base: ManagerFlag = {
  leagueId: "l", rosterId: 1, ownerId: "o", displayName: "Ana", teamName: "Time A", avatar: null,
  level: "ok", reasons: [], weeksTracked: 4, consecutiveStaticWeeks: 0, transactionsTotal: 2,
  byeStarterWeeks: [], inactiveStarterWeeks: [], reviewStarters: [], emptyStarterWeeks: [],
  trackedWeeks: [1, 2, 3, 4], wins: 2, losses: 2, ties: 0, fpts: 400,
};
const review = (week: number, verdict: "confirmed" | "needs_review") => ({
  week, playerId: `p${week}`, playerName: `Jogador ${week}`, verdict, hint: "dica", evidence: null,
});

test("weekState: clean, untracked and priority order", () => {
  assert.equal(weekState(base, 1), "ok");
  assert.equal(weekState(base, 9), "none");
  const m = { ...base, byeStarterWeeks: [2], emptyStarterWeeks: [2], inactiveStarterWeeks: [3], reviewStarters: [review(4, "needs_review")] };
  assert.equal(weekState(m, 2), "bye");
  assert.equal(weekState(m, 3), "inactive");
  assert.equal(weekState(m, 4), "review");
});

test("weekIssues: empty for a clean week", () => {
  assert.deepEqual(weekIssues(base, 1), []);
});

test("weekIssues: bye plus a pending player in the same week gives both, with the hint", () => {
  const m = { ...base, byeStarterWeeks: [2], reviewStarters: [review(2, "needs_review")] };
  const issues = weekIssues(m, 2);
  assert.deepEqual(issues.map((i) => i.label), ["Jogador em bye escalado", "OUT/NA a confirmar"]);
  assert.equal(issues[1].player, "Jogador 2");
  assert.equal(issues[1].detail, "dica");
});

test("weekIssues: confirmed and empty slot in one week stay separate", () => {
  const m = { ...base, emptyStarterWeeks: [3], reviewStarters: [review(3, "confirmed")] };
  assert.deepEqual(weekIssues(m, 3).map((i) => i.icon), ["slot", "x"]);
});
