import type {
  SleeperLeague,
  SleeperLeagueUser,
  SleeperMatchup,
  SleeperNflState,
  SleeperPlayer,
  SleeperRoster,
  SleeperScheduleGame,
  SleeperTransaction,
  SleeperUser,
} from "./types";

const BASE_URL = "https://api.sleeper.app/v1";

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Sleeper API error ${res.status} on ${url}`);
  }
  return res.json() as Promise<T>;
}

function sleeperGet<T>(path: string): Promise<T> {
  return fetchJson<T>(`${BASE_URL}${path}`);
}

export function getUserByUsername(username: string) {
  return sleeperGet<SleeperUser>(`/user/${encodeURIComponent(username)}`);
}

export function getUserLeagues(userId: string, season: string) {
  return sleeperGet<SleeperLeague[]>(
    `/user/${userId}/leagues/nfl/${season}`,
  );
}

export function getLeagueRosters(leagueId: string) {
  return sleeperGet<SleeperRoster[]>(`/league/${leagueId}/rosters`);
}

export function getLeagueUsers(leagueId: string) {
  return sleeperGet<SleeperLeagueUser[]>(`/league/${leagueId}/users`);
}

export async function getLeagueMatchups(leagueId: string, week: number) {
  const data = await sleeperGet<SleeperMatchup[] | null>(
    `/league/${leagueId}/matchups/${week}`,
  );
  return data ?? [];
}

export async function getLeagueTransactions(leagueId: string, week: number) {
  const data = await sleeperGet<SleeperTransaction[] | null>(
    `/league/${leagueId}/transactions/${week}`,
  );
  return data ?? [];
}

export function getNflState() {
  return sleeperGet<SleeperNflState>(`/state/nfl`);
}

export function getAllPlayers() {
  return sleeperGet<Record<string, SleeperPlayer>>(`/players/nfl`);
}

/**
 * Undocumented Sleeper endpoint: one row per player who appeared for a team that
 * week, with the team he played for then. Teams on bye have no rows.
 */
export function getWeekPlayerTeams(season: string, week: number) {
  return fetchJson<{ player_id: string; team: string | null }[]>(
    `https://api.sleeper.com/stats/nfl/${season}/${week}?season_type=regular`,
  );
}

/**
 * Undocumented Sleeper endpoint (not under /v1, not in the official API docs).
 * Gives per-game date (no time-of-day) — used to tell "already Out before
 * kickoff" apart from "hurt during the game". Could change without notice.
 */
export function getNflSchedule(season: string, seasonType: "regular" | "post") {
  return fetchJson<SleeperScheduleGame[]>(
    `https://api.sleeper.app/schedule/nfl/${seasonType}/${season}`,
  );
}
