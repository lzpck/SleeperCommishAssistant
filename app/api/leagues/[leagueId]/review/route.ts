import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { setFlagOverride } from "@/lib/flags";

type ReviewBody = {
  rosterId: number;
  week: number;
  playerId: string;
  decision: "confirmed" | "clear";
};

function isValidBody(body: unknown): body is ReviewBody {
  if (!body || typeof body !== "object") return false;
  const b = body as Record<string, unknown>;
  return (
    typeof b.rosterId === "number" &&
    typeof b.week === "number" &&
    typeof b.playerId === "string" &&
    (b.decision === "confirmed" || b.decision === "clear")
  );
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ leagueId: string }> },
) {
  const { leagueId } = await params;
  const body: unknown = await request.json();

  if (!isValidBody(body)) {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }

  const db = getDb();
  const league = db
    .prepare("SELECT season FROM leagues WHERE league_id = ?")
    .get(leagueId) as { season: string } | undefined;

  if (!league) {
    return NextResponse.json({ error: "Liga não encontrada." }, { status: 404 });
  }

  setFlagOverride({
    leagueId,
    rosterId: body.rosterId,
    season: league.season,
    week: body.week,
    playerId: body.playerId,
    decision: body.decision,
  });

  return NextResponse.json({ ok: true });
}
