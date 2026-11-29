"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Avatar from "@/app/components/Avatar";
import FlagBadge from "@/app/components/FlagBadge";
import Icon from "@/app/components/Icon";
import { formatAgo, useNow } from "@/app/components/useNow";
import type { FlagLevel, ManagerFlag } from "@/lib/types";

type LeagueDetail = {
  league_id: string;
  name: string;
  season: string;
  total_rosters: number;
  last_synced_at: string | null;
};

type ApiResponse = {
  league: LeagueDetail;
  managers: ManagerFlag[];
  currentWeek: number | null;
  uncoveredWeeks: number[];
};

const STALE_SYNC_MS = 3 * 60 * 60 * 1000;
const LEVEL_RANK: Record<FlagLevel, number> = { inactive: 0, suspicious: 1, ok: 2 };

type Sort = "status" | "team" | "wins" | "points";
type Filter = FlagLevel | "all";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "inactive", label: "Não participando" },
  { key: "suspicious", label: "Em observação" },
  { key: "ok", label: "Participando" },
];

const SORTS: Record<Sort, (a: ManagerFlag, b: ManagerFlag) => number> = {
  status: (a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || a.teamName.localeCompare(b.teamName),
  team: (a, b) => a.teamName.localeCompare(b.teamName),
  wins: (a, b) => (b.wins ?? -1) - (a.wins ?? -1) || (b.fpts ?? 0) - (a.fpts ?? 0),
  points: (a, b) => (b.fpts ?? -1) - (a.fpts ?? -1),
};

export default function LeagueDashboardRoute() {
  const { leagueId } = useParams<{ leagueId: string }>();
  return <LeagueDashboard key={leagueId} leagueId={leagueId} />;
}

function Signal({ label, n }: { label: string; n: number }) {
  if (n === 0) return null;
  return (
    <span className="rounded bg-surface-elevated px-1.5 py-0.5 font-mono text-xs text-muted">
      {label} {n}
    </span>
  );
}

function LeagueDashboard({ leagueId }: { leagueId: string }) {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("status");
  const now = useNow();

  useEffect(() => {
    let ignore = false;
    fetch(`/api/leagues/${leagueId}`).then(async (res) => {
      if (ignore) return;
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      const json = (await res.json()) as ApiResponse;
      if (!ignore) setData(json);
    });
    return () => {
      ignore = true;
    };
  }, [leagueId]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: 0, ok: 0, suspicious: 0, inactive: 0 };
    for (const m of data?.managers ?? []) {
      c.all++;
      c[m.level]++;
    }
    return c;
  }, [data]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.managers ?? [])
      .filter((m) => filter === "all" || m.level === filter)
      .filter((m) => !q || `${m.teamName} ${m.displayName}`.toLowerCase().includes(q))
      .sort(SORTS[sort]);
  }, [data, query, filter, sort]);

  if (notFound) {
    return (
      <div className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">
        Liga não encontrada ou não acompanhada. Veja em{" "}
        <Link href="/settings" className="text-primary-text underline">
          Configurações
        </Link>
        .
      </div>
    );
  }
  if (!data) return <p className="text-sm text-muted">Carregando…</p>;

  const lastSynced = data.league.last_synced_at ? new Date(data.league.last_synced_at).getTime() : null;
  const stale = lastSynced !== null && now > 0 && now - lastSynced > STALE_SYNC_MS;
  const pending = new Set(
    data.managers.flatMap((m) =>
      m.reviewStarters.filter((r) => r.verdict === "needs_review").map((r) => `${r.week}:${r.playerId}`),
    ),
  ).size;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight">{data.league.name}</h1>
        <p className="text-sm text-muted">
          Temporada {data.league.season} · {data.league.total_rosters} times
          {lastSynced !== null && <> · atualizado {formatAgo(lastSynced, now)}</>}
        </p>
        {stale && (
          <p className="flex items-center gap-1.5 text-xs text-suspicious">
            <Icon name="alert" size={14} /> Dados defasados — use Atualizar.
          </p>
        )}
        {data.currentWeek && (
          <p className="text-xs text-muted">Semana {data.currentWeek} em andamento: ainda não avaliada.</p>
        )}
        {data.uncoveredWeeks.length > 0 && (
          <p className="text-xs text-muted">
            Sem snapshots de status nas semanas {data.uncoveredWeeks.join(", ")} (app desligado): jogadores OUT/NA
            dessas semanas ficam para revisão manual.
          </p>
        )}
      </div>

      {pending > 0 && (
        <Link
          href="/reviews"
          className="flex items-center gap-2 rounded-xl border border-accent/40 bg-accent-soft px-4 py-3 text-sm text-accent"
        >
          <Icon name="review" />
          {pending} {pending === 1 ? "jogador aguarda" : "jogadores aguardam"} revisão nesta liga
          <Icon name="chevronRight" className="ml-auto" />
        </Link>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Buscar manager ou time"
            placeholder="Buscar manager ou time"
            className="w-full rounded-lg border border-border bg-surface py-2 pl-9 pr-3 text-sm outline-none transition-colors focus:border-ring"
          />
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
          aria-label="Ordenar por"
          className="rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-ring"
        >
          <option value="status">Ordenar: status</option>
          <option value="team">Ordenar: time (A–Z)</option>
          <option value="wins">Ordenar: vitórias</option>
          <option value="points">Ordenar: pontos</option>
        </select>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por status">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`rounded-full border px-3 py-1 text-xs transition-colors ${
              filter === f.key
                ? "border-primary bg-primary/15 text-primary-text"
                : "border-border text-muted hover:text-foreground"
            }`}
          >
            {f.label} <span className="font-mono tabular-nums">{counts[f.key]}</span>
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        <div className="hidden grid-cols-[minmax(0,1fr)_9rem_5rem_5rem_minmax(0,14rem)_1rem] gap-3 border-b border-border px-4 py-2 text-xs font-medium uppercase tracking-wide text-muted md:grid">
          <span>Manager</span>
          <span>Status</span>
          <span>V-D-E</span>
          <span>Pontos</span>
          <span>Alertas</span>
          <span />
        </div>
        {rows.length === 0 && <p className="p-6 text-center text-sm text-muted">Nenhum manager encontrado.</p>}
        <ul className="divide-y divide-border">
          {rows.map((m) => (
            <li key={m.rosterId}>
              <Link
                href={`/leagues/${leagueId}/managers/${m.rosterId}`}
                className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-elevated md:grid-cols-[minmax(0,1fr)_9rem_5rem_5rem_minmax(0,14rem)_1rem]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Avatar avatar={m.avatar} name={m.displayName} size={36} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{m.teamName}</span>
                    <span className="block truncate text-xs text-muted">{m.displayName}</span>
                  </span>
                </span>
                <FlagBadge level={m.level} />
                <span className="hidden font-mono text-sm tabular-nums md:block">
                  {m.wins === null ? "—" : `${m.wins}-${m.losses}${m.ties ? `-${m.ties}` : ""}`}
                </span>
                <span className="hidden font-mono text-sm tabular-nums md:block">
                  {m.fpts === null ? "—" : m.fpts.toFixed(1)}
                </span>
                <span className="hidden flex-wrap gap-1 md:flex">
                  <Signal label="Bye" n={m.byeStarterWeeks.length} />
                  <Signal label="Inativo" n={m.inactiveStarterWeeks.length} />
                  <Signal label="Vazia" n={m.emptyStarterWeeks.length} />
                  <Signal label="Parado" n={m.consecutiveStaticWeeks >= 2 ? m.consecutiveStaticWeeks : 0} />
                </span>
                <Icon name="chevronRight" className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
