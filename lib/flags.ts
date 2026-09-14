import { getDb } from "./db";
import { getByeWeek } from "./byeWeeks";
import { getPlayerName, getPlayerTeam } from "./players";
import { getTeamGameDate } from "./schedule";
import type { FlagLevel, InactiveVerdict, ManagerFlag, PendingReviewStarter } from "./types";

const INACTIVE_STATIC_WEEKS = 3;
const SUSPICIOUS_STATIC_WEEKS = 2;
const RECENT_TRANSACTION_WINDOW = INACTIVE_STATIC_WEEKS;

const INACTIVE_STATUSES = ["Out", "NA"];

export function hasEmptySlot(starters: string[]): boolean {
  return starters.some((id) => id === "0");
}

export type StatusSnapshot = {
  status: string;
  captured_at: string;
  injury_notes: string | null;
  has_injury_override_history: boolean;
};

/**
 * A best-effort proxy for "this Out/NA was already known before today",
 * used only when the snapshot timeline itself can't settle the question
 * (see classifyInactiveStarter). injury_notes being set, or a prior
 * injury_override key surviving in Sleeper's player metadata, means the
 * league already had a documented injury on file — not something that
 * just happened. Its absence doesn't prove the opposite, which is why
 * callers treat "no signal" as "needs_review", not "clear".
 */
export function hasKnownPriorInjurySignal(snapshots: StatusSnapshot[]): boolean {
  return snapshots.some(
    (s) =>
      INACTIVE_STATUSES.includes(s.status) &&
      (s.injury_notes !== null || s.has_injury_override_history),
  );
}

/**
 * Classifies a starter's Out/NA snapshots against their game day:
 *
 * - "clear": never Out/NA, or only went Out/NA after we'd already seen them
 *   healthy pre-game — same-day/post-game status changes are exactly what a
 *   mid-game injury looks like, so this is deliberately not treated as proof
 *   either way (see "needs_review" below, since b15a517/Q4 this is no
 *   longer silently cleared).
 * - "confirmed": we saw an Out/NA snapshot dated before game day (real
 *   pre-game visibility), or — when we have none at all — Sleeper's own
 *   data shows a documented prior injury (hasKnownPriorInjurySignal).
 * - "needs_review": the data can't settle it either way. This covers two
 *   distinct blind spots: (1) we had pre-game visibility but the Out/NA
 *   only appeared same-day-or-later, and (2) true cold start — no snapshot
 *   predates game day at all (schedule lookup failed, or tracking only
 *   started after the game) — with no injury signal to fall back on.
 *   A commissioner resolves these manually (see flag_overrides in lib/db.ts).
 *
 * Dates are compared as plain UTC calendar days (captured_at's date vs.
 * Sleeper's schedule date, which has no time-of-day at all — see
 * lib/schedule.ts).
 */
export function classifyInactiveStarter(
  snapshots: StatusSnapshot[],
  gameDate: string | null,
): InactiveVerdict {
  const wasEverInactive = snapshots.some((s) => INACTIVE_STATUSES.includes(s.status));
  if (!wasEverInactive) return "clear";

  if (gameDate) {
    const hadPreGameVisibility = snapshots.some((s) => s.captured_at.slice(0, 10) < gameDate);
    if (hadPreGameVisibility) {
      const confirmedPreGame = snapshots.some(
        (s) => INACTIVE_STATUSES.includes(s.status) && s.captured_at.slice(0, 10) < gameDate,
      );
      return confirmedPreGame ? "confirmed" : "needs_review";
    }
  }

  return hasKnownPriorInjurySignal(snapshots) ? "confirmed" : "needs_review";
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

    const overrideRows = db
      .prepare(
        `SELECT week, player_id, decision FROM flag_overrides
         WHERE league_id = ? AND roster_id = ? AND season = ?`,
      )
      .all(leagueId, manager.roster_id, season) as {
      week: number;
      player_id: string;
      decision: InactiveVerdict;
    }[];
    const overrides = new Map(
      overrideRows.map((row) => [`${row.week}:${row.player_id}`, row.decision]),
    );

    const inactiveStarterWeeks: number[] = [];
    const pendingReviewStarters: PendingReviewStarter[] = [];
    const emptyStarterWeeks: number[] = [];
    for (const lineup of lineups) {
      const allStarters = JSON.parse(lineup.starters) as string[];
      if (hasEmptySlot(allStarters)) emptyStarterWeeks.push(lineup.week);

      const starters = allStarters.filter((id) => id && id !== "0");
      if (starters.length === 0) continue;
      const placeholders = starters.map(() => "?").join(",");
      const snapshotRows = db
        .prepare(
          `SELECT player_id, status, captured_at, injury_notes, has_injury_override_history
           FROM player_status_snapshots
           WHERE season = ? AND week = ?
           AND player_id IN (${placeholders})`,
        )
        .all(season, lineup.week, ...starters) as {
        player_id: string;
        status: string;
        captured_at: string;
        injury_notes: string | null;
        has_injury_override_history: number | null;
      }[];

      const snapshotsByPlayer = new Map<string, StatusSnapshot[]>();
      for (const row of snapshotRows) {
        const list = snapshotsByPlayer.get(row.player_id) ?? [];
        list.push({
          status: row.status,
          captured_at: row.captured_at,
          injury_notes: row.injury_notes,
          has_injury_override_history: row.has_injury_override_history === 1,
        });
        snapshotsByPlayer.set(row.player_id, list);
      }

      let weekConfirmed = false;
      for (const [playerId, snapshots] of snapshotsByPlayer) {
        const override = overrides.get(`${lineup.week}:${playerId}`);
        let verdict = override;
        if (!verdict) {
          const team = getPlayerTeam(playerId);
          const gameDate = await getTeamGameDate(season, lineup.week, team);
          verdict = classifyInactiveStarter(snapshots, gameDate);
        }

        if (verdict === "confirmed") weekConfirmed = true;
        if (verdict === "needs_review") {
          pendingReviewStarters.push({
            week: lineup.week,
            playerId,
            playerName: getPlayerName(playerId),
          });
        }
      }
      if (weekConfirmed) inactiveStarterWeeks.push(lineup.week);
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

    if (pendingReviewStarters.length > 0) {
      if (level === "ok") level = "suspicious";
      const players = pendingReviewStarters
        .map((p) => `${p.playerName} (semana ${p.week})`)
        .join(", ");
      reasons.push(
        `Possível jogador inativo sem confirmação — revisão manual pendente: ${players}.`,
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
      pendingReviewStarters,
      emptyStarterWeeks,
    });
  }

  const rank: Record<FlagLevel, number> = { inactive: 0, suspicious: 1, ok: 2 };
  results.sort((a, b) => rank[a.level] - rank[b.level]);

  return results;
}

/**
 * Records the commissioner's manual call on a "needs_review" starter,
 * permanently overriding whatever classifyInactiveStarter computes for that
 * exact (league, roster, season, week, player) from then on.
 */
export function setFlagOverride(params: {
  leagueId: string;
  rosterId: number;
  season: string;
  week: number;
  playerId: string;
  decision: Extract<InactiveVerdict, "confirmed" | "clear">;
}): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO flag_overrides (league_id, roster_id, season, week, player_id, decision, decided_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(league_id, roster_id, season, week, player_id) DO UPDATE SET
       decision = excluded.decision,
       decided_at = excluded.decided_at`,
  ).run(
    params.leagueId,
    params.rosterId,
    params.season,
    params.week,
    params.playerId,
    params.decision,
    new Date().toISOString(),
  );
}
