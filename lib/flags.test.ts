import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyInactiveStarter, hasEmptySlot, hasKnownPriorInjurySignal } from "./flags";

function snap(
  status: string,
  captured_at: string,
  extra: { injury_notes?: string | null; has_injury_override_history?: boolean } = {},
) {
  return {
    status,
    captured_at,
    injury_notes: extra.injury_notes ?? null,
    has_injury_override_history: extra.has_injury_override_history ?? false,
  };
}

test("classifyInactiveStarter: confirmed when a snapshot predates game day", () => {
  const snapshots = [snap("Out", "2025-09-05T10:00:00.000Z")];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "confirmed");
});

test("classifyInactiveStarter: needs_review for a same-day Out when we had healthy pre-game visibility (ambiguous — could be a mid-game injury)", () => {
  const snapshots = [
    snap("Questionable", "2025-09-05T10:00:00.000Z"),
    snap("Out", "2025-09-07T16:00:00.000Z"),
  ];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "needs_review");
});

test("classifyInactiveStarter: needs_review for an Out captured after game day when we had healthy pre-game visibility", () => {
  const snapshots = [
    snap("Questionable", "2025-09-05T10:00:00.000Z"),
    snap("Out", "2025-09-08T10:00:00.000Z"),
  ];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "needs_review");
});

test("classifyInactiveStarter: treats NA the same as Out", () => {
  const snapshots = [snap("NA", "2025-09-05T10:00:00.000Z")];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "confirmed");
});

test("classifyInactiveStarter: clear for unrelated statuses like Questionable", () => {
  const snapshots = [snap("Questionable", "2025-09-05T10:00:00.000Z")];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "clear");
});

test("classifyInactiveStarter: unknown game date with a known-prior-injury signal — confirmed", () => {
  const snapshots = [snap("Out", "2025-09-01T10:00:00.000Z", { injury_notes: "Surgery" })];
  assert.equal(classifyInactiveStarter(snapshots, null), "confirmed");
});

test("classifyInactiveStarter: unknown game date with no signal at all — needs_review, not blind trust", () => {
  const snapshots = [snap("Out", "2025-09-01T10:00:00.000Z")];
  assert.equal(classifyInactiveStarter(snapshots, null), "needs_review");
});

test("classifyInactiveStarter: confirmed if ANY snapshot predates the game, even if others are same-day", () => {
  const snapshots = [
    snap("Out", "2025-09-05T10:00:00.000Z"),
    snap("Out", "2025-09-07T16:00:00.000Z"),
  ];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "confirmed");
});

test("classifyInactiveStarter: cold start with a known-prior-injury signal (e.g. Sleeper's injury_notes/override history) — confirmed", () => {
  // The Brock Bowers case: tracking only started after his game, but Sleeper's
  // own player data shows a documented, pre-existing injury.
  const snapshots = [
    snap("Out", "2025-09-08T10:00:00.000Z", { injury_notes: "Surgery" }),
  ];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "confirmed");
});

test("classifyInactiveStarter: cold start with no signal at all — needs_review, not blind trust", () => {
  // The Kyler Murray case: tracking only started after his game, and Sleeper's
  // player data has no sign this was known before kickoff (fresh in-game injury).
  const snapshots = [snap("Out", "2025-09-08T10:00:00.000Z")];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "needs_review");
});

test("classifyInactiveStarter: cold start signal also recognized via injury_override history alone", () => {
  const snapshots = [
    snap("Out", "2025-09-08T10:00:00.000Z", { has_injury_override_history: true }),
  ];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "confirmed");
});

test("classifyInactiveStarter: had pre-game visibility and it never showed Out/NA at all — clear", () => {
  const snapshots = [snap("Questionable", "2025-09-05T10:00:00.000Z")];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "clear");
});

test("classifyInactiveStarter: no Out/NA status ever seen at all — clear", () => {
  const snapshots = [snap("Questionable", "2025-09-08T10:00:00.000Z")];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "clear");
});

test("hasKnownPriorInjurySignal: true when an inactive snapshot carries injury_notes", () => {
  const snapshots = [snap("Out", "2025-09-08T10:00:00.000Z", { injury_notes: "Knee - Meniscus" })];
  assert.equal(hasKnownPriorInjurySignal(snapshots), true);
});

test("hasKnownPriorInjurySignal: true when an inactive snapshot carries override history", () => {
  const snapshots = [snap("Out", "2025-09-08T10:00:00.000Z", { has_injury_override_history: true })];
  assert.equal(hasKnownPriorInjurySignal(snapshots), true);
});

test("hasKnownPriorInjurySignal: false when the signal is only on a non-inactive snapshot", () => {
  const snapshots = [
    snap("Questionable", "2025-09-05T10:00:00.000Z", { injury_notes: "Ankle" }),
    snap("Out", "2025-09-08T10:00:00.000Z"),
  ];
  assert.equal(hasKnownPriorInjurySignal(snapshots), false);
});

test("hasKnownPriorInjurySignal: false with no notes and no override history", () => {
  const snapshots = [snap("Out", "2025-09-08T10:00:00.000Z")];
  assert.equal(hasKnownPriorInjurySignal(snapshots), false);
});

test("hasEmptySlot: true when a starter slot is the '0' placeholder", () => {
  assert.equal(hasEmptySlot(["1234", "0", "5678"]), true);
});

test("hasEmptySlot: false when every slot is filled", () => {
  assert.equal(hasEmptySlot(["1234", "5678"]), false);
});

test("hasEmptySlot: false for an empty starters array", () => {
  assert.equal(hasEmptySlot([]), false);
});
