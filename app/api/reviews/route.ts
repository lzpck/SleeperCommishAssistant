import { NextResponse } from "next/server";
import { clearPlayerVerdict, setPlayerVerdict } from "@/lib/flags";
import { getReviewQueue } from "@/lib/reviews";

export async function GET() {
  return NextResponse.json(await getReviewQueue());
}

type VerdictKey = { season: string; week: number; playerId: string };

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const hasKey = (b: Record<string, unknown>) =>
  typeof b.season === "string" && typeof b.week === "number" && typeof b.playerId === "string";

const invalid = () => NextResponse.json({ error: "Requisição inválida." }, { status: 400 });

/** One verdict per player-week; it applies to every manager and league. */
export async function POST(request: Request) {
  const b = await readJson(request);
  if (!b || !hasKey(b) || (b.decision !== "confirmed" && b.decision !== "clear")) return invalid();
  setPlayerVerdict({ ...(b as VerdictKey), decision: b.decision });
  return NextResponse.json({ ok: true });
}

/** Undo: sends the player-week back to pending. */
export async function DELETE(request: Request) {
  const b = await readJson(request);
  if (!b || !hasKey(b)) return invalid();
  clearPlayerVerdict(b as VerdictKey);
  return NextResponse.json({ ok: true });
}
