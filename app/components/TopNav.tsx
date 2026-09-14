"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

type League = {
  league_id: string;
  name: string;
  season: string;
};

async function fetchLeagues(): Promise<League[]> {
  const res = await fetch("/api/leagues");
  const data = (await res.json()) as { leagues: League[] };
  return data.leagues;
}

export default function TopNav() {
  const router = useRouter();
  const params = useParams<{ leagueId?: string }>();
  const [leagues, setLeagues] = useState<League[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    fetchLeagues().then((data) => {
      if (!ignore) setLeagues(data);
    });
    return () => {
      ignore = true;
    };
  }, []);

  async function handleSync() {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setSyncMessage(data.error ?? "Falha ao atualizar.");
      } else {
        setSyncMessage(
          `Atualizado: temporada ${data.season}, semana ${data.currentWeek}, ${data.leaguesSynced} liga(s).`,
        );
        const updated = await fetchLeagues();
        setLeagues(updated);
        if (!params?.leagueId && updated.length > 0) {
          router.push(`/leagues/${updated[0].league_id}`);
        }
        router.refresh();
      }
    } catch {
      setSyncMessage("Falha ao conectar com a API do Sleeper.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <header className="border-b border-border bg-surface/80 backdrop-blur sticky top-0 z-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 mr-auto">
          <span className="grid place-items-center w-8 h-8 rounded-lg bg-accent-soft text-accent">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </span>
          <span className="font-semibold tracking-tight text-foreground">
            Commish Assistant
          </span>
        </div>

        {leagues.length > 0 && (
          <select
            className="bg-surface-elevated border border-border rounded-lg px-3 py-1.5 text-sm text-foreground outline-none focus:border-accent transition-colors"
            value={params?.leagueId ?? ""}
            onChange={(e) => router.push(`/leagues/${e.target.value}`)}
          >
            {leagues.map((league) => (
              <option key={league.league_id} value={league.league_id}>
                {league.name}
              </option>
            ))}
          </select>
        )}

        <button
          onClick={handleSync}
          disabled={syncing}
          className="inline-flex items-center gap-2 rounded-lg bg-accent px-3.5 py-1.5 text-sm font-medium text-white shadow-sm shadow-accent/30 hover:opacity-90 disabled:opacity-50 transition-opacity"
        >
          {syncing ? (
            <span className="w-3.5 h-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
          ) : (
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <path d="M21 3v6h-6" />
            </svg>
          )}
          {syncing ? "Atualizando…" : "Atualizar"}
        </button>

        <a
          href="/settings"
          className="grid place-items-center w-8 h-8 rounded-lg border border-border text-muted hover:text-foreground hover:border-accent transition-colors"
          title="Configurações"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
          </svg>
        </a>
      </div>
      {syncMessage && (
        <div className="mx-auto max-w-6xl px-4 sm:px-6 pb-2 text-xs text-muted">
          {syncMessage}
        </div>
      )}
    </header>
  );
}
