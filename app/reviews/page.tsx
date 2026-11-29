"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Icon from "@/app/components/Icon";
import { useOverview } from "@/app/components/OverviewProvider";
import type { ReviewGroup, ReviewQueue } from "@/lib/types";

type Tab = "pending" | "decided";
type Decision = "confirmed" | "clear";

function GroupCard({ group, onDecide }: { group: ReviewGroup; onDecide: (g: ReviewGroup, d: Decision) => void }) {
  const leagues = new Set(group.affected.map((a) => a.leagueId)).size;
  const buttons: { decision: Decision; label: string; classes: string; active: string }[] = [
    { decision: "confirmed", label: "Já estava Out", classes: "border-inactive/40 text-inactive", active: "bg-inactive-soft" },
    { decision: "clear", label: "Não foi erro", classes: "border-ok/40 text-ok", active: "bg-ok-soft" },
  ];
  return (
    <li className="space-y-3 rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">
            {group.playerName} <span className="font-normal text-muted">— semana {group.week}</span>
          </p>
          {group.hint && <p className="text-xs text-muted">{group.hint}</p>}
          <p className="mt-1 text-xs text-muted">
            {group.affected.length} {group.affected.length === 1 ? "time" : "times"} em {leagues}{" "}
            {leagues === 1 ? "liga" : "ligas"}
            {group.verdict !== "needs_review" && group.source === "auto" && " · confirmado automaticamente"}
          </p>
        </div>
        <div className="flex gap-2" role="group" aria-label={`Decisão para ${group.playerName}, semana ${group.week}`}>
          {buttons.map((b) => {
            const pressed = group.verdict === b.decision && group.source === "manual";
            return (
              <button
                key={b.decision}
                aria-pressed={pressed}
                onClick={() => onDecide(group, b.decision)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-sm transition-colors hover:bg-surface-elevated ${b.classes} ${pressed ? b.active : ""}`}
              >
                {pressed && <Icon name="check" size={14} />}
                {b.label}
              </button>
            );
          })}
        </div>
      </div>
      <ul className="flex flex-wrap gap-1.5">
        {group.affected.map((a) => (
          <li key={`${a.leagueId}-${a.rosterId}`}>
            <Link
              href={`/leagues/${a.leagueId}/managers/${a.rosterId}`}
              className="inline-block rounded-full border border-border bg-surface-elevated px-2.5 py-0.5 text-xs text-muted transition-colors hover:text-foreground"
            >
              {a.teamName} · {a.leagueName}
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}

export default function ReviewsPage() {
  const { reload } = useOverview();
  const [queue, setQueue] = useState<ReviewQueue | null>(null);
  const [tab, setTab] = useState<Tab>("pending");
  const [week, setWeek] = useState<number | "all">("all");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/reviews");
      if (!res.ok) throw new Error();
      setQueue((await res.json()) as ReviewQueue);
    } catch {
      setError("Não foi possível carregar as revisões.");
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    fetch("/api/reviews")
      .then((res) => (res.ok ? (res.json() as Promise<ReviewQueue>) : Promise.reject()))
      .then((data) => {
        if (!ignore) setQueue(data);
      })
      .catch(() => {
        if (!ignore) setError("Não foi possível carregar as revisões.");
      });
    return () => {
      ignore = true;
    };
  }, []);

  async function decide(group: ReviewGroup, decision: Decision) {
    setError(null);
    const res = await fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ season: group.season, week: group.week, playerId: group.playerId, decision }),
    });
    if (!res.ok) {
      setError(`Falha ao salvar (status ${res.status}).`);
      return;
    }
    await Promise.all([load(), reload()]);
  }

  if (!queue) return <p className="text-sm text-muted">{error ?? "Carregando…"}</p>;

  const list = queue[tab].filter((g) => week === "all" || g.week === week);
  const weeks = [...new Set([...queue.pending, ...queue.decided].map((g) => g.week))].sort((a, b) => a - b);
  const tabs: { key: Tab; label: string }[] = [
    { key: "pending", label: "Pendentes" },
    { key: "decided", label: "Decididas" },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight">Revisões</h1>
        <p className="mt-1 text-sm text-muted">
          Uma decisão por jogador e semana vale para todos os times e ligas que o escalaram.
        </p>
      </div>

      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-xl border border-inactive/30 bg-inactive-soft px-4 py-2 text-sm text-inactive">
          <Icon name="alert" /> {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Estado das revisões" className="flex gap-1 rounded-lg border border-border bg-surface p-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                tab === t.key ? "bg-primary/15 font-medium text-primary-text" : "text-muted hover:text-foreground"
              }`}
            >
              {t.label} <span className="font-mono tabular-nums">{queue[t.key].length}</span>
            </button>
          ))}
        </div>
        <select
          value={week}
          onChange={(e) => setWeek(e.target.value === "all" ? "all" : Number(e.target.value))}
          aria-label="Filtrar por semana"
          className="rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-ring"
        >
          <option value="all">Todas as semanas</option>
          {weeks.map((w) => (
            <option key={w} value={w}>
              Semana {w}
            </option>
          ))}
        </select>
      </div>

      {list.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-center text-sm text-muted">
          {tab === "pending" ? "Nada pendente. Tudo revisado." : "Nenhuma revisão decidida ainda."}
        </p>
      ) : (
        <ul className="space-y-3">
          {list.map((g) => (
            <GroupCard key={`${g.season}-${g.week}-${g.playerId}`} group={g} onDecide={decide} />
          ))}
        </ul>
      )}
    </div>
  );
}
