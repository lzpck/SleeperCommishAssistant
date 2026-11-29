"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Avatar from "@/app/components/Avatar";
import FlagBadge from "@/app/components/FlagBadge";
import Icon from "@/app/components/Icon";
import { useOverview } from "@/app/components/OverviewProvider";
import { formatAgo, useNow } from "@/app/components/useNow";
import { pendingReviewKeys, signalsOf, type SignalSpec } from "@/lib/signals";
import { INACTIVE_STATIC_WEEKS, SUSPICIOUS_STATIC_WEEKS } from "@/lib/thresholds";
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

const LEGEND: { label: string; text: string }[] = [
  { label: "Lineup parado", text: `Lineup sem alterações por semanas seguidas e sem transações. ${SUSPICIOUS_STATIC_WEEKS} semanas põe em observação; ${INACTIVE_STATIC_WEEKS} vira não participando.` },
  { label: "Bye escalado", text: "Titular que estava em bye na semana." },
  { label: "OUT/NA escalado", text: "Titular com status OUT ou NA capturado antes do dia do jogo." },
  { label: "Slot vazio", text: "Posição titular sem jogador." },
  { label: "Aguarda revisão", text: "Possível OUT/NA sem confirmação. Você dá o veredito em Revisões." },
];

export default function LeagueDashboardRoute() {
  const { leagueId } = useParams<{ leagueId: string }>();
  return <LeagueDashboard key={leagueId} leagueId={leagueId} />;
}

