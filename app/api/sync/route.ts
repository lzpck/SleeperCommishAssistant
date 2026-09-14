import { NextResponse } from "next/server";
import { syncAll } from "@/lib/sync";

export async function POST() {
  try {
    const result = await syncAll();
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro desconhecido.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
