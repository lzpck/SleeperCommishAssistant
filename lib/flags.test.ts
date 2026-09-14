import { test } from "node:test";
import assert from "node:assert/strict";
import { hasEmptySlot, wasConfirmedInactiveBeforeGame } from "./flags";

test("wasConfirmedInactiveBeforeGame: flags a snapshot captured before game day", () => {
  const snapshots = [{ status: "Out", captured_at: "2025-09-05T10:00:00.000Z" }];
  assert.equal(wasConfirmedInactiveBeforeGame(snapshots, "2025-09-07"), true);
});

test("wasConfirmedInactiveBeforeGame: does not flag a same-day snapshot when we had healthy pre-game visibility (ambiguous — could be a mid-game injury)", () => {
  const snapshots = [
    { status: "Questionable", captured_at: "2025-09-05T10:00:00.000Z" },
    { status: "Out", captured_at: "2025-09-07T16:00:00.000Z" },
  ];
  assert.equal(wasConfirmedInactiveBeforeGame(snapshots, "2025-09-07"), false);
});

test("wasConfirmedInactiveBeforeGame: does not flag a snapshot captured after game day when we had healthy pre-game visibility", () => {
  const snapshots = [
    { status: "Questionable", captured_at: "2025-09-05T10:00:00.000Z" },
    { status: "Out", captured_at: "2025-09-08T10:00:00.000Z" },
  ];
  assert.equal(wasConfirmedInactiveBeforeGame(snapshots, "2025-09-07"), false);
});

test("wasConfirmedInactiveBeforeGame: treats NA the same as Out", () => {
  const snapshots = [{ status: "NA", captured_at: "2025-09-05T10:00:00.000Z" }];
  assert.equal(wasConfirmedInactiveBeforeGame(snapshots, "2025-09-07"), true);
});

test("wasConfirmedInactiveBeforeGame: ignores unrelated statuses like Questionable", () => {
  const snapshots = [{ status: "Questionable", captured_at: "2025-09-05T10:00:00.000Z" }];
  assert.equal(wasConfirmedInactiveBeforeGame(snapshots, "2025-09-07"), false);
});

test("wasConfirmedInactiveBeforeGame: when game date is unknown, falls back to flagging any Out/NA snapshot", () => {
  const snapshots = [{ status: "Out", captured_at: "2025-09-01T10:00:00.000Z" }];
  assert.equal(wasConfirmedInactiveBeforeGame(snapshots, null), true);
});

test("wasConfirmedInactiveBeforeGame: true if ANY snapshot predates the game, even if others are same-day", () => {
  const snapshots = [
    { status: "Out", captured_at: "2025-09-05T10:00:00.000Z" },
    { status: "Out", captured_at: "2025-09-07T16:00:00.000Z" },
  ];
  assert.equal(wasConfirmedInactiveBeforeGame(snapshots, "2025-09-07"), true);
});

test("wasConfirmedInactiveBeforeGame: cold start — no snapshot at all predates the game (blind spot), so it falls back to trusting the same-day/later Out status", () => {
  const snapshots = [{ status: "Out", captured_at: "2025-09-08T10:00:00.000Z" }];
  assert.equal(wasConfirmedInactiveBeforeGame(snapshots, "2025-09-07"), true);
});

test("wasConfirmedInactiveBeforeGame: had pre-game visibility (a healthy/other-status snapshot before game day) but it only turned Out same-day — a real in-game/day-of change, not flagged", () => {
  const snapshots = [
    { status: "Questionable", captured_at: "2025-09-05T10:00:00.000Z" },
    { status: "Out", captured_at: "2025-09-07T16:00:00.000Z" },
  ];
  assert.equal(wasConfirmedInactiveBeforeGame(snapshots, "2025-09-07"), false);
});

test("wasConfirmedInactiveBeforeGame: had pre-game visibility and it never showed Out/NA at all", () => {
  const snapshots = [{ status: "Questionable", captured_at: "2025-09-05T10:00:00.000Z" }];
  assert.equal(wasConfirmedInactiveBeforeGame(snapshots, "2025-09-07"), false);
});

test("wasConfirmedInactiveBeforeGame: no Out/NA status ever seen at all", () => {
  const snapshots = [{ status: "Questionable", captured_at: "2025-09-08T10:00:00.000Z" }];
  assert.equal(wasConfirmedInactiveBeforeGame(snapshots, "2025-09-07"), false);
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
