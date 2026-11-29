import { test } from "node:test";
import assert from "node:assert/strict";
import { buildNudgeMessage } from "./message";
import type { ManagerFlag } from "./types";

const base: ManagerFlag = {
  leagueId: "l", rosterId: 1, ownerId: "o", displayName: "Ana", teamName: "Time A", avatar: null,
  level: "ok", reasons: [], weeksTracked: 4, consecutiveStaticWeeks: 0, transactionsTotal: 2,
  byeStarterWeeks: [], inactiveStarterWeeks: [], reviewStarters: [], emptyStarterWeeks: [],
  trackedWeeks: [1, 2, 3, 4], wins: 2, losses: 2, ties: 0, fpts: 400,
};

test("buildNudgeMessage: null when the manager has no problem", () => {
  assert.equal(buildNudgeMessage(base), null);
});

test("buildNudgeMessage: cites each problem with its weeks", () => {
  const msg = buildNudgeMessage({ ...base, byeStarterWeeks: [2, 3], emptyStarterWeeks: [4] });
  assert.match(msg!, /Ana/);
  assert.match(msg!, /bye escalado \(semana 2, 3\)/);
  assert.match(msg!, /posição titular vazia \(semana 4\)/);
});
