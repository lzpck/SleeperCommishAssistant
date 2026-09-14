"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type League = {
  league_id: string;
  name: string;
  season: string;
};

export default function SettingsPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [savedUsername, setSavedUsername] = useState<string | null>(null);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const [configRes, leaguesRes] = await Promise.all([
        fetch("/api/config"),
        fetch("/api/leagues"),
      ]);
      const config = (await configRes.json()) as { username: string | null };
      const leaguesData = (await leaguesRes.json()) as { leagues: League[] };
      if (config.username) {
        setSavedUsername(config.username);
        setUsername(config.username);
      }
      setLeagues(leaguesData.leagues);
    })();
  }, []);

  async function handleSaveUsername(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Erro ao salvar.");
        return;
      }
      setSavedUsername(data.username);
    } finally {
      setSaving(false);
    }
  }

  async function handleSync() {
    setSyncing(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Falha ao sincronizar.");
        return;
      }
      setMessage(
        `${data.leaguesSynced} liga(s) encontrada(s) para a temporada ${data.season} (semana ${data.currentWeek}).`,
      );
      const leaguesRes = await fetch("/api/leagues");
      const leaguesData = (await leaguesRes.json()) as { leagues: League[] };
      setLeagues(leaguesData.leagues);
      if (leaguesData.leagues.length > 0) {
        router.refresh();
      }
    } catch {
      setError("Falha ao conectar com a API do Sleeper.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Configurações</h1>
        <p className="text-muted text-sm mt-1">
          Conecte seu username do Sleeper para descobrir suas ligas
          automaticamente.
        </p>
      </div>

      <form
        onSubmit={handleSaveUsername}
        className="rounded-2xl border border-border bg-surface p-5 space-y-3"
      >
        <label className="block text-sm font-medium text-foreground">
          Username do Sleeper
        </label>
        <div className="flex gap-2">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="ex: leandromedeiros"
            className="flex-1 rounded-lg border border-border bg-surface-elevated px-3 py-2 text-sm outline-none focus:border-accent transition-colors"
          />
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {saving ? "Salvando…" : "Salvar"}
          </button>
        </div>
        {error && <p className="text-sm text-inactive">{error}</p>}
      </form>

      {savedUsername && (
        <div className="rounded-2xl border border-border bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-medium text-foreground">
                Buscar ligas de <span className="text-accent">{savedUsername}</span>
              </h2>
              <p className="text-sm text-muted mt-0.5">
                Isso busca ligas, times, escalações e transações da temporada
                atual direto na API do Sleeper.
              </p>
            </div>
            <button
              onClick={handleSync}
              disabled={syncing}
              className="shrink-0 inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {syncing ? "Buscando…" : "Sincronizar agora"}
            </button>
          </div>

          {message && <p className="text-sm text-ok">{message}</p>}

          {leagues.length > 0 && (
            <ul className="divide-y divide-border">
              {leagues.map((league) => (
                <li key={league.league_id} className="py-2.5">
                  <a
                    href={`/leagues/${league.league_id}`}
                    className="flex items-center justify-between text-sm hover:text-accent transition-colors"
                  >
                    <span>{league.name}</span>
                    <span className="text-muted">{league.season} →</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-border bg-surface p-5 text-sm text-muted space-y-2">
        <p className="font-medium text-foreground">Como funciona</p>
        <p>
          Transações, escalações e jogadores em bye são avaliados desde a
          semana 1 da temporada atual — esse dado já existe na API do Sleeper.
        </p>
        <p>
          O aviso de &quot;jogador inativo (OUT/NA)&quot; só passa a valer a
          partir de agora: o Sleeper não guarda histórico de status de lesão,
          então a aplicação captura isso sozinha a cada 2 horas enquanto
          estiver rodando. Para não acusar injustamente quem escalou um
          jogador que se machucou durante a própria partida, só conta como
          erro quando o status já estava OUT/NA antes do dia do jogo do time
          dele.
        </p>
        <p>
          Também avisamos quando o manager deixou uma posição titular vazia
          no lineup — isso já vale desde a semana 1.
        </p>
      </div>
    </div>
  );
}
