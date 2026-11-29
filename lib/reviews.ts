import { getDb } from "./db";
import { computeLeagueFlags } from "./flags";
import { trackedSql } from "./leagues";
import { getPlayerName } from "./players";
import type { InactiveVerdict, ReviewGroup, ReviewQueue } from "./types";

type Affected = ReviewGroup["affected"][number];

/** Every Out/NA starter-week across followed leagues, grouped by player so one call settles all teams. */
export async function getReviewQueue(): Promise<ReviewQueue> {
  const db = getDb();
  const leagues = db
    .prepare(`SELECT league_id, name, season FROM leagues WHERE ${trackedSql()} ORDER BY name`)
    .all() as { league_id: string; name: string; season: string }[];

  const groups = new Map<string, ReviewGroup>();
  const keyOf = (season: string, week: number, playerId: string) =>
    `${season}:${week}:${playerId}`;

  for (const league of leagues) {
    for (const manager of await computeLeagueFlags(league.league_id, league.season)) {
      for (const r of manager.reviewStarters) {
        const key = keyOf(league.season, r.week, r.playerId);
        const group = groups.get(key) ?? {
          season: league.season,
          week: r.week,
          playerId: r.playerId,
          playerName: r.playerName,
          verdict: r.verdict,
          source: "auto" as const,
          hint: r.hint,
          evidence: r.evidence ?? null,
          decidedAt: null,
          affected: [],
        };
        group.affected.push({
          leagueId: league.league_id,
          leagueName: league.name,
          rosterId: manager.rosterId,
          teamName: manager.teamName,
        });
        groups.set(key, group);
      }
    }
  }

  const verdicts = db
    .prepare("SELECT season, week, player_id, decision, decided_at FROM player_verdicts")
    .all() as { season: string; week: number; player_id: string; decision: InactiveVerdict; decided_at: string }[];
  const lineupOwners = db.prepare(
    `SELECT l.league_id AS leagueId, lg.name AS leagueName, l.roster_id AS rosterId, m.team_name AS teamName
     FROM weekly_lineups l
     JOIN leagues lg ON lg.league_id = l.league_id
     JOIN managers m ON m.league_id = l.league_id AND m.roster_id = l.roster_id
     WHERE l.week = ? AND lg.season = ? AND l.starters LIKE ? AND ${trackedSql("lg.")}`,
  );

  for (const v of verdicts) {
    const key = keyOf(v.season, v.week, v.player_id);
    const group = groups.get(key);
    if (group) {
      group.source = "manual";
      group.decidedAt = v.decided_at;
      continue;
    }
    // A "clear" verdict hides the starter from flags, so find who started him directly.
    const affected = lineupOwners.all(v.week, v.season, `%"${v.player_id}"%`) as Affected[];
    if (affected.length === 0) continue;
    groups.set(key, {
      season: v.season,
      week: v.week,
      playerId: v.player_id,
      playerName: getPlayerName(v.player_id),
      verdict: v.decision as ReviewGroup["verdict"],
      source: "manual",
      hint: null,
      evidence: null,
      decidedAt: v.decided_at,
      affected,
    });
  }

  const all = [...groups.values()].sort(
    (a, b) => b.affected.length - a.affected.length || b.week - a.week,
  );
  return {
    pending: all.filter((g) => g.verdict === "needs_review"),
    decided: all.filter((g) => g.verdict !== "needs_review"),
  };
}
