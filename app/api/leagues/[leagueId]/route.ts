import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getJudgedBeforeWeek, getNflWeek } from "@/lib/config";
import { computeLeagueFlags, getUncoveredWeeks } from "@/lib/flags";
import { setLeagueTracked, trackedSql } from "@/lib/leagues";
import { syncIfStale } from "@/lib/sync";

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
  // Opening a dashboard recovers from days with the app off; offline is fine, we serve what we have.
  await syncIfStale().catch((err) => console.error("[sync] falha ao sincronizar", err));
  const db = getDb();
  const league = db
    .prepare(
      `SELECT league_id, name, season, total_rosters, avatar, tracking_started_at, last_synced_at
       FROM leagues WHERE league_id = ? AND ${trackedSql()}`,
    )
    .get(leagueId) as LeagueRow | undefined;

  if (!league) {
    return NextResponse.json({ error: "Liga não encontrada." }, { status: 404 });
  }

  const managers = await computeLeagueFlags(leagueId, league.season);

  return NextResponse.json({
    league,
    managers,
    currentWeek: getJudgedBeforeWeek() === getNflWeek() ? getNflWeek() : null,
    uncoveredWeeks: getUncoveredWeeks(league.season),
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ leagueId: string }> },
) {
  const { leagueId } = await params;
  const body = (await request.json()) as { tracked?: unknown };
  if (typeof body.tracked !== "boolean") {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }
  if (!setLeagueTracked(leagueId, body.tracked)) {
    return NextResponse.json({ error: "Liga não encontrada." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
