import { test } from "node:test";
import assert from "node:assert/strict";
import { hasEmptySlot, wasConfirmedInactiveBeforeGame } from "./flags";

test("wasConfirmedInactiveBeforeGame: flags a snapshot captured before game day", () => {
  const snapshots = [{ status: "Out", captured_at: "2025-09-05T10:00:00.000Z" }];
  assert.equal(wasConfirmedInactiveBeforeGame(snapshots, "2025-09-07"), true);
});

test("wasConfirmedInactiveBeforeGame: does not flag a same-day snapshot (ambiguous — could be a mid-game injury)", () => {
  const snapshots = [{ status: "Out", captured_at: "2025-09-07T16:00:00.000Z" }];
  assert.equal(wasConfirmedInactiveBeforeGame(snapshots, "2025-09-07"), false);
});

test("wasConfirmedInactiveBeforeGame: does not flag a snapshot captured after game day", () => {
  const snapshots = [{ status: "Out", captured_at: "2025-09-08T10:00:00.000Z" }];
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

test("wasConfirmedInactiveBeforeGame: when game date is unknown, never flags (avoid false positives)", () => {
  const snapshots = [{ status: "Out", captured_at: "2025-09-01T10:00:00.000Z" }];
  assert.equal(wasConfirmedInactiveBeforeGame(snapshots, null), false);
});

test("wasConfirmedInactiveBeforeGame: true if ANY snapshot predates the game, even if others are same-day", () => {
  const snapshots = [
    { status: "Out", captured_at: "2025-09-05T10:00:00.000Z" },
    { status: "Out", captured_at: "2025-09-07T16:00:00.000Z" },
  ];
  assert.equal(wasConfirmedInactiveBeforeGame(snapshots, "2025-09-07"), true);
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
