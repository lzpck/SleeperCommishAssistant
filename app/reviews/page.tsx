"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon from "@/app/components/Icon";
import { useOverview } from "@/app/components/OverviewProvider";
import type { ReviewEvidence, ReviewGroup, ReviewQueue } from "@/lib/types";

type Tab = "pending" | "decided";
type Decision = "confirmed" | "clear";
type Toast = { text: string; undo?: () => void };

const CHIPS_SHOWN = 6;

async function fetchQueue(): Promise<ReviewQueue> {
  const res = await fetch("/api/reviews");
  if (!res.ok) throw new Error();
  return res.json();
}

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const fmtDay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** One plain sentence on what the data shows, so the call can be made without leaving the queue. */
function describeEvidence(e: ReviewEvidence): string {
  const status = e.outStatus ?? "Out";
  if (!e.gameDate) return `Sem data de jogo no calendário. Primeira captura em ${fmtDateTime(e.firstSeenAt)}.`;
  const game = `Jogo em ${fmtDay(e.gameDate)}.`;
  if (e.firstOutAt && e.firstOutAt.slice(0, 10) < e.gameDate) {
    return `${game} ${status} registrado em ${fmtDateTime(e.firstOutAt)}, antes do jogo.`;
  }
  if (e.firstSeenAt.slice(0, 10) >= e.gameDate) {
    return `${game} Primeira captura em ${fmtDateTime(e.firstSeenAt)}, sem registro antes do jogo.`;
  }
  return `${game} Visto antes do jogo sem Out; ${status} só apareceu em ${fmtDateTime(e.firstOutAt ?? e.firstSeenAt)}.`;
}

const OPTIONS: { decision: Decision; label: string; effect: string; key: string }[] = [
  { decision: "confirmed", label: "Já estava Out", effect: "mantém o alerta", key: "1" },
  { decision: "clear", label: "Lesão no jogo", effect: "limpa o alerta", key: "2" },
];

function GroupCard({
  group,
  busy,
  onDecide,
  onRevert,
}: {
  group: ReviewGroup;
  busy: boolean;
  onDecide: (g: ReviewGroup, d: Decision) => void;
  onRevert: (g: ReviewGroup) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const leagues = new Set(group.affected.map((a) => a.leagueId)).size;
  const pending = group.verdict === "needs_review";
  const chips = expanded ? group.affected : group.affected.slice(0, CHIPS_SHOWN);
  const hidden = group.affected.length - chips.length;

  return (
    <li
      tabIndex={pending ? 0 : undefined}
      onKeyDown={(e) => {
        if (!pending || busy || e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return;
        const opt = OPTIONS.find((o) => o.key === e.key);
        if (opt) onDecide(group, opt.decision);
      }}
      className="space-y-3 rounded-xl border border-border bg-surface p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">
            {group.playerName} <span className="font-normal text-muted">— semana {group.week}</span>
          </p>
          {group.evidence && <p className="mt-1 text-sm">{describeEvidence(group.evidence)}</p>}
          {group.hint && <p className="mt-0.5 text-sm text-muted">{group.hint}</p>}
          <p className="mt-1 text-xs text-muted">
            {group.affected.length} {group.affected.length === 1 ? "time" : "times"} em {leagues}{" "}
            {leagues === 1 ? "liga" : "ligas"}
            {group.source === "auto" && !pending && " · confirmado automaticamente pelos dados"}
            {group.source === "manual" && group.decidedAt && ` · decidido em ${fmtDateTime(group.decidedAt)}`}
          </p>
        </div>
        <div
          className="flex w-full gap-2 sm:w-auto"
          role="group"
          aria-label={`Decisão para ${group.playerName}, semana ${group.week}`}
        >
          {OPTIONS.map((o) => {
            const pressed = group.verdict === o.decision && group.source === "manual";
            return (
              <button
                key={o.decision}
                aria-pressed={pressed}
                disabled={busy}
                onClick={() => !pressed && onDecide(group, o.decision)}
                title={pending ? `Atalho: ${o.key} (com o card em foco)` : undefined}
                className={`flex min-h-11 flex-1 flex-col items-start justify-center rounded-lg border px-3 text-left transition-colors hover:bg-surface-elevated disabled:opacity-60 sm:flex-none ${
                  pressed ? "border-primary/40 bg-primary/15 text-primary-text" : "border-border"
                }`}
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-medium">
                  {pressed && <Icon name="check" size={14} />}
                  {o.label}
                </span>
                <span className="text-xs text-muted">{o.effect}</span>
              </button>
            );
          })}
        </div>
      </div>
      <ul className="flex flex-wrap gap-1.5">
        {chips.map((a) => (
          <li key={`${a.leagueId}-${a.rosterId}`} className="max-w-full">
            <Link
              href={`/leagues/${a.leagueId}/managers/${a.rosterId}`}
              className="block max-w-full truncate rounded-full border border-border bg-surface-elevated px-2.5 py-0.5 text-xs text-muted transition-colors hover:text-foreground"
            >
              {a.teamName} · {a.leagueName}
            </Link>
          </li>
        ))}
        {group.affected.length > CHIPS_SHOWN && (
          <li>
            <button
              onClick={() => setExpanded(!expanded)}
              aria-expanded={expanded}
              className="rounded-full px-2.5 py-0.5 text-xs text-primary-text hover:underline"
            >
              {expanded ? "mostrar menos" : `+${hidden} times`}
            </button>
          </li>
        )}
      </ul>
      {group.source === "manual" && (
        <button
          onClick={() => onRevert(group)}
          disabled={busy}
          className="text-xs text-muted underline-offset-2 hover:text-foreground hover:underline disabled:opacity-60"
        >
          Voltar para pendente
        </button>
      )}
    </li>
  );
}

function Skeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Carregando revisões">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-28 animate-pulse rounded-xl border border-border bg-surface" />
      ))}
    </div>
  );
}

