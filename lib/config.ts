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

export function getSleeperUsername(): string | null {
  return getConfigValue("sleeper_username");
}

export function getSleeperUserId(): string | null {
  return getConfigValue("sleeper_user_id");
}
