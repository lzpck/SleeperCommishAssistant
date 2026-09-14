import { getNflSchedule } from "./sleeper";
import type { SleeperScheduleGame } from "./types";

export function findGameDateForTeam(
  games: SleeperScheduleGame[],
  week: number,
  team: string | null,
): string | null {
  if (!team) return null;
  const game = games.find(
    (g) => g.week === week && (g.home === team || g.away === team),
  );
  return game?.date ?? null;
}

declare global {
  var __commishScheduleCache: Map<string, SleeperScheduleGame[]> | undefined;
}

async function getSeasonSchedule(season: string): Promise<SleeperScheduleGame[]> {
  if (!globalThis.__commishScheduleCache) {
    globalThis.__commishScheduleCache = new Map();
  }
  const cached = globalThis.__commishScheduleCache.get(season);
  if (cached) return cached;

  try {
    const games = await getNflSchedule(season, "regular");
    globalThis.__commishScheduleCache.set(season, games);
    return games;
  } catch (err) {
    console.error("[schedule] falha ao buscar calendário da NFL", err);
    return [];
  }
}

export async function getTeamGameDate(
  season: string,
  week: number,
  team: string | null,
): Promise<string | null> {
  const games = await getSeasonSchedule(season);
  return findGameDateForTeam(games, week, team);
}
