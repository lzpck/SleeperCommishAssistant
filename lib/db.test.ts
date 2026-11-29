import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { migrateOverridesToVerdicts } from "./db";

test("migrateOverridesToVerdicts: agreeing rosters collapse to one verdict, disagreeing ones stay pending", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE flag_overrides (league_id TEXT, roster_id INTEGER, season TEXT, week INTEGER, player_id TEXT, decision TEXT, decided_at TEXT);
    CREATE TABLE player_verdicts (season TEXT NOT NULL, week INTEGER NOT NULL, player_id TEXT NOT NULL, decision TEXT NOT NULL, decided_at TEXT NOT NULL, PRIMARY KEY (season, week, player_id));
    INSERT INTO flag_overrides VALUES
      ('a', 1, '2026', 1, 'p1', 'clear', 't1'),
      ('b', 2, '2026', 1, 'p1', 'clear', 't2'),
      ('a', 1, '2026', 2, 'p2', 'clear', 't1'),
      ('b', 2, '2026', 2, 'p2', 'confirmed', 't2');
  `);
  migrateOverridesToVerdicts(db);
  migrateOverridesToVerdicts(db); // idempotent
  assert.deepEqual(
    db.prepare("SELECT week, player_id, decision, decided_at FROM player_verdicts").all().map((r) => ({ ...r })),
    [{ week: 1, player_id: "p1", decision: "clear", decided_at: "t2" }],
  );
});

test("migrateOverridesToVerdicts: no-op on a fresh database without the old table", () => {
  const db = new DatabaseSync(":memory:");
  migrateOverridesToVerdicts(db);
});
