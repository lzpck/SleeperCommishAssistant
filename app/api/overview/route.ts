import { NextResponse } from "next/server";
import { getOverview } from "@/lib/overview";
import { syncIfStale } from "@/lib/sync";

export async function GET() {
  // Same recovery as the league dashboard: opening the app after days off refreshes first.
  await syncIfStale().catch((err) => console.error("[sync] falha ao sincronizar", err));
  return NextResponse.json(await getOverview());
}