function Signals({ list, className = "" }: { list: SignalSpec[]; className?: string }) {
  return (
    <span className={`flex-wrap gap-1 ${className}`}>
      {list.map((s) => (
        <span
          key={s.key}
          title={s.title}
          className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs ${s.review ? "bg-accent-soft text-accent" : "bg-surface-elevated text-foreground"}`}
        >
          {s.text}
        </span>
      ))}
    </span>
  );
}

function SkeletonRows() {
  return (
    <div role="status" aria-label="Carregando liga" className="space-y-5">
      <div className="h-9 w-64 max-w-full animate-[pulse-soft_1.5s_ease-in-out_infinite] rounded-lg bg-surface-elevated" />
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex min-h-14 items-center gap-3 border-b border-border px-4 last:border-b-0">
            <div className="h-9 w-9 animate-[pulse-soft_1.5s_ease-in-out_infinite] rounded-full bg-surface-elevated" />
            <div className="h-4 w-40 animate-[pulse-soft_1.5s_ease-in-out_infinite] rounded bg-surface-elevated" />
          </div>
        ))}
      </div>
    </div>
  );
}

function LeagueDashboard({ leagueId }: { leagueId: string }) {
  const router = useRouter();
  const { overview, sync, syncing } = useOverview();
  const [data, setData] = useState<ApiResponse | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("status");
  const now = useNow();

  useEffect(() => {
    let ignore = false;
    fetch(`/api/leagues/${leagueId}`)
      .then(async (res) => {
        if (ignore) return;
        if (res.status === 404) {
          setNotFound(true);
          return;
        }
        if (!res.ok) throw new Error();
        const json = (await res.json()) as ApiResponse;
        if (!ignore) setData(json);
      })
      .catch(() => {
        if (!ignore) setFailed(true);
      });
    return () => {
      ignore = true;
    };
  }, [leagueId, attempt]);

  const retry = () => {
    setFailed(false);
    setAttempt((a) => a + 1);
  };
  // The sidebar's sync doesn't refetch this page's data, so reload it here once the sync settles.
  const syncAndReload = async () => {
    await sync();
    retry();
  };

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
      .sort(SORTS[sort])
      .map((m) => ({ m, signals: signalsOf(m) }));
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
  if (!data && failed) {
    return (
      <div role="alert" className="space-y-3 rounded-xl border border-border bg-surface p-6 text-sm">
        <p className="text-foreground">Não foi possível carregar esta liga.</p>
        <button
          onClick={retry}
          className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-on-primary transition-opacity hover:opacity-90"
        >
          Tentar de novo
        </button>
      </div>
    );
  }
  if (!data) return <SkeletonRows />;

  const lastSynced = data.league.last_synced_at ? new Date(data.league.last_synced_at).getTime() : null;
  const stale = lastSynced !== null && now > 0 && now - lastSynced > STALE_SYNC_MS;
  const pending = pendingReviewKeys(data.managers).size;
  // Until the overview loads, hold the select's place with the current league so the page doesn't jump on phones.
  const leagues = overview?.leagues ?? [{ leagueId, name: data.league.name }];
  const showSwitcher = !overview || leagues.length > 1;
  const attention = counts.inactive + counts.suspicious;
  const summary =
    attention === 0
      ? "Nenhum manager com sinais de baixo engajamento."
      : `${attention} de ${counts.all} managers com sinais${counts.inactive > 0 ? `, ${counts.inactive} sem participar` : ""}.`;
  const notes = (data.currentWeek ? 1 : 0) + (data.uncoveredWeeks.length > 0 ? 1 : 0);

  return (
    <div className="space-y-5">
      {showSwitcher && (
        <select
          value={leagueId}
          disabled={!overview}
          onChange={(e) => router.push(`/leagues/${e.target.value}`)}
          aria-label="Trocar de liga"
          className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-ring lg:hidden"
        >
          {leagues.map((l) => (
            <option key={l.leagueId} value={l.leagueId}>
              {l.name}
            </option>
          ))}
        </select>
      )}

      <div className="space-y-1">
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight">{data.league.name}</h1>
        <p className="text-base font-medium">{summary}</p>
        <p className="text-sm text-muted">
          Temporada {data.league.season} · {data.league.total_rosters} times
          {lastSynced !== null && <> · atualizado {formatAgo(lastSynced, now)}</>}
        </p>
        {stale && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-suspicious">
            <Icon name="alert" size={14} /> Dados defasados.
            <button
              onClick={syncAndReload}
              disabled={syncing}
              className="underline underline-offset-2 disabled:opacity-50"
            >
              {syncing ? "Atualizando…" : "Atualizar agora"}
            </button>
          </p>
        )}
      </div>

      {failed && (
        <p role="alert" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-inactive">
          <Icon name="alert" size={14} /> Não foi possível atualizar a lista.
          <button onClick={retry} className="underline underline-offset-2">
            Tentar de novo
          </button>
        </p>
      )}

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
            className="w-full rounded-lg border border-border bg-surface py-2 pl-9 pr-3 text-sm outline-none transition-colors placeholder:text-muted focus:border-ring"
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
        <div className="hidden grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_9.5rem_4.5rem_4.5rem_1rem] gap-3 border-b border-border px-4 py-2 text-xs font-medium uppercase tracking-wide text-muted md:grid">
          <span>Manager</span>
          <span>Motivos</span>
          <span>Status</span>
          <span>V-D-E</span>
          <span>Pontos</span>
          <span />
        </div>
        {rows.length === 0 && <p className="p-6 text-center text-sm text-muted">Nenhum manager encontrado.</p>}
        <ul className="divide-y divide-border">
          {rows.map(({ m, signals }) => (
            <li key={m.rosterId}>
              <Link
                href={`/leagues/${leagueId}/managers/${m.rosterId}`}
                className={`grid min-h-14 grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-elevated md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_9.5rem_4.5rem_4.5rem_1rem] ${
                  m.level === "inactive" ? "bg-inactive-soft" : ""
                }`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Avatar avatar={m.avatar} name={m.displayName} size={36} />
                  <span className="block min-w-0">
                    <span className={`block truncate ${m.level === "ok" ? "" : "font-medium"}`}>{m.teamName}</span>
                    <span className="block truncate text-xs text-muted">{m.displayName}</span>
                  </span>
                </span>
                {signals.length > 0 ? (
                  <Signals list={signals} className="hidden md:flex" />
                ) : (
                  <span className="hidden text-sm text-muted md:block" aria-label="Sem sinais">
                    —
                  </span>
                )}
                <FlagBadge level={m.level} />
                <span className="hidden font-mono text-sm tabular-nums md:block">
                  {m.wins === null ? "—" : `${m.wins}-${m.losses}${m.ties ? `-${m.ties}` : ""}`}
                </span>
                <span className="hidden font-mono text-sm tabular-nums md:block">
                  {m.fpts === null ? "—" : m.fpts.toFixed(1)}
                </span>
                <Icon name="chevronRight" className="text-muted" />
                {signals.length > 0 && <Signals list={signals} className="col-span-3 flex pl-12 md:hidden" />}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <details className="rounded-xl border border-border bg-surface px-4 py-3 text-sm">
        <summary className="text-muted">
          Legenda e contexto dos dados
          {notes > 0 && ` · ${notes} aviso${notes > 1 ? "s" : ""}`}
        </summary>
        <div className="mt-3 space-y-4">
          {notes > 0 && (
            <ul className="space-y-1 text-muted">
              {data.currentWeek && <li>Semana {data.currentWeek} em andamento: ainda não avaliada.</li>}
              {data.uncoveredWeeks.length > 0 && (
                <li>
                  Sem snapshots de status nas semanas {data.uncoveredWeeks.join(", ")} (app desligado): jogadores
                  OUT/NA dessas semanas ficam para revisão manual.
                </li>
              )}
            </ul>
          )}
          <dl className="space-y-2">
            {LEGEND.map((l) => (
              <div key={l.label}>
                <dt className="font-medium">{l.label}</dt>
                <dd className="text-muted">{l.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </details>
    </div>
  );
}
