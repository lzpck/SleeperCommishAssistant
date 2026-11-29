import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { migrateOverridesToVerdicts } from "./db";
import { buildEvidence, classifyInactiveStarter, clearPlayerVerdict, describeInjurySignal, hasEmptySlot } from "./flags";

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

test("classifyInactiveStarter: unknown game date is always needs_review, even with an injury signal", () => {
  const snapshots = [snap("Out", "2025-09-01T10:00:00.000Z", { injury_notes: "Surgery" })];
  assert.equal(classifyInactiveStarter(snapshots, null), "needs_review");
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

test("classifyInactiveStarter: cold start with an injury signal (e.g. Sleeper's injury_notes) still needs_review, not auto-confirmed", () => {
  // The Brock Bowers case: tracking only started after his game, and Sleeper's
  // player data shows a documented injury — but a same-day injury_notes entry
  // looks identical whether the injury predates kickoff or just happened, so
  // this can no longer auto-confirm on the signal alone.
  const snapshots = [
    snap("Out", "2025-09-08T10:00:00.000Z", { injury_notes: "Surgery" }),
  ];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "needs_review");
});

test("classifyInactiveStarter: cold start with no signal at all — needs_review, not blind trust", () => {
  // The Kyler Murray case: tracking only started after his game, and Sleeper's
  // player data has no sign this was known before kickoff (fresh in-game injury).
  const snapshots = [snap("Out", "2025-09-08T10:00:00.000Z")];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "needs_review");
});

test("classifyInactiveStarter: cold start after an in-game injury (Myles Garrett case) — needs_review, not auto-confirmed", () => {
  // Garrett played real snaps and got hurt mid-game; Sleeper filled in
  // injury_notes the same day. A same-day note is not proof the injury
  // predates kickoff, so this must not be treated as a pre-game inactive.
  const snapshots = [
    snap("Out", "2025-09-07T20:00:00.000Z", { injury_notes: "Ankle - left, in-game injury" }),
  ];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "needs_review");
});

test("classifyInactiveStarter: cold start signal via injury_override history alone also stays needs_review", () => {
  const snapshots = [
    snap("Out", "2025-09-08T10:00:00.000Z", { has_injury_override_history: true }),
  ];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "needs_review");
});

test("classifyInactiveStarter: had pre-game visibility and it never showed Out/NA at all — clear", () => {
  const snapshots = [snap("Questionable", "2025-09-05T10:00:00.000Z")];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "clear");
});

test("classifyInactiveStarter: no Out/NA status ever seen at all — clear", () => {
  const snapshots = [snap("Questionable", "2025-09-08T10:00:00.000Z")];
  assert.equal(classifyInactiveStarter(snapshots, "2025-09-07"), "clear");
});

test("describeInjurySignal: returns a hint quoting injury_notes when an inactive snapshot carries it", () => {
  const snapshots = [snap("Out", "2025-09-08T10:00:00.000Z", { injury_notes: "Knee - Meniscus" })];
  assert.match(describeInjurySignal(snapshots) ?? "", /Knee - Meniscus/);
});

test("describeInjurySignal: returns a hint when an inactive snapshot carries override history", () => {
  const snapshots = [snap("Out", "2025-09-08T10:00:00.000Z", { has_injury_override_history: true })];
  assert.notEqual(describeInjurySignal(snapshots), null);
});

test("describeInjurySignal: null when the signal is only on a non-inactive snapshot", () => {
  const snapshots = [
    snap("Questionable", "2025-09-05T10:00:00.000Z", { injury_notes: "Ankle" }),
    snap("Out", "2025-09-08T10:00:00.000Z"),
  ];
  assert.equal(describeInjurySignal(snapshots), null);
});

test("describeInjurySignal: null with no notes and no override history", () => {
  const snapshots = [snap("Out", "2025-09-08T10:00:00.000Z")];
  assert.equal(describeInjurySignal(snapshots), null);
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

test("buildEvidence: first sighting, and first Out/NA with its status", () => {
  assert.deepEqual(
    buildEvidence(
      [snap("Out", "2026-11-08T10:00:00Z"), snap("Active", "2026-11-06T10:00:00Z")],
      "2026-11-08",
    ),
    { gameDate: "2026-11-08", firstSeenAt: "2026-11-06T10:00:00Z", firstOutAt: "2026-11-08T10:00:00Z", outStatus: "Out" },
  );
});

test("clearPlayerVerdict: also drops the legacy row the startup migration would copy back", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE flag_overrides (league_id TEXT, roster_id INTEGER, season TEXT, week INTEGER, player_id TEXT, decision TEXT, decided_at TEXT);
    CREATE TABLE player_verdicts (season TEXT NOT NULL, week INTEGER NOT NULL, player_id TEXT NOT NULL, decision TEXT NOT NULL, decided_at TEXT NOT NULL, PRIMARY KEY (season, week, player_id));
    INSERT INTO flag_overrides VALUES ('a', 1, '2026', 1, 'p1', 'clear', 't1');
    INSERT INTO player_verdicts VALUES ('2026', 1, 'p1', 'clear', 't1'), ('2026', 1, 'p2', 'clear', 't1');
  `);
  clearPlayerVerdict({ season: "2026", week: 1, playerId: "p1" }, db);
  migrateOverridesToVerdicts(db); // what the next startup does
  assert.deepEqual(
    db.prepare("SELECT player_id FROM player_verdicts").all().map((r) => ({ ...r })),
    [{ player_id: "p2" }],
  );
});
