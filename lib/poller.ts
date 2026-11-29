import { getDb } from "./db";
import { getAllPlayers, getNflState } from "./sleeper";
import { syncIfStale } from "./sync";

// Sleeper's /players/nfl payload is huge (thousands of players); polling it
// too often risks throttling. Injury statuses update a few times a day
// (practice/final reports), not minute-to-minute, so 2h keeps us well within
// what the confirmed-before-kickoff check in flags.ts needs.
const POLL_INTERVAL_MS = 2 * 60 * 60 * 1000;

declare global {
  var __commishPollerStarted: boolean | undefined;
}

// Sleeper stamps a player's metadata with "injury_override_<season_type>_<season>_<week>"
// keys whenever a commissioner/league override marked them Out in a prior
// week — evidence the injury predates today, regardless of which season/week
// the key names (Sleeper doesn't always clear stale ones). Used as a cold-start
// signal in lib/flags.ts when we have no pre-game snapshot to compare dates against.
function hasInjuryOverrideHistory(metadata: Record<string, string> | null): boolean {
  if (!metadata) return false;
  return Object.keys(metadata).some((key) => key.startsWith("injury_override_"));
}

async function pollPlayerStatuses(): Promise<void> {
  try {
    const [players, state] = await Promise.all([getAllPlayers(), getNflState()]);
    const db = getDb();
    const capturedAt = new Date().toISOString();
    const insert = db.prepare(
      `INSERT OR IGNORE INTO player_status_snapshots
         (player_id, season, week, status, captured_at, injury_notes, injury_body_part, news_updated, has_injury_override_history)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    db.exec("BEGIN");
    try {
      for (const player of Object.values(players)) {
        const status = player.injury_status;
        if (!status || !player.player_id) continue;
        insert.run(
          player.player_id,
          state.season,
          state.week,
          status,
          capturedAt,
          player.injury_notes,
          player.injury_body_part,
          player.news_updated,
          hasInjuryOverrideHistory(player.metadata) ? 1 : 0,
        );
      }
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    console.log(
      `[poller] snapshot capturado em ${capturedAt} (semana ${state.week})`,
    );
  } catch (err) {
    console.error("[poller] falha ao capturar snapshot de status", err);
  }

  // Keep lineups fresh while the server is up, so a weekend without opening
  // the dashboard doesn't leave stale starters behind.
  try {
    await syncIfStale();
  } catch (err) {
    console.error("[poller] falha ao sincronizar ligas", err);
  }
}

export function startPlayerStatusPoller(): void {
  if (globalThis.__commishPollerStarted) return;
  globalThis.__commishPollerStarted = true;

  void pollPlayerStatuses();
  setInterval(() => {
    void pollPlayerStatuses();
  }, POLL_INTERVAL_MS);

  console.log("[poller] iniciado (intervalo de 2 horas)");
}