export default function ReviewsPage() {
  const { reload } = useOverview();
  const [queue, setQueue] = useState<ReviewQueue | null>(null);
  const [tab, setTab] = useState<Tab>("pending");
  const [week, setWeek] = useState<number | "all" | null>(null); // null until the first load picks a default
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busyKeys, setBusyKeys] = useState<ReadonlySet<string>>(new Set());
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const apply = useCallback((data: ReviewQueue) => {
    setQueue(data);
    // Latest week with pending items, fixed once so the filter doesn't jump while you decide.
    setWeek((w) => w ?? (data.pending.length ? Math.max(...data.pending.map((g) => g.week)) : "all"));
    setLoadFailed(false);
    setError(null);
  }, []);
  const fail = useCallback(() => {
    setLoadFailed(true);
    setError("Não foi possível carregar as revisões. Verifique se o app está rodando e tente de novo.");
  }, []);
  const load = useCallback(() => fetchQueue().then(apply, fail), [apply, fail]);

  useEffect(() => {
    fetchQueue().then(apply, fail);
    return () => clearTimeout(toastTimer.current);
  }, [apply, fail]);

  function showToast(t: Toast) {
    clearTimeout(toastTimer.current);
    setToast(t);
    toastTimer.current = setTimeout(() => setToast(null), 8000);
  }

  const keyOf = (g: ReviewGroup) => `${g.season}-${g.week}-${g.playerId}`;
  const identity = (g: ReviewGroup) => ({ season: g.season, week: g.week, playerId: g.playerId });

  /** One request, then refresh both the queue and the overview that the flags feed. */
  async function send(group: ReviewGroup, method: "POST" | "DELETE", decision?: Decision) {
    const key = keyOf(group);
    const setBusy = (on: boolean) =>
      setBusyKeys((prev) => {
        const next = new Set(prev);
        if (on) next.add(key);
        else next.delete(key);
        return next;
      });
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/reviews", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...identity(group), decision }),
      });
      if (!res.ok) throw new Error();
      await Promise.all([load(), reload()]);
      return true;
    } catch {
      setError("Não foi possível salvar a decisão. Nada foi alterado; tente de novo.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function decide(group: ReviewGroup, decision: Decision) {
    const previous = group.source === "manual" ? (group.verdict as Decision) : null;
    const label = decision === "confirmed" ? "já estava Out" : "lesão no jogo";
    if (!(await send(group, "POST", decision))) return;
    showToast({
      text: `${group.playerName}, semana ${group.week}: ${label}.`,
      undo: async () => {
        setToast(null);
        await send(group, previous ? "POST" : "DELETE", previous ?? undefined);
      },
    });
  }

  async function revert(group: ReviewGroup) {
    if (await send(group, "DELETE")) showToast({ text: `${group.playerName}, semana ${group.week}: voltou para pendente.` });
  }

  const errorBanner = error && (
    <p role="alert" className="flex flex-wrap items-center gap-2 rounded-xl border border-inactive/30 bg-inactive-soft px-4 py-2 text-sm text-inactive">
      <Icon name="alert" /> {error}
      {loadFailed && (
        <button onClick={() => void load()} className="ml-auto rounded-md border border-inactive/40 px-2.5 py-1 hover:bg-surface-elevated">
          Tentar novamente
        </button>
      )}
    </p>
  );

  if (!queue) return errorBanner || <Skeleton />;

  const weeks = [...new Set([...queue.pending, ...queue.decided].map((g) => g.week))].sort((a, b) => a - b);
  const activeWeek = week ?? "all";
  const inWeek = (g: ReviewGroup) => activeWeek === "all" || g.week === activeWeek;
  const counts = { pending: queue.pending.filter(inWeek).length, decided: queue.decided.filter(inWeek).length };
  const list = queue[tab].filter(inWeek);
  const tabs: { key: Tab; label: string }[] = [
    { key: "pending", label: "Pendentes" },
    { key: "decided", label: "Decididas" },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight">Revisões</h1>
        <p className="mt-1 text-sm text-muted">
          Uma decisão por jogador e semana vale para todos os times e ligas que o escalaram. Dá para desfazer logo
          depois ou em &ldquo;Decididas&rdquo;. Com um card em foco, as teclas 1 e 2 decidem.
        </p>
      </div>

      {errorBanner}

      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Estado das revisões" className="flex gap-1 rounded-lg border border-border bg-surface p-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              role="tab"
              id={`tab-${t.key}`}
              aria-selected={tab === t.key}
              aria-controls="reviews-panel"
              onClick={() => setTab(t.key)}
              className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                tab === t.key ? "bg-primary/15 font-medium text-primary-text" : "text-muted hover:text-foreground"
              }`}
            >
              {t.label} <span className="font-mono tabular-nums">{counts[t.key]}</span>
            </button>
          ))}
        </div>
        <select
          value={activeWeek}
          onChange={(e) => setWeek(e.target.value === "all" ? "all" : Number(e.target.value))}
          aria-label="Filtrar por semana"
          className="rounded-lg border border-border bg-surface px-3 py-2 text-sm focus:border-ring"
        >
          <option value="all">Todas as semanas</option>
          {weeks.map((w) => (
            <option key={w} value={w}>
              Semana {w}
            </option>
          ))}
        </select>
      </div>

      <div id="reviews-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {list.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface p-6 text-center text-sm text-muted">
            {tab === "pending" ? (
              <>
                Nada pendente{activeWeek === "all" ? "" : ` na semana ${activeWeek}`}. Tudo revisado.{" "}
                {queue.decided.length > 0 && (
                  <button onClick={() => setTab("decided")} className="text-primary-text underline-offset-2 hover:underline">
                    Ver as {queue.decided.length} decididas
                  </button>
                )}
              </>
            ) : (
              "Nenhuma revisão decidida ainda."
            )}
          </p>
        ) : (
          <ul className="space-y-3">
            {list.map((g) => (
              <GroupCard key={keyOf(g)} group={g} busy={busyKeys.has(keyOf(g))} onDecide={decide} onRevert={revert} />
            ))}
          </ul>
        )}
      </div>

      <div role="status" aria-live="polite" className="fixed inset-x-4 bottom-4 z-50 sm:left-auto sm:right-6 sm:w-96">
        {toast && (
          <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-elevated px-4 py-3 text-sm shadow-lg">
            <Icon name="check" className="shrink-0 text-ok" />
            <span className="min-w-0 flex-1">{toast.text}</span>
            {toast.undo && (
              <button onClick={toast.undo} className="shrink-0 rounded-md px-2 py-1 font-medium text-primary-text hover:underline">
                Desfazer
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
