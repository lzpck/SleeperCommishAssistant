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
  settings?: { wins?: number; losses?: number; ties?: number; fpts?: number; fpts_decimal?: number };
};

export type SleeperLeagueUser = {
  user_id: string;
  username: string;
  display_name: string;
  avatar: string | null;
  metadata: { team_name?: string } | null;
  is_owner?: boolean;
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

/**
 * A single starter week whose Out/NA verdict is contestable by the
 * commissioner — "confirmed" (real pre-game visibility) or "needs_review"
 * (ambiguous, cold start). Both stay actionable in the UI (see
 * lib/flags.ts's classifyInactiveStarter); once overridden, an item stops
 * appearing here entirely.
 */
/** What we actually saw, so the commissioner can judge without leaving the queue. */
export type ReviewEvidence = {
  /** Sleeper's game day (YYYY-MM-DD), null when the schedule lookup failed. */
  gameDate: string | null;
  firstSeenAt: string;
  firstOutAt: string | null;
  outStatus: string | null;
};

export type InactiveStarterReview = {
  week: number;
  playerId: string;
  playerName: string;
  verdict: Extract<InactiveVerdict, "confirmed" | "needs_review">;
  hint: string | null;
  evidence?: ReviewEvidence | null;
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
  reviewStarters: InactiveStarterReview[];
  emptyStarterWeeks: number[];
  /** Judged weeks that have a lineup on record, for the profile timeline. */
  trackedWeeks: number[];
  wins: number | null;
  losses: number | null;
  ties: number | null;
  fpts: number | null;
};

export type RosterPlayer = {
  playerId: string;
  name: string;
  position: string | null;
  team: string | null;
};

export type LeagueOverview = {
  leagueId: string;
  name: string;
  season: string;
  counts: Record<FlagLevel, number>;
  pendingReviews: number;
  lastSyncedAt: string | null;
};

/** A manager the commissioner should look at, flattened across leagues for the home screen. */
export type AttentionItem = {
  leagueId: string;
  leagueName: string;
  rosterId: number;
  displayName: string;
  teamName: string;
  avatar: string | null;
  level: Exclude<FlagLevel, "ok">;
  /** Strongest signal, the first reason computed in lib/flags.ts. */
  reason: string;
};

export type Overview = {
  leagues: LeagueOverview[];
  /** Non-ok managers, inactive first, capped for the home screen. */
  attention: AttentionItem[];
  /** Total non-ok managers before the cap. */
  attentionTotal: number;
  pendingReviews: number;
  lastSyncAt: number | null;
  nflWeek: number | null;
};

export type ReviewGroup = {
  season: string;
  week: number;
  playerId: string;
  playerName: string;
  verdict: Extract<InactiveVerdict, "confirmed" | "needs_review" | "clear">;
  /** "manual" once the commissioner decided; "auto" when the data alone settled it. */
  source: "auto" | "manual";
  hint: string | null;
  evidence: ReviewEvidence | null;
  /** ISO time of the commissioner's decision, null while pending or auto-settled. */
  decidedAt: string | null;
  affected: { leagueId: string; leagueName: string; rosterId: number; teamName: string }[];
};

export type ReviewQueue = { pending: ReviewGroup[]; decided: ReviewGroup[] };
