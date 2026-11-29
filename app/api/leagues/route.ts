import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { trackedSql } from "@/lib/leagues";

type LeagueRow = {
  league_id: string;
  name: string;
  season: string;
  total_rosters: number;
  avatar: string | null;
  last_synced_at: string | null;
  is_commissioner: number | null;
  tracked: number;
};

/** Followed leagues only; `?all=1` lists every league (Settings uses it to toggle them). */
export async function GET(request: Request) {
  const all = new URL(request.url).searchParams.get("all") === "1";
  const leagues = getDb()
    .prepare(
      `SELECT league_id, name, season, total_rosters, avatar, last_synced_at, is_commissioner,
              CASE WHEN ${trackedSql()} THEN 1 ELSE 0 END AS tracked
       FROM leagues ${all ? "" : `WHERE ${trackedSql()}`} ORDER BY name ASC`,
    )
    .all() as LeagueRow[];
  return NextResponse.json({ leagues });
}
