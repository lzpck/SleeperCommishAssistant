import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

type LeagueRow = {
  league_id: string;
  name: string;
  season: string;
  total_rosters: number;
  avatar: string | null;
  last_synced_at: string | null;
};

export async function GET() {
  const db = getDb();
  const leagues = db
    .prepare(
      `SELECT league_id, name, season, total_rosters, avatar, last_synced_at
       FROM leagues ORDER BY name ASC`,
    )
    .all() as LeagueRow[];
  return NextResponse.json({ leagues });
}
