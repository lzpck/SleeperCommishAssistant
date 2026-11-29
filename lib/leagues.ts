import { getDb } from "./db";

/** A league is followed when the user said so, else when they are its commissioner (unknown counts as yes until the first sync). */
export const trackedSql = (alias = "") =>
  `COALESCE(${alias}tracked, ${alias}is_commissioner, 1) = 1`;

export function setLeagueTracked(leagueId: string, tracked: boolean): boolean {
  const result = getDb()
    .prepare("UPDATE leagues SET tracked = ? WHERE league_id = ?")
    .run(tracked ? 1 : 0, leagueId);
  return result.changes > 0;
}
