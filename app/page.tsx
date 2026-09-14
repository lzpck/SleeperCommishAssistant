import { redirect } from "next/navigation";
import { getSleeperUsername } from "@/lib/config";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function Home() {
  const username = getSleeperUsername();
  if (!username) {
    redirect("/settings");
  }

  const db = getDb();
  const firstLeague = db
    .prepare("SELECT league_id FROM leagues ORDER BY name ASC LIMIT 1")
    .get() as { league_id: string } | undefined;

  if (firstLeague) {
    redirect(`/leagues/${firstLeague.league_id}`);
  }

  redirect("/settings");
}
