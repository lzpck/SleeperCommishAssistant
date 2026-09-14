"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import FlagBadge from "@/app/components/FlagBadge";
import type { FlagLevel, ManagerFlag } from "@/lib/types";

type LeagueDetail = {
  league_id: string;
  name: string;
  season: string;
  total_rosters: number;
  tracking_started_at: string;
  last_synced_at: string | null;
};

type ApiResponse = {
  league: LeagueDetail;
  managers: ManagerFlag[];
};

const LEVEL_ORDER: FlagLevel[] = ["inactive", "suspicious", "ok"];

export default function LeagueDashboardRoute() {
  const { leagueId } = useParams<{ leagueId: string }>();
  return <LeagueDashboard key={leagueId} leagueId={leagueId} />;
}

function LeagueDashboard({ leagueId }: { leagueId: string }) {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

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

  async function submitReview(
    rosterId: number,
    week: number,
    playerId: string,
    decision: "confirmed" | "clear",
  ) {
    setReviewError(null);
    try {
      const postRes = await fetch(`/api/leagues/${leagueId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rosterId, week, playerId, decision }),
      });
      if (!postRes.ok) {
        throw new Error(`Falha ao salvar (status ${postRes.status}).`);
      }
      const res = await fetch(`/api/leagues/${leagueId}`);
      if (!res.ok) {
        throw new Error(`Falha ao atualizar (status ${res.status}).`);
      }
      const json = (await res.json()) as ApiResponse;
      setData(json);
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : "Não foi possível salvar a revisão.",
      );
    }
  }

  const loading = !data && !notFound;

  if (loading) {
    return <p className="text-muted text-sm">Carregando…</p>;
  }

  if (notFound || !data) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-6 text-sm text-muted">
        Liga não encontrada. Vá em{" "}
        <a href="/settings" className="text-accent underline">
          Configurações
        </a>{" "}
        e clique em &quot;Sincronizar agora&quot;.
      </div>
    );
  }

  const counts = data.managers.reduce(
    (acc, m) => {
      acc[m.level]++;
      return acc;
    },
    { ok: 0, suspicious: 0, inactive: 0 } as Record<FlagLevel, number>,
  );

  return (
    <div className="space-y-6">
      {reviewError && (
        <div className="rounded-xl border border-inactive/30 bg-inactive-soft px-4 py-2 text-sm text-inactive">
          {reviewError}
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {data.league.name}
          </h1>
          <p className="text-sm text-muted mt-1">
            Temporada {data.league.season} · {data.league.total_rosters} times
            {data.league.last_synced_at && (
              <>
                {" "}
                · última atualização{" "}
                {new Date(data.league.last_synced_at).toLocaleString("pt-BR")}
              </>
            )}
          </p>
        </div>
        <div className="flex gap-2 text-xs">
          <span className="rounded-full border border-ok/30 bg-ok-soft px-3 py-1 text-ok">
            {counts.ok} participando
          </span>
          <span className="rounded-full border border-suspicious/30 bg-suspicious-soft px-3 py-1 text-suspicious">
            {counts.suspicious} suspeitos
          </span>
          <span className="rounded-full border border-inactive/30 bg-inactive-soft px-3 py-1 text-inactive">
            {counts.inactive} não participando
          </span>
        </div>
      </div>

      <div className="space-y-3">
        {LEVEL_ORDER.flatMap((level) =>
          data.managers.filter((m) => m.level === level),
        ).map((manager) => {
          const isExpanded = expanded === manager.rosterId;
          return (
            <div
              key={manager.rosterId}
              className="rounded-2xl border border-border bg-surface overflow-hidden transition-colors hover:border-accent/40"
            >
              <button
                onClick={() =>
                  setExpanded(isExpanded ? null : manager.rosterId)
                }
                className="w-full flex items-center gap-3 p-4 text-left"
              >
                {manager.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`https://sleepercdn.com/avatars/thumbs/${manager.avatar}`}
                    alt=""
                    className="w-10 h-10 rounded-full border border-border object-cover"
                  />
                ) : (
                  <span className="w-10 h-10 rounded-full bg-surface-elevated border border-border grid place-items-center text-xs text-muted">
                    ?
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-foreground truncate">
                    {manager.teamName}
                  </p>
                  <p className="text-xs text-muted truncate">
                    {manager.displayName}
                  </p>
                </div>
                <FlagBadge level={manager.level} />
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className={`text-muted shrink-0 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              {isExpanded && (
                <div className="border-t border-border bg-surface-elevated/50 p-4 space-y-3 text-sm">
                  <ul className="space-y-1.5 text-muted">
                    {manager.reasons.map((reason, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="text-accent">•</span>
                        {reason}
                      </li>
                    ))}
                  </ul>

                  {manager.pendingReviewStarters.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-border">
                      <p className="text-xs font-medium text-suspicious">
                        Revisão pendente — não dá pra saber se já estava fora antes do jogo:
                      </p>
                      {manager.pendingReviewStarters.map((item) => (
                        <div
                          key={`${item.week}-${item.playerId}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2"
                        >
                          <span className="text-foreground">
                            {item.playerName} — semana {item.week}
                          </span>
                          <div className="flex gap-2">
                            <button
                              onClick={() =>
                                submitReview(
                                  manager.rosterId,
                                  item.week,
                                  item.playerId,
                                  "confirmed",
                                )
                              }
                              className="rounded-full border border-inactive/30 bg-inactive-soft px-3 py-1 text-xs text-inactive"
                            >
                              Já estava Out
                            </button>
                            <button
                              onClick={() =>
                                submitReview(
                                  manager.rosterId,
                                  item.week,
                                  item.playerId,
                                  "clear",
                                )
                              }
                              className="rounded-full border border-ok/30 bg-ok-soft px-3 py-1 text-xs text-ok"
                            >
                              Não foi erro
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-border">
                    <Stat label="Semanas rastreadas" value={manager.weeksTracked} />
                    <Stat
                      label="Semanas sem trocar lineup"
                      value={manager.consecutiveStaticWeeks}
                    />
                    <Stat
                      label="Transações na temporada"
                      value={manager.transactionsTotal}
                    />
                    <Stat label="Bye escalado" value={manager.byeStarterWeeks.length} />
                    <Stat
                      label="Jogador inativo (OUT/NA)"
                      value={manager.inactiveStarterWeeks.length}
                    />
                    <Stat
                      label="Posição vazia"
                      value={manager.emptyStarterWeeks.length}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-lg font-semibold text-foreground">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
