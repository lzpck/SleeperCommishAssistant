import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { computeLeagueFlags } from "@/lib/flags";
import { trackedSql } from "@/lib/leagues";
import { getRosterPlayers } from "@/lib/players";
import { buildNudgeMessage } from "@/lib/message";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ leagueId: string; rosterId: string }> },
) {
  const { leagueId, rosterId } = await params;
  const db = getDb();
  const league = db
    .prepare(`SELECT name, season FROM leagues WHERE league_id = ? AND ${trackedSql()}`)
    .get(leagueId) as { name: string; season: string } | undefined;
  const manager = (await computeLeagueFlags(leagueId, league?.season ?? "")).find(
    (m) => m.rosterId === Number(rosterId),
  );
  if (!league || !manager) {
    return NextResponse.json({ error: "Manager não encontrado." }, { status: 404 });
  }

  const row = db
    .prepare("SELECT players FROM managers WHERE league_id = ? AND roster_id = ?")
    .get(leagueId, manager.rosterId) as { players: string | null } | undefined;
  const roster = getRosterPlayers(row?.players ? (JSON.parse(row.players) as string[]) : []);

  return NextResponse.json({
    league: { leagueId, name: league.name, season: league.season },
    manager,
    roster,
    message: buildNudgeMessage(manager),
  });
}
