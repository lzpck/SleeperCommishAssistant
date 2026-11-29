import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "commish.sqlite");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leagues (
  league_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  season TEXT NOT NULL,
  total_rosters INTEGER NOT NULL,
  avatar TEXT,
  tracking_started_at TEXT NOT NULL,
  last_synced_at TEXT
);

CREATE TABLE IF NOT EXISTS managers (
  league_id TEXT NOT NULL,
  roster_id INTEGER NOT NULL,
  owner_id TEXT,
  username TEXT,
  display_name TEXT,
  avatar TEXT,
  team_name TEXT,
  PRIMARY KEY (league_id, roster_id)
);

CREATE TABLE IF NOT EXISTS weekly_lineups (
  league_id TEXT NOT NULL,
  roster_id INTEGER NOT NULL,
  week INTEGER NOT NULL,
  starters TEXT NOT NULL,
  points REAL,
  PRIMARY KEY (league_id, roster_id, week)
);

CREATE TABLE IF NOT EXISTS transactions (
  league_id TEXT NOT NULL,
  transaction_id TEXT NOT NULL,
  week INTEGER NOT NULL,
  type TEXT NOT NULL,
  roster_ids TEXT NOT NULL,
  status TEXT,
  created INTEGER,
  PRIMARY KEY (league_id, transaction_id)
);

CREATE TABLE IF NOT EXISTS players_static (
  player_id TEXT PRIMARY KEY,
  full_name TEXT,
  position TEXT,
  team TEXT,
  updated_at TEXT NOT NULL
);

-- Team a player was on in a finished week (players_static only holds the current team).
CREATE TABLE IF NOT EXISTS player_week_team (
  season TEXT NOT NULL,
  week INTEGER NOT NULL,
  player_id TEXT NOT NULL,
  team TEXT NOT NULL,
  PRIMARY KEY (season, week, player_id)
);

CREATE TABLE IF NOT EXISTS player_status_snapshots (
  player_id TEXT NOT NULL,
  season TEXT NOT NULL,
  week INTEGER NOT NULL,
  status TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  PRIMARY KEY (player_id, season, week, captured_at)
);

CREATE TABLE IF NOT EXISTS flag_overrides (
  league_id TEXT NOT NULL,
  roster_id INTEGER NOT NULL,
  season TEXT NOT NULL,
  week INTEGER NOT NULL,
  player_id TEXT NOT NULL,
  decision TEXT NOT NULL,
  decided_at TEXT NOT NULL,
  PRIMARY KEY (league_id, roster_id, season, week, player_id)
);

CREATE TABLE IF NOT EXISTS player_verdicts (
  season TEXT NOT NULL,
  week INTEGER NOT NULL,
  player_id TEXT NOT NULL,
  decision TEXT NOT NULL,
  decided_at TEXT NOT NULL,
  PRIMARY KEY (season, week, player_id)
);
`;

// These tables predate these columns; existing databases need them added in
// place rather than recreated (SQLite has no "ADD COLUMN IF NOT EXISTS", so
// check PRAGMA table_info first). Returns whether any column was added.
const ADDED_COLUMNS: Record<string, [string, string][]> = {
  player_status_snapshots: [
    ["injury_notes", "TEXT"],
    ["injury_body_part", "TEXT"],
    ["news_updated", "INTEGER"],
    ["has_injury_override_history", "INTEGER"],
  ],
  // NULL = unknown until the next sync; tracked is the user's manual override.
  leagues: [
    ["is_commissioner", "INTEGER"],
    ["tracked", "INTEGER"],
  ],
  managers: [
    ["wins", "INTEGER"],
    ["losses", "INTEGER"],
    ["ties", "INTEGER"],
    ["fpts", "REAL"],
    ["players", "TEXT"],
  ],
};

function addMissingColumns(db: DatabaseSync, table: string): boolean {
  const existing = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  const existingNames = new Set(existing.map((c) => c.name));
  let added = false;
  for (const [name, definition] of ADDED_COLUMNS[table]) {
    if (!existingNames.has(name)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
      added = true;
    }
  }
  return added;
}

/**
 * Verdicts used to be per (league, roster, week, player); they are now one per
 * (season, week, player). A group whose rosters disagree is dropped on purpose
 * so it comes back as pending for a single fresh decision. Idempotent.
 */
export function migrateOverridesToVerdicts(db: DatabaseSync): void {
  const hasOld = db
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'flag_overrides'")
    .get();
  if (!hasOld) return;
  db.exec(
    `INSERT OR IGNORE INTO player_verdicts (season, week, player_id, decision, decided_at)
     SELECT season, week, player_id, MIN(decision), MAX(decided_at)
     FROM flag_overrides GROUP BY season, week, player_id
     HAVING COUNT(DISTINCT decision) = 1`,
  );
}

declare global {
  var __commishDb: DatabaseSync | undefined;
}

function createConnection(): DatabaseSync {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(SCHEMA);
  addMissingColumns(db, "player_status_snapshots");
  // The first sync after this upgrade must run now to learn which leagues are yours and fill record/roster.
  if ([addMissingColumns(db, "leagues"), addMissingColumns(db, "managers")].some(Boolean)) {
    db.exec("DELETE FROM config WHERE key = 'last_sync_at'");
  }
  migrateOverridesToVerdicts(db);
  return db;
}

export function getDb(): DatabaseSync {
  if (!globalThis.__commishDb) {
    globalThis.__commishDb = createConnection();
  }
  return globalThis.__commishDb;
}
