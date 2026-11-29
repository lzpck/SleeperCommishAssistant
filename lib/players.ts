import { getDb } from "./db";
import type { DatabaseSync } from "node:sqlite";
import { getAllPlayers, getWeekPlayerTeams } from "./sleeper";
import { getConfigValue, setConfigValue } from "./config";
import type { RosterPlayer } from "./types";

const PLAYERS_CACHE_KEY = "players_cache_updated_at";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export async function ensurePlayersCache(): Promise<void> {
  const lastUpdated = getConfigValue(PLAYERS_CACHE_KEY);
  if (lastUpdated && Date.now() - Number(lastUpdated) < MAX_AGE_MS) {
    return;
  }
  await refreshPlayersCache();
}

export async function refreshPlayersCache(): Promise<void> {
  const players = await getAllPlayers();
  const db = getDb();
  const now = new Date().toISOString();
  const insert = db.prepare(
    `INSERT INTO players_static (player_id, full_name, position, team, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(player_id) DO UPDATE SET
       full_name = excluded.full_name,
       position = excluded.position,
       team = excluded.team,
       updated_at = excluded.updated_at`,
  );
  db.exec("BEGIN");
  try {
    for (const player of Object.values(players)) {
      if (!player.player_id) continue;
      insert.run(
        player.player_id,
        player.full_name ??
          ([player.first_name, player.last_name].filter(Boolean).join(" ") ||
            null),
        player.position,
        player.team,
        now,
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  setConfigValue(PLAYERS_CACHE_KEY, String(Date.now()));
}

export function getPlayerTeam(playerId: string): string | null {
  const db = getDb();
  const row = db
    .prepare("SELECT team FROM players_static WHERE player_id = ?")
    .get(playerId) as { team: string | null } | undefined;
  return row?.team ?? null;
}

/**
 * Team the player was on in `week`. Players_static only has the current team, which
 * is wrong for anyone traded since (e.g. a bye check against his new team's bye).
 * Uses the cached finished-week data; a week with no row for him (his team was on
 * bye) takes his latest earlier team; an uncached week takes the current team.
 */
export function resolveTeamAtWeek(
  db: DatabaseSync,
  season: string,
  playerId: string,
  week: number,
  currentTeam: string | null,
): string | null {
  const weekLoaded = db
    .prepare("SELECT 1 FROM player_week_team WHERE season = ? AND week = ? LIMIT 1")
    .get(season, week);
  if (!weekLoaded) return currentTeam;
  const row = db
    .prepare(
      `SELECT team FROM player_week_team
       WHERE season = ? AND player_id = ? AND week <= ?
       ORDER BY week DESC LIMIT 1`,
    )
    .get(season, playerId, week) as { team: string } | undefined;
  return row?.team ?? currentTeam;
}

export function getPlayerTeamAtWeek(season: string, playerId: string, week: number): string | null {
  return resolveTeamAtWeek(getDb(), season, playerId, week, getPlayerTeam(playerId));
}

/** Caches the per-week team for every finished week not cached yet; one failed week is retried next sync. */
export async function ensureWeekTeams(season: string, currentWeek: number): Promise<void> {
  const db = getDb();
  const loaded = db.prepare("SELECT 1 FROM player_week_team WHERE season = ? AND week = ? LIMIT 1");
  const insert = db.prepare(
    "INSERT OR IGNORE INTO player_week_team (season, week, player_id, team) VALUES (?, ?, ?, ?)",
  );
  for (let week = 1; week < currentWeek; week++) {
    if (loaded.get(season, week)) continue;
    try {
      const rows = await getWeekPlayerTeams(season, week);
      db.exec("BEGIN");
      try {
        for (const r of rows) if (r.player_id && r.team) insert.run(season, week, r.player_id, r.team);
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    } catch (err) {
      console.error(`[players] falha ao buscar times da semana ${week}`, err);
    }
  }
}

export function getPlayerName(playerId: string): string {
  const db = getDb();
  const row = db
    .prepare("SELECT full_name FROM players_static WHERE player_id = ?")
    .get(playerId) as { full_name: string | null } | undefined;
  return row?.full_name ?? playerId;
}

export function getRosterPlayers(playerIds: string[]): RosterPlayer[] {
  if (playerIds.length === 0) return [];
  const rows = getDb()
    .prepare(
      `SELECT player_id, full_name, position, team FROM players_static
       WHERE player_id IN (${playerIds.map(() => "?").join(",")})`,
    )
    .all(...playerIds) as { player_id: string; full_name: string | null; position: string | null; team: string | null }[];
  return rows
    .map((r) => ({ playerId: r.player_id, name: r.full_name ?? r.player_id, position: r.position, team: r.team }))
    .sort((a, b) => (a.position ?? "").localeCompare(b.position ?? "") || a.name.localeCompare(b.name));
}
