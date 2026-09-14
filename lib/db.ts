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
`;

// player_status_snapshots predates these columns; existing databases need
// them added in place rather than recreated (SQLite has no
// "ADD COLUMN IF NOT EXISTS", so check PRAGMA table_info first).
const SNAPSHOT_COLUMNS: [string, string][] = [
  ["injury_notes", "TEXT"],
  ["injury_body_part", "TEXT"],
  ["news_updated", "INTEGER"],
  ["has_injury_override_history", "INTEGER"],
];

function migrateSnapshotColumns(db: DatabaseSync): void {
  const existing = db
    .prepare("PRAGMA table_info(player_status_snapshots)")
    .all() as { name: string }[];
  const existingNames = new Set(existing.map((c) => c.name));
  for (const [name, definition] of SNAPSHOT_COLUMNS) {
    if (!existingNames.has(name)) {
      db.exec(`ALTER TABLE player_status_snapshots ADD COLUMN ${name} ${definition}`);
    }
  }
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
  migrateSnapshotColumns(db);
  return db;
}

export function getDb(): DatabaseSync {
  if (!globalThis.__commishDb) {
    globalThis.__commishDb = createConnection();
  }
  return globalThis.__commishDb;
}
