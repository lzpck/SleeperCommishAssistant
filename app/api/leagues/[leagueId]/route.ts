import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { computeLeagueFlags } from "@/lib/flags";

type LeagueRow = {
  league_id: string;
  name: string;
  season: string;
  total_rosters: number;
  avatar: string | null;
  tracking_started_at: string;
  last_synced_at: string | null;
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ leagueId: string }> },
) {
  const { leagueId } = await params;
  const db = getDb();
  const league = db
    .prepare(
      `SELECT league_id, name, season, total_rosters, avatar, tracking_started_at, last_synced_at
       FROM leagues WHERE league_id = ?`,
    )
    .get(leagueId) as LeagueRow | undefined;

  if (!league) {
    return NextResponse.json({ error: "Liga não encontrada." }, { status: 404 });
  }

  const managers = await computeLeagueFlags(leagueId, league.season);

  return NextResponse.json({ league, managers });
}
