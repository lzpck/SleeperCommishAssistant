import { NextResponse } from "next/server";
import { getConfigValue, setConfigValue } from "@/lib/config";

export async function GET() {
  const username = getConfigValue("sleeper_username");
  return NextResponse.json({ username });
}

export async function POST(request: Request) {
  const body = (await request.json()) as { username?: string };
  const username = body.username?.trim();
  if (!username) {
    return NextResponse.json(
      { error: "Informe um username do Sleeper." },
      { status: 400 },
    );
  }
  setConfigValue("sleeper_username", username);
  return NextResponse.json({ username });
}
