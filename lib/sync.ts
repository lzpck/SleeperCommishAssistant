import { getDb } from "./db";
import { getConfigValue, setConfigValue } from "./config";
import { ensurePlayersCache } from "./players";
import {
  getLeagueMatchups,
  getLeagueRosters,
  getLeagueTransactions,
  getLeagueUsers,
  getNflState,
  getUserByUsername,
  getUserLeagues,
} from "./sleeper";

export type SyncResult = {
  season: string;
  currentWeek: number;
  leaguesSynced: number;
};

export async function syncAll(): Promise<SyncResult> {
  const username = getConfigValue("sleeper_username");
  if (!username) {
    throw new Error("Nenhum username do Sleeper configurado.");
  }

  const user = await getUserByUsername(username);
  setConfigValue("sleeper_user_id", user.user_id);

  const state = await getNflState();
  const season = state.season;
  const currentWeek = Math.max(1, state.week || 1);

  const leagues = await getUserLeagues(user.user_id, season);
  const db = getDb();
  const now = new Date().toISOString();

  await ensurePlayersCache();

  for (const league of leagues) {
    const existing = db
      .prepare("SELECT tracking_started_at FROM leagues WHERE league_id = ?")
      .get(league.league_id) as { tracking_started_at: string } | undefined;
    const trackingStartedAt = existing?.tracking_started_at ?? now;

    db.prepare(
      `INSERT INTO leagues (league_id, name, season, total_rosters, avatar, tracking_started_at, last_synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(league_id) DO UPDATE SET
         name = excluded.name,
         season = excluded.season,
         total_rosters = excluded.total_rosters,
         avatar = excluded.avatar,
         last_synced_at = excluded.last_synced_at`,
    ).run(
      league.league_id,
      league.name,
      league.season,
      league.total_rosters,
      league.avatar,
      trackingStartedAt,
      now,
    );

    const [leagueUsers, rosters] = await Promise.all([
      getLeagueUsers(league.league_id),
      getLeagueRosters(league.league_id),
    ]);
    const usersById = new Map(leagueUsers.map((u) => [u.user_id, u]));

    const upsertManager = db.prepare(
      `INSERT INTO managers (league_id, roster_id, owner_id, username, display_name, avatar, team_name)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(league_id, roster_id) DO UPDATE SET
         owner_id = excluded.owner_id,
         username = excluded.username,
         display_name = excluded.display_name,
         avatar = excluded.avatar,
         team_name = excluded.team_name`,
    );

    for (const roster of rosters) {
      const owner = roster.owner_id ? usersById.get(roster.owner_id) : undefined;
      const teamName =
        owner?.metadata?.team_name || owner?.display_name || "Sem nome";
      upsertManager.run(
        league.league_id,
        roster.roster_id,
        roster.owner_id,
        owner?.username ?? null,
        owner?.display_name ?? "Desconhecido",
        owner?.avatar ?? null,
        teamName,
      );
    }

    const upsertLineup = db.prepare(
      `INSERT INTO weekly_lineups (league_id, roster_id, week, starters, points)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(league_id, roster_id, week) DO UPDATE SET
         starters = excluded.starters,
         points = excluded.points`,
    );
    const upsertTransaction = db.prepare(
      `INSERT INTO transactions (league_id, transaction_id, week, type, roster_ids, status, created)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(league_id, transaction_id) DO UPDATE SET
         status = excluded.status`,
    );

    for (let week = 1; week <= currentWeek; week++) {
      const [matchups, transactions] = await Promise.all([
        getLeagueMatchups(league.league_id, week),
        getLeagueTransactions(league.league_id, week),
      ]);

      for (const matchup of matchups) {
        upsertLineup.run(
          league.league_id,
          matchup.roster_id,
          week,
          JSON.stringify(matchup.starters ?? []),
          matchup.points ?? null,
        );
      }

      for (const tx of transactions) {
        if (tx.status !== "complete") continue;
        upsertTransaction.run(
          league.league_id,
          tx.transaction_id,
          week,
          tx.type,
          JSON.stringify(tx.roster_ids ?? []),
          tx.status,
          tx.created,
        );
      }
    }
  }

  return { season, currentWeek, leaguesSynced: leagues.length };
}
