import { redirect } from "next/navigation";
import { getSleeperUsername } from "@/lib/config";
import OverviewView from "./OverviewView";

export const dynamic = "force-dynamic";

export default function Home() {
  if (!getSleeperUsername()) {
    redirect("/settings");
  }
  return <OverviewView />;
}
