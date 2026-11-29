import type { DatabaseSync } from "node:sqlite";
import { getDb } from "./db";
import { getJudgedBeforeWeek } from "./config";
import { getByeWeek } from "./byeWeeks";
import { getPlayerName, getPlayerTeamAtWeek } from "./players";
import { getTeamGameDate } from "./schedule";
import { INACTIVE_STATIC_WEEKS, SUSPICIOUS_STATIC_WEEKS } from "./thresholds";
import type { FlagLevel, InactiveStarterReview, InactiveVerdict, ManagerFlag, ReviewEvidence } from "./types";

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
 * A human-facing hint for the review queue, not a classification signal:
 * injury_notes being set, or a prior injury_override key surviving in
 * Sleeper's player metadata, might mean the injury was already documented
 * before today — or it might just be Sleeper filling in the notes for an
 * injury that happened today. Nothing here is dated precisely enough to
 * tell those apart (see classifyInactiveStarter's cold-start case), so a
 * commissioner reads this as context, not as proof.
 */
export function describeInjurySignal(snapshots: StatusSnapshot[]): string | null {
  const withNotes = snapshots.find(
    (s) => INACTIVE_STATUSES.includes(s.status) && s.injury_notes !== null,
  );
  if (withNotes) return `Sleeper registra nota de lesão: "${withNotes.injury_notes}".`;

  const withOverrideHistory = snapshots.some(
    (s) => INACTIVE_STATUSES.includes(s.status) && s.has_injury_override_history,
  );
  if (withOverrideHistory) {
    return "Sleeper indica histórico de override de lesão em semana anterior.";
  }

  return null;
}

/**
 * Classifies a starter's Out/NA snapshots against their game day:
 *
 * - "clear": never Out/NA, or only went Out/NA after we'd already seen them
 *   healthy pre-game — same-day/post-game status changes are exactly what a
 *   mid-game injury looks like, so this is deliberately not treated as proof
 *   either way (see "needs_review" below, since b15a517/Q4 this is no
 *   longer silently cleared).
 * - "confirmed": we saw an Out/NA snapshot dated before game day — real
 *   pre-game visibility, the only evidence strong enough to auto-confirm.
 * - "needs_review": the data can't settle it either way. This covers two
 *   distinct blind spots: (1) we had pre-game visibility but the Out/NA
 *   only appeared same-day-or-later, and (2) true cold start — no snapshot
 *   predates game day at all (schedule lookup failed, or tracking only
 *   started after the game). Cold start never auto-confirms, even when
 *   Sleeper's data carries an injury signal (describeInjurySignal): a
 *   player who took real snaps and got hurt mid-game (e.g. Myles Garrett)
 *   gets his injury_notes filled in same-day too, and that's indistinguishable
 *   from a genuinely pre-existing documented injury without a dated signal
 *   we don't have. A commissioner resolves these manually (see
 *   player_verdicts in lib/db.ts), with describeInjurySignal's hint as
 *   context, not as an automatic answer.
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

  const hadPreGameVisibility =
    gameDate !== null && snapshots.some((s) => s.captured_at.slice(0, 10) < gameDate);
  if (!hadPreGameVisibility) return "needs_review";

  const confirmedPreGame = snapshots.some(
    (s) => INACTIVE_STATUSES.includes(s.status) && s.captured_at.slice(0, 10) < gameDate!,
  );
  return confirmedPreGame ? "confirmed" : "needs_review";
}

export function buildEvidence(snapshots: StatusSnapshot[], gameDate: string | null): ReviewEvidence {
  const byTime = [...snapshots].sort((a, b) => a.captured_at.localeCompare(b.captured_at));
  const firstOut = byTime.find((s) => INACTIVE_STATUSES.includes(s.status));
  return {
    gameDate,
    firstSeenAt: byTime[0].captured_at,
    firstOutAt: firstOut?.captured_at ?? null,
    outStatus: firstOut?.status ?? null,
  };
}

type ManagerRow = {
  roster_id: number;
  owner_id: string | null;
  display_name: string;
  team_name: string;
  avatar: string | null;
  wins: number | null;
  losses: number | null;
  ties: number | null;
  fpts: number | null;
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
  // Until Monday the current week's lineup is still editable, so judging it flags
  // bye/empty starters managers may yet fix. Before the first sync nothing is cut off.
  const finishedBefore = getJudgedBeforeWeek() ?? Number.MAX_SAFE_INTEGER;

  const managers = db
    .prepare(
      `SELECT roster_id, owner_id, display_name, team_name, avatar, wins, losses, ties, fpts
       FROM managers WHERE league_id = ? ORDER BY team_name`,
    )
    .all(leagueId) as ManagerRow[];

  const results: ManagerFlag[] = [];

  // One verdict per player-week, shared by every manager and league.
  const verdictRows = db
    .prepare("SELECT week, player_id, decision FROM player_verdicts WHERE season = ?")
    .all(season) as { week: number; player_id: string; decision: InactiveVerdict }[];
  const overrides = new Map(
    verdictRows.map((row) => [`${row.week}:${row.player_id}`, row.decision]),
  );

  for (const manager of managers) {
    const lineups = db
      .prepare(
        `SELECT week, starters FROM weekly_lineups
         WHERE league_id = ? AND roster_id = ? AND starters != '[]' AND week < ?
         ORDER BY week ASC`,
      )
      .all(leagueId, manager.roster_id, finishedBefore) as LineupRow[];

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
        const team = getPlayerTeamAtWeek(season, playerId, lineup.week);
        const bye = getByeWeek(team);
        return bye !== null && bye === lineup.week;
      });
      if (hasBye) byeStarterWeeks.push(lineup.week);
    }

    const inactiveStarterWeeks: number[] = [];
    const reviewStarters: InactiveStarterReview[] = [];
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
        // A manual decision needs neither classification nor the (network-backed) schedule.
        const gameDate = override
          ? null
          : await getTeamGameDate(season, lineup.week, getPlayerTeamAtWeek(season, playerId, lineup.week));
        const verdict = override ?? classifyInactiveStarter(snapshots, gameDate);

        if (verdict === "confirmed") weekConfirmed = true;
        if (verdict === "confirmed" || verdict === "needs_review") {
          reviewStarters.push({
            week: lineup.week,
            playerId,
            playerName: getPlayerName(playerId),
            verdict,
            hint: describeInjurySignal(snapshots),
            evidence: override ? null : buildEvidence(snapshots, gameDate),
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

    const pendingReviewStarters = reviewStarters.filter((r) => r.verdict === "needs_review");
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
      reviewStarters,
      emptyStarterWeeks,
      trackedWeeks: lineups.map((l) => l.week),
      wins: manager.wins,
      losses: manager.losses,
      ties: manager.ties,
      fpts: manager.fpts,
    });
  }

  const rank: Record<FlagLevel, number> = { inactive: 0, suspicious: 1, ok: 2 };
  results.sort((a, b) => rank[a.level] - rank[b.level]);

  return results;
}

/**
 * Finished weeks with no status snapshot at all (the app was off), so every
 * Out/NA there falls to manual review.
 * shortcut: a single snapshot counts as coverage even if captured after kickoff.
 */
export function getUncoveredWeeks(season: string): number[] {
  const finishedBefore = getJudgedBeforeWeek();
  if (!finishedBefore) return [];
  const covered = new Set(
    (
      getDb()
        .prepare("SELECT DISTINCT week FROM player_status_snapshots WHERE season = ?")
        .all(season) as { week: number }[]
    ).map((r) => r.week),
  );
  const weeks: number[] = [];
  for (let w = 1; w < finishedBefore; w++) if (!covered.has(w)) weeks.push(w);
  return weeks;
}

/**
 * Sends a player-week back to the pending queue. Legacy flag_overrides rows go
 * too: migrateOverridesToVerdicts re-copies them on every startup.
 */
export function clearPlayerVerdict(
  params: { season: string; week: number; playerId: string },
  db: DatabaseSync = getDb(),
): void {
  const args = [params.season, params.week, params.playerId];
  db.prepare("DELETE FROM player_verdicts WHERE season = ? AND week = ? AND player_id = ?").run(...args);
  const hasOld = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'flag_overrides'").get();
  if (hasOld) db.prepare("DELETE FROM flag_overrides WHERE season = ? AND week = ? AND player_id = ?").run(...args);
}

/**
 * Records the commissioner's manual call on a player-week, permanently
 * overriding whatever classifyInactiveStarter computes for every manager
 * who started that player that week.
 */
export function setPlayerVerdict(params: {
  season: string;
  week: number;
  playerId: string;
  decision: Extract<InactiveVerdict, "confirmed" | "clear">;
}): void {
  getDb()
    .prepare(
      `INSERT INTO player_verdicts (season, week, player_id, decision, decided_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(season, week, player_id) DO UPDATE SET
         decision = excluded.decision,
         decided_at = excluded.decided_at`,
    )
    .run(params.season, params.week, params.playerId, params.decision, new Date().toISOString());
}
