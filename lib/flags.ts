import { getDb } from "./db";
import { getByeWeek } from "./byeWeeks";
import { getPlayerTeam } from "./players";
import { getTeamGameDate } from "./schedule";
import type { FlagLevel, ManagerFlag } from "./types";

const INACTIVE_STATIC_WEEKS = 3;
const SUSPICIOUS_STATIC_WEEKS = 2;
const RECENT_TRANSACTION_WINDOW = INACTIVE_STATIC_WEEKS;

const INACTIVE_STATUSES = ["Out", "NA"];

export function hasEmptySlot(starters: string[]): boolean {
  return starters.some((id) => id === "0");
}

/**
 * A starter is only a confirmed mistake if he was already Out/NA in a
 * snapshot captured BEFORE his team's game day. A same-day (or later)
 * snapshot is ambiguous — he may have gotten hurt during the game itself —
 * so it's deliberately not counted (false negatives preferred over
 * accusing a manager of something that wasn't their fault).
 *
 * Dates are compared as plain UTC calendar days (captured_at's date vs.
 * Sleeper's schedule date, which has no time-of-day at all — see
 * lib/schedule.ts). Since every US time zone sits behind UTC, this can only
 * push a truly-before-kickoff snapshot into looking "same day" (one more
 * false negative) — never the reverse — so it can't turn an ambiguous/
 * post-kickoff snapshot into a false "confirmed" mistake.
 */
export function wasConfirmedInactiveBeforeGame(
  snapshots: { status: string; captured_at: string }[],
  gameDate: string | null,
): boolean {
  if (!gameDate) return false;
  return snapshots.some(
    (s) => INACTIVE_STATUSES.includes(s.status) && s.captured_at.slice(0, 10) < gameDate,
  );
}

type ManagerRow = {
  roster_id: number;
  owner_id: string | null;
  display_name: string;
  team_name: string;
  avatar: string | null;
};

type LineupRow = {
  week: number;
  starters: string;
};

type TransactionRow = {
  week: number;
  roster_ids: string;
};

function sortedStarters(json: string): string {
  const arr = JSON.parse(json) as string[];
  return [...arr].sort().join(",");
}

function computeConsecutiveStaticWeeks(lineups: LineupRow[]): number {
  if (lineups.length < 2) return 0;
  let count = 0;
  for (let i = lineups.length - 1; i > 0; i--) {
    const current = sortedStarters(lineups[i].starters);
    const previous = sortedStarters(lineups[i - 1].starters);
    if (current !== "" && current === previous) {
      count++;
    } else {
      break;
    }
  }
  return count;
}

