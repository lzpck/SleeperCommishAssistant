import { getDb } from "./db";
import { getAllPlayers } from "./sleeper";
import { getConfigValue, setConfigValue } from "./config";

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

export function getPlayerName(playerId: string): string {
  const db = getDb();
  const row = db
    .prepare("SELECT full_name FROM players_static WHERE player_id = ?")
    .get(playerId) as { full_name: string | null } | undefined;
  return row?.full_name ?? playerId;
}
