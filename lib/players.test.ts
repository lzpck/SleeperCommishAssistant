import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { resolveTeamAtWeek } from "./players";

function setup() {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE player_week_team (season TEXT, week INTEGER, player_id TEXT, team TEXT, PRIMARY KEY (season, week, player_id));
    INSERT INTO player_week_team VALUES
      ('2026', 5, 'cousins', 'LV'), ('2026', 6, 'cousins', 'LV'),
      ('2026', 6, 'other', 'DEN'),
      ('2026', 5, 'bye', 'MIN'), ('2026', 7, 'bye', 'MIN');
  `);
  return db;
}

test("traded player: uses the team he played for that week, not the current one", () => {
  assert.equal(resolveTeamAtWeek(setup(), "2026", "cousins", 6, "MIN"), "LV");
});

test("week loaded but no row (bye): carries his latest earlier team", () => {
  // week 6 is loaded (other player has a row); 'bye' has none in it
  assert.equal(resolveTeamAtWeek(setup(), "2026", "bye", 6, "ATL"), "MIN");
});

test("week not cached yet: falls back to the current team", () => {
  assert.equal(resolveTeamAtWeek(setup(), "2026", "cousins", 9, "MIN"), "MIN");
});

test("no earlier row at all: falls back to the current team", () => {
  assert.equal(resolveTeamAtWeek(setup(), "2026", "rookie", 6, "SF"), "SF");
});
