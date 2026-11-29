import { getDb } from "./db";

export function getConfigValue(key: string): string | null {
  const db = getDb();
  const row = db
    .prepare("SELECT value FROM config WHERE key = ?")
    .get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setConfigValue(key: string, value: string): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO config (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(key, value);
}

/** NFL week as of the last sync; weeks before it are finished and safe to judge. */
export function getNflWeek(): number | null {
  const value = Number(getConfigValue("nfl_week"));
  return value > 0 ? value : null;
}

/**
 * Weeks strictly below this are judged. The current week joins from Monday
 * (local time) on: Thu-Sun games are locked by then, and Sleeper only rolls
 * the week over around Tuesday/Wednesday.
 * shortcut: Monday-night players can still change, and lineup edits made on
 * Monday for the bye/empty checks are judged as they stand; upgrade if that bites.
 */
export function getJudgedBeforeWeek(): number | null {
  const week = getNflWeek();
  if (!week) return null;
  const day = new Date().getDay();
  return day >= 1 && day <= 3 ? week + 1 : week;
}

export function getSleeperUsername(): string | null {
  return getConfigValue("sleeper_username");
}

export function getSleeperUserId(): string | null {
  return getConfigValue("sleeper_user_id");
}
