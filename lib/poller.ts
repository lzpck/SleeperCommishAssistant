import { getDb } from "./db";
import { getAllPlayers, getNflState } from "./sleeper";

// Sleeper's /players/nfl payload is huge (thousands of players); polling it
// too often risks throttling. Injury statuses update a few times a day
// (practice/final reports), not minute-to-minute, so 2h keeps us well within
// what the confirmed-before-kickoff check in flags.ts needs.
const POLL_INTERVAL_MS = 2 * 60 * 60 * 1000;

declare global {
  var __commishPollerStarted: boolean | undefined;
}

async function pollPlayerStatuses(): Promise<void> {
  try {
    const [players, state] = await Promise.all([getAllPlayers(), getNflState()]);
    const db = getDb();
    const capturedAt = new Date().toISOString();
    const insert = db.prepare(
      `INSERT OR IGNORE INTO player_status_snapshots (player_id, season, week, status, captured_at)
       VALUES (?, ?, ?, ?, ?)`,
    );
    db.exec("BEGIN");
    try {
      for (const player of Object.values(players)) {
        const status = player.injury_status;
        if (!status || !player.player_id) continue;
        insert.run(player.player_id, state.season, state.week, status, capturedAt);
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
