import { test } from "node:test";
import assert from "node:assert/strict";
import { findGameDateForTeam } from "./schedule";
import type { SleeperScheduleGame } from "./types";

const games: SleeperScheduleGame[] = [
  { game_id: "1", week: 1, date: "2025-09-07", home: "ATL", away: "TB", status: "complete" },
  { game_id: "2", week: 1, date: "2025-09-08", home: "CHI", away: "MIN", status: "complete" },
  { game_id: "3", week: 2, date: "2025-09-14", home: "ATL", away: "MIN", status: "complete" },
];

test("finds the game date when the team is the home team", () => {
  assert.equal(findGameDateForTeam(games, 1, "ATL"), "2025-09-07");
});

test("finds the game date when the team is the away team", () => {
  assert.equal(findGameDateForTeam(games, 1, "TB"), "2025-09-07");
});

test("returns null when the team has no game that week", () => {
  assert.equal(findGameDateForTeam(games, 1, "SEA"), null);
});

test("returns null when the team is null", () => {
  assert.equal(findGameDateForTeam(games, 1, null), null);
});

test("only matches the requested week", () => {
  assert.equal(findGameDateForTeam(games, 2, "ATL"), "2025-09-14");
});
