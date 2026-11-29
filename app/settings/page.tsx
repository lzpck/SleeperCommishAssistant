"use client";

import { useEffect, useState } from "react";
import Icon from "@/app/components/Icon";
import { useOverview } from "@/app/components/OverviewProvider";
import ThemeToggle from "@/app/components/ThemeToggle";

type League = {
  league_id: string;
  name: string;
  season: string;
  is_commissioner: number | null;
  tracked: number;
};

const card = "space-y-4 rounded-xl border border-border bg-surface p-5";

export default function SettingsPage() {
  const { reload, sync, syncing } = useOverview();
  const [username, setUsername] = useState("");
  const [savedUsername, setSavedUsername] = useState<string | null>(null);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadLeagues() {
    const res = await fetch("/api/leagues?all=1");
    setLeagues(((await res.json()) as { leagues: League[] }).leagues);
  }

  useEffect(() => {
    void (async () => {
      const config = (await (await fetch("/api/config")).json()) as { username: string | null };
      if (config.username) {
        setSavedUsername(config.username);
        setUsername(config.username);
      }
      await loadLeagues();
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
    setError(null);
    await sync();
    await loadLeagues();
  }

  async function toggleTracked(league: League) {
    const tracked = !league.tracked;
    const res = await fetch(`/api/leagues/${league.league_id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tracked }),
    });
    if (!res.ok) {
      setError("Não foi possível atualizar a liga.");
      return;
    }
    setLeagues((prev) => prev.map((l) => (l.league_id === league.league_id ? { ...l, tracked: tracked ? 1 : 0 } : l)));
    await reload();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight">Configurações</h1>
        <p className="mt-1 text-sm text-muted">Conecte seu username do Sleeper e escolha quais ligas acompanhar.</p>
      </div>

      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-xl border border-inactive/30 bg-inactive-soft px-4 py-2 text-sm text-inactive">
          <Icon name="alert" /> {error}
        </p>
      )}

      <form onSubmit={handleSaveUsername} className={card}>
        <label htmlFor="username" className="block text-sm font-medium">
          Username do Sleeper
        </label>
        <div className="flex gap-2">
          <input
            id="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="ex: leandromedeiros"
            className="min-w-0 flex-1 rounded-lg border border-border bg-surface-elevated px-3 py-2 text-base outline-none transition-colors focus:border-ring"
          />
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {saving ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </form>

      {savedUsername && (
        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">Ligas de {savedUsername}</h2>
              <p className="mt-0.5 text-sm text-muted">
                Só as ligas em que você é comissário vêm marcadas. Ligas desmarcadas não são sincronizadas.
              </p>
            </div>
            <button
              onClick={handleSync}
              disabled={syncing}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Icon name="refresh" className={syncing ? "animate-spin" : ""} />
              {syncing ? "Buscando…" : "Sincronizar agora"}
            </button>
          </div>

          {leagues.length > 0 && (
            <ul className="divide-y divide-border">
              {leagues.map((league) => (
                <li key={league.league_id} className="flex items-center justify-between gap-3 py-2.5">
                  <label htmlFor={`l-${league.league_id}`} className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                    <span className={`truncate ${league.tracked ? "" : "text-muted"}`}>{league.name}</span>
                    {league.is_commissioner === 0 && (
                      <span className="rounded bg-surface-elevated px-1.5 py-0.5 text-xs text-muted">não é sua</span>
                    )}
                  </label>
                  <input
                    id={`l-${league.league_id}`}
                    type="checkbox"
                    checked={!!league.tracked}
                    onChange={() => toggleTracked(league)}
                    className="h-5 w-5 accent-[var(--primary)]"
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className={card}>
        <h2 className="text-xl font-semibold">Aparência</h2>
        <ThemeToggle />
      </section>

      <section className="space-y-2 rounded-xl border border-border bg-surface p-5 text-sm text-muted">
        <h2 className="text-base font-medium text-foreground">Como funciona</h2>
        <p>
          Transações, escalações e jogadores em bye são avaliados desde a semana 1 da temporada atual — esse dado já
          existe na API do Sleeper.
        </p>
        <p>
          O aviso de jogador inativo (OUT/NA) só passa a valer a partir de agora: o Sleeper não guarda histórico de
          status de lesão, então a aplicação captura isso sozinha a cada 2 horas enquanto estiver rodando. Só conta
          como erro quando o status já estava OUT/NA antes do dia do jogo do time dele; os casos ambíguos vão para a
          página Revisões.
        </p>
        <p>Também avisamos quando o manager deixou uma posição titular vazia no lineup.</p>
      </section>
    </div>
  );
}
