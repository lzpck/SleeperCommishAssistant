import { getDb } from "./db";
import { getConfigValue, getNflWeek } from "./config";
import { computeLeagueFlags } from "./flags";
import { trackedSql } from "./leagues";
import { pickAttention } from "./attention";
import type { AttentionItem, FlagLevel, Overview } from "./types";

const ATTENTION_LIMIT = 6;

/** Per-league status counts and pending player reviews (distinct player-weeks, also deduped across leagues). */
export async function getOverview(): Promise<Overview> {
  const leagues = getDb()
    .prepare(
      `SELECT league_id, name, season, last_synced_at FROM leagues WHERE ${trackedSql()} ORDER BY name`,
    )
    .all() as { league_id: string; name: string; season: string; last_synced_at: string | null }[];

  const allPending = new Set<string>();
  const result: Overview["leagues"] = [];
  const attention: AttentionItem[] = [];
  for (const league of leagues) {
    const counts: Record<FlagLevel, number> = { ok: 0, suspicious: 0, inactive: 0 };
    const pending = new Set<string>();
    for (const m of await computeLeagueFlags(league.league_id, league.season)) {
      counts[m.level]++;
      if (m.level !== "ok") {
        attention.push({
          leagueId: league.league_id,
          leagueName: league.name,
          rosterId: m.rosterId,
          displayName: m.displayName,
          teamName: m.teamName,
          avatar: m.avatar,
          level: m.level,
          reason: m.reasons[0],
        });
      }
      for (const r of m.reviewStarters) {
        if (r.verdict === "needs_review") pending.add(`${league.season}:${r.week}:${r.playerId}`);
      }
    }
    pending.forEach((k) => allPending.add(k));
    result.push({
      leagueId: league.league_id,
      name: league.name,
      season: league.season,
      counts,
      pendingReviews: pending.size,
      lastSyncedAt: league.last_synced_at,
    });
  }
  const lastSync = Number(getConfigValue("last_sync_at"));
  const picked = pickAttention(attention, ATTENTION_LIMIT);
  return {
    leagues: result,
    attention: picked.shown,
    attentionTotal: picked.total,
    pendingReviews: allPending.size,
    lastSyncAt: lastSync || null,
    nflWeek: getNflWeek(),
  };
}
