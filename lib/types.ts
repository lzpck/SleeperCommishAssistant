export type SleeperUser = {
  user_id: string;
  username: string;
  display_name: string;
  avatar: string | null;
};

export type SleeperLeague = {
  league_id: string;
  name: string;
  season: string;
  total_rosters: number;
  avatar: string | null;
  sport: string;
  status: string;
};

export type SleeperRoster = {
  roster_id: number;
  owner_id: string | null;
  league_id: string;
  players: string[] | null;
  starters: string[] | null;
  metadata: Record<string, string> | null;
};

export type SleeperLeagueUser = {
  user_id: string;
  username: string;
  display_name: string;
  avatar: string | null;
  metadata: { team_name?: string } | null;
};

export type SleeperMatchup = {
  roster_id: number;
  matchup_id: number | null;
  starters: string[];
  players: string[];
  points: number;
};

export type SleeperTransaction = {
  transaction_id: string;
  type: "trade" | "waiver" | "free_agent";
  status: string;
  roster_ids: number[];
  created: number;
};

export type SleeperPlayer = {
  player_id: string;
  full_name: string | null;
  first_name: string | null;
  last_name: string | null;
  position: string | null;
  team: string | null;
  injury_status: string | null;
  status: string | null;
  injury_notes: string | null;
  injury_body_part: string | null;
  news_updated: number | null;
  metadata: Record<string, string> | null;
};

export type SleeperNflState = {
  season: string;
  week: number;
  season_type: string;
};

export type SleeperScheduleGame = {
  game_id: string;
  week: number;
  date: string;
  home: string;
  away: string;
  status: string;
};

export type FlagLevel = "ok" | "suspicious" | "inactive";

/**
 * Whether a starter's Out/NA status could be confidently pinned to before
 * their own kickoff: "confirmed" (real mistake), "clear" (not a mistake —
 * never inactive, or inactive only after game day), or "needs_review" (the
 * data can't tell — a human has to look, see lib/flags.ts).
 */
export type InactiveVerdict = "confirmed" | "clear" | "needs_review";

export type PendingReviewStarter = {
  week: number;
  playerId: string;
  playerName: string;
};

export type ManagerFlag = {
  leagueId: string;
  rosterId: number;
  ownerId: string | null;
  displayName: string;
  teamName: string;
  avatar: string | null;
  level: FlagLevel;
  reasons: string[];
  weeksTracked: number;
  consecutiveStaticWeeks: number;
  transactionsTotal: number;
  byeStarterWeeks: number[];
  inactiveStarterWeeks: number[];
  pendingReviewStarters: PendingReviewStarter[];
  emptyStarterWeeks: number[];
};
