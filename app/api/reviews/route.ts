import { NextResponse } from "next/server";
import { setPlayerVerdict } from "@/lib/flags";
import { getReviewQueue } from "@/lib/reviews";

export async function GET() {
  return NextResponse.json(await getReviewQueue());
}

type ReviewBody = {
  season: string;
  week: number;
  playerId: string;
  decision: "confirmed" | "clear";
};

function isValidBody(body: unknown): body is ReviewBody {
  if (!body || typeof body !== "object") return false;
  const b = body as Record<string, unknown>;
  return (
    typeof b.season === "string" &&
    typeof b.week === "number" &&
    typeof b.playerId === "string" &&
    (b.decision === "confirmed" || b.decision === "clear")
  );
}

/** One verdict per player-week; it applies to every manager and league. */
export async function POST(request: Request) {
  const body: unknown = await request.json();
  if (!isValidBody(body)) {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }
  setPlayerVerdict(body);
  return NextResponse.json({ ok: true });
}
