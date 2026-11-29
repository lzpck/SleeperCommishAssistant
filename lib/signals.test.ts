import { test } from "node:test";
import assert from "node:assert/strict";
import { pendingReviewKeys, signalsOf } from "./signals";
import type { ManagerFlag } from "./types";

const base = {
  level: "suspicious",
  consecutiveStaticWeeks: 0,
  byeStarterWeeks: [],
  inactiveStarterWeeks: [],
  emptyStarterWeeks: [],
  reviewStarters: [],
} as Parameters<typeof signalsOf>[0];

const review = (week: number, playerId: string, verdict: string) =>
  ({ week, playerId, verdict }) as ManagerFlag["reviewStarters"][number];

test("signalsOf: tooltip uses singular and plural weeks correctly", () => {
  const one = signalsOf({ ...base, byeStarterWeeks: [3] })[0];
  const many = signalsOf({ ...base, byeStarterWeeks: [3, 5] })[0];
  assert.equal(one.title, "Escalou jogador em bye em semana 3");
  assert.equal(many.title, "Escalou jogador em bye em semanas 3, 5");
  assert.equal(many.text, "Bye escalado · sem. 3, 5");
});

test("signalsOf: parked-lineup chip is hidden when the manager is ok", () => {
  assert.equal(signalsOf({ ...base, level: "ok", consecutiveStaticWeeks: 3 }).length, 0);
  assert.equal(signalsOf({ ...base, level: "inactive", consecutiveStaticWeeks: 3 })[0].key, "static");
  assert.equal(signalsOf({ ...base, consecutiveStaticWeeks: 1 }).length, 0);
});

test("signalsOf: counts each pending player-week once and ignores decided ones", () => {
  const reviewStarters = [review(4, "p1", "needs_review"), review(4, "p1", "needs_review"), review(5, "p2", "confirmed")];
  const out = signalsOf({ ...base, reviewStarters });
  assert.equal(out.length, 1);
  assert.equal(out[0].text, "Aguarda revisão · 1");
  assert.equal(pendingReviewKeys([{ reviewStarters }]).size, 1);
});