export async function computeLeagueFlags(
  leagueId: string,
  season: string,
): Promise<ManagerFlag[]> {
  const db = getDb();

  const managers = db
    .prepare(
      `SELECT roster_id, owner_id, display_name, team_name, avatar
       FROM managers WHERE league_id = ? ORDER BY team_name`,
    )
    .all(leagueId) as ManagerRow[];

  const results: ManagerFlag[] = [];

  for (const manager of managers) {
    const lineups = db
      .prepare(
        `SELECT week, starters FROM weekly_lineups
         WHERE league_id = ? AND roster_id = ? AND starters != '[]'
         ORDER BY week ASC`,
      )
      .all(leagueId, manager.roster_id) as LineupRow[];

    const allTransactions = db
      .prepare(`SELECT week, roster_ids FROM transactions WHERE league_id = ?`)
      .all(leagueId) as TransactionRow[];

    const managerTransactions = allTransactions.filter((tx) =>
      (JSON.parse(tx.roster_ids) as number[]).includes(manager.roster_id),
    );

    const latestWeek = lineups.length ? lineups[lineups.length - 1].week : 0;
    const transactionsInWindow = managerTransactions.filter(
      (tx) => tx.week > latestWeek - RECENT_TRANSACTION_WINDOW,
    ).length;

    const consecutiveStaticWeeks = computeConsecutiveStaticWeeks(lineups);

    const byeStarterWeeks: number[] = [];
    for (const lineup of lineups) {
      const starters = JSON.parse(lineup.starters) as string[];
      const hasBye = starters.some((playerId) => {
        if (!playerId || playerId === "0") return false;
        const team = getPlayerTeam(playerId);
        const bye = getByeWeek(team);
        return bye !== null && bye === lineup.week;
      });
      if (hasBye) byeStarterWeeks.push(lineup.week);
    }

    const inactiveStarterWeeks: number[] = [];
    const emptyStarterWeeks: number[] = [];
    for (const lineup of lineups) {
      const allStarters = JSON.parse(lineup.starters) as string[];
      if (hasEmptySlot(allStarters)) emptyStarterWeeks.push(lineup.week);

      const starters = allStarters.filter((id) => id && id !== "0");
      if (starters.length === 0) continue;
      const placeholders = starters.map(() => "?").join(",");
      const snapshotRows = db
        .prepare(
          `SELECT player_id, status, captured_at FROM player_status_snapshots
           WHERE season = ? AND week = ? AND status IN ('Out', 'NA')
           AND player_id IN (${placeholders})`,
        )
        .all(season, lineup.week, ...starters) as {
        player_id: string;
        status: string;
        captured_at: string;
      }[];

      const snapshotsByPlayer = new Map<
        string,
        { status: string; captured_at: string }[]
      >();
      for (const row of snapshotRows) {
        const list = snapshotsByPlayer.get(row.player_id) ?? [];
        list.push({ status: row.status, captured_at: row.captured_at });
        snapshotsByPlayer.set(row.player_id, list);
      }

      let confirmed = false;
      for (const [playerId, snapshots] of snapshotsByPlayer) {
        const team = getPlayerTeam(playerId);
        const gameDate = await getTeamGameDate(season, lineup.week, team);
        if (wasConfirmedInactiveBeforeGame(snapshots, gameDate)) {
          confirmed = true;
          break;
        }
      }
      if (confirmed) inactiveStarterWeeks.push(lineup.week);
    }

    const reasons: string[] = [];
    let level: FlagLevel = "ok";

    if (
      consecutiveStaticWeeks >= INACTIVE_STATIC_WEEKS &&
      transactionsInWindow === 0
    ) {
      level = "inactive";
      reasons.push(
        `Lineup sem alterações e nenhuma transação nas últimas ${consecutiveStaticWeeks} semanas.`,
      );
    }

    if (byeStarterWeeks.length > 0) {
      if (level === "ok") level = "suspicious";
      reasons.push(
        `Escalou jogador em bye nas semanas: ${byeStarterWeeks.join(", ")}.`,
      );
    }

    if (inactiveStarterWeeks.length > 0) {
      if (level === "ok") level = "suspicious";
      reasons.push(
        `Escalou jogador inativo (OUT/NA) nas semanas: ${inactiveStarterWeeks.join(", ")}.`,
      );
    }

    if (emptyStarterWeeks.length > 0) {
      if (level === "ok") level = "suspicious";
      reasons.push(
        `Deixou posição titular vazia nas semanas: ${emptyStarterWeeks.join(", ")}.`,
      );
    }

    if (
      level === "ok" &&
      consecutiveStaticWeeks >= SUSPICIOUS_STATIC_WEEKS &&
      transactionsInWindow === 0
    ) {
      level = "suspicious";
      reasons.push(
        `Lineup parado e sem transações nas últimas ${consecutiveStaticWeeks} semanas.`,
      );
    }

    if (reasons.length === 0) {
      reasons.push("Nenhum sinal de baixo engajamento detectado.");
    }

    results.push({
      leagueId,
      rosterId: manager.roster_id,
      ownerId: manager.owner_id,
      displayName: manager.display_name,
      teamName: manager.team_name,
      avatar: manager.avatar,
      level,
      reasons,
      weeksTracked: lineups.length,
      consecutiveStaticWeeks,
      transactionsTotal: managerTransactions.length,
      byeStarterWeeks,
      inactiveStarterWeeks,
      emptyStarterWeeks,
    });
  }

  const rank: Record<FlagLevel, number> = { inactive: 0, suspicious: 1, ok: 2 };
  results.sort((a, b) => rank[a.level] - rank[b.level]);

  return results;
}
