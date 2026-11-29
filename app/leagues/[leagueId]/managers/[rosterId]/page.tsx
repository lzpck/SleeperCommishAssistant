"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Avatar from "@/app/components/Avatar";
import FlagBadge from "@/app/components/FlagBadge";
import Icon, { type IconName } from "@/app/components/Icon";
import { WEEK_LABEL, weekIssues, weekState, type WeekState } from "@/lib/weekIssues";
import type { FlagLevel, ManagerFlag, RosterPlayer } from "@/lib/types";

type Profile = {
  league: { leagueId: string; name: string; season: string };
  manager: ManagerFlag;
  roster: RosterPlayer[];
  message: string | null;
};

type LoadState = { kind: "loading" } | { kind: "notfound" } | { kind: "error" } | { kind: "ready"; data: Profile };

const WEEK_CLASSES: Record<WeekState, string> = {
  ok: "border-ok/40 bg-ok-soft text-ok",
  inactive: "border-inactive/40 bg-inactive-soft text-inactive",
  bye: "border-suspicious/40 bg-suspicious-soft text-suspicious",
  empty: "border-dashed border-suspicious/60 bg-suspicious-soft text-suspicious",
  review: "border-accent/40 bg-accent-soft text-accent",
  none: "border-border text-muted",
};

const WEEK_ICON: Record<WeekState, IconName> = { ok: "check", inactive: "x", bye: "alert", empty: "slot", review: "review", none: "minus" };

// A full tinted border, never a side stripe: the box carries the level, the badge inside names it.
const VERDICT_BOX: Record<FlagLevel, string> = {
  ok: "border-ok/30 bg-ok-soft",
  suspicious: "border-suspicious/30 bg-suspicious-soft",
  inactive: "border-inactive/30 bg-inactive-soft",
};

const POSITION_ORDER = ["QB", "RB", "WR", "TE", "K", "DEF", "DL", "LB", "DB"];
const positionRank = (p: string) => {
  const i = POSITION_ORDER.indexOf(p);
  return i === -1 ? POSITION_ORDER.length : i;
};

const retryClasses =
  "inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-on-primary transition-opacity hover:opacity-90";

export default function ManagerProfileRoute() {
  const { leagueId, rosterId } = useParams<{ leagueId: string; rosterId: string }>();
  return <ManagerProfile key={`${leagueId}-${rosterId}`} leagueId={leagueId} rosterId={rosterId} />;
}

// Same footprint as the loaded page, so nothing jumps when data arrives.
function Skeleton() {
  const block = "animate-[pulse-soft_1.6s_ease-in-out_infinite] rounded-xl bg-surface-elevated";
  return (
    <div className="space-y-6" role="status" aria-label="Carregando manager">
      <div className={`${block} h-5 w-32`} />
      <div className="flex items-center gap-4">
        <div className={`${block} h-14 w-14 rounded-full`} />
        <div className="space-y-2">
          <div className={`${block} h-7 w-56 max-w-full`} />
          <div className={`${block} h-4 w-40`} />
        </div>
      </div>
      <div className={`${block} h-56`} />
      <div className={`${block} h-40`} />
    </div>
  );
}

function ManagerProfile({ leagueId, rosterId }: { leagueId: string; rosterId: string }) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<string | null>(null);
  const [copy, setCopy] = useState<"idle" | "done" | "failed">("idle");

  useEffect(() => {
    let ignore = false;
    fetch(`/api/leagues/${leagueId}/managers/${rosterId}`)
      .then(async (res) => {
        if (ignore) return;
        if (res.status === 404) return setState({ kind: "notfound" });
        if (!res.ok) throw new Error();
        const data = (await res.json()) as Profile;
        if (!ignore) setState({ kind: "ready", data });
      })
      .catch(() => {
        if (!ignore) setState({ kind: "error" });
      });
    return () => {
      ignore = true;
    };
  }, [leagueId, rosterId, attempt]);

  const readyData = state.kind === "ready" ? state.data : null;
  useEffect(() => {
    if (!readyData) return;
    const previous = document.title;
    document.title = `${readyData.manager.teamName} · ${readyData.league.name}`;
    return () => {
      document.title = previous;
    };
  }, [readyData]);

  if (state.kind === "loading") return <Skeleton />;
  if (state.kind !== "ready") {
    const missing = state.kind === "notfound";
    return (
      <div className="flex flex-col items-start gap-3 rounded-xl border border-border bg-surface p-6" role="alert">
        <p className="text-sm">
          {missing ? "Manager não encontrado nesta liga." : "Não foi possível carregar este manager."}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {!missing && (
            <button
              onClick={() => {
                setState({ kind: "loading" });
                setAttempt((a) => a + 1);
              }}
              className={retryClasses}
            >
              <Icon name="refresh" /> Tentar de novo
            </button>
          )}
          <Link href={`/leagues/${leagueId}`} className="inline-flex items-center gap-1 text-sm text-primary-text underline">
            <Icon name="chevronLeft" /> Voltar para a liga
          </Link>
        </div>
      </div>
    );
  }

  const { manager: m, league, roster, message } = state.data;
  const lastWeek = Math.max(0, ...m.trackedWeeks);
  const weeks = Array.from({ length: lastWeek }, (_, i) => i + 1);
  const issuesByWeek = new Map(weeks.map((w) => [w, weekIssues(m, w)]));
  const problemWeeks = weeks.filter((w) => issuesByWeek.get(w)!.length > 0);
  const pending = m.reviewStarters.filter((r) => r.verdict === "needs_review").length;
  const legend = [...new Set(weeks.map((w) => weekState(m, w)))];
  const text = draft ?? message ?? "";

  const stats: [string, string][] = [
    ["Semanas avaliadas", String(m.weeksTracked)],
    ["Semanas com lineup parado", String(m.consecutiveStaticWeeks)],
    ["Transações na temporada", String(m.transactionsTotal)],
  ];
  const byPosition = Object.entries(
    roster.reduce<Record<string, RosterPlayer[]>>((acc, p) => {
      (acc[p.position ?? "—"] ??= []).push(p);
      return acc;
    }, {}),
  ).sort(([a], [b]) => positionRank(a) - positionRank(b) || a.localeCompare(b));

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(text);
      setCopy("done");
    } catch {
      setCopy("failed");
    }
    setTimeout(() => setCopy("idle"), 2500);
  }

  return (
    <div className="space-y-6">
      <nav aria-label="Navegação estrutural">
        <Link href={`/leagues/${league.leagueId}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground">
          <Icon name="chevronLeft" /> {league.name}
        </Link>
      </nav>

      <header className="flex items-center gap-4">
        <Avatar avatar={m.avatar} name={m.displayName} size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="text-balance break-words text-[28px] font-semibold leading-tight tracking-tight">{m.teamName}</h1>
          <p className="text-sm text-muted">{m.displayName} · {league.name}</p>
        </div>
      </header>

      <section className={`space-y-4 rounded-xl border p-4 ${VERDICT_BOX[m.level]}`}>
        <h2 className="sr-only">Por que este status</h2>
        <FlagBadge level={m.level} large />
        <ul className="space-y-1.5 text-sm">
          {m.reasons.map((reason) => (
            <li key={reason} className="flex gap-2">
              <Icon name="chevronRight" size={14} className="mt-1 shrink-0" />
              {reason}
            </li>
          ))}
        </ul>

        {m.reviewStarters.length > 0 && (
          <Link
            href="/reviews"
            className="inline-flex items-center gap-2 rounded-lg border border-accent/40 bg-surface px-3 py-2 text-sm font-medium text-accent hover:bg-surface-elevated"
          >
            <Icon name="review" />
            {pending > 0 ? `Decidir ${pending} ${pending === 1 ? "revisão pendente" : "revisões pendentes"}` : "Ver em Revisões"}
          </Link>
        )}

        {message && (
          <div className="space-y-2 border-t border-border pt-4">
            <label htmlFor="nudge" className="text-sm font-medium">Mensagem para o chat da liga</label>
            <textarea
              id="nudge"
              value={text}
              onChange={(e) => setDraft(e.target.value)}
              className="field-sizing-content min-h-20 w-full resize-y rounded-lg border border-border bg-surface p-3 text-sm"
            />
            {pending > 0 && (
              <p className="text-sm text-muted">Itens a confirmar ficam fora da mensagem até você decidir.</p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button onClick={copyMessage} className={retryClasses}>
                <Icon name={copy === "done" ? "check" : "copy"} />
                {copy === "done" ? "Copiado!" : "Copiar mensagem"}
              </button>
              {draft !== null && draft !== message && (
                <button onClick={() => setDraft(null)} className="text-sm text-primary-text underline">
                  Restaurar texto original
                </button>
              )}
              {copy === "failed" && <span className="text-sm text-inactive" role="status">Não foi possível copiar. Selecione o texto e copie manualmente.</span>}
            </div>
          </div>
        )}

        <dl className="grid grid-cols-3 gap-4 border-t border-border pt-4 sm:flex sm:flex-wrap sm:gap-x-8">
          {stats.map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="font-mono text-xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">
          {weeks.length === 0
            ? "Nenhuma semana avaliada ainda"
            : problemWeeks.length === 0
              ? "Nenhuma semana com problema"
              : `${problemWeeks.length} de ${weeks.length} ${weeks.length === 1 ? "semana" : "semanas"} com problema`}
        </h2>
        {weeks.length > 0 && (
          <>
            <ol className="flex flex-wrap gap-2">
              {weeks.map((week) => {
                const state = weekState(m, week);
                const label = WEEK_LABEL[state];
                const cell = `flex w-14 flex-col items-center gap-1 rounded-lg border py-2 ${WEEK_CLASSES[state]}`;
                const inner = (
                  <>
                    <span className="font-mono text-xs tabular-nums">S{week}</span>
                    <Icon name={WEEK_ICON[state]} size={16} />
                    <span className="sr-only">Semana {week}: {label}</span>
                  </>
                );
                return (
                  <li key={week}>
                    {issuesByWeek.get(week)!.length > 0 ? (
                      <a
                        href={`#semana-${week}`}
                        className={`${cell} hover:brightness-125 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`}
                      >
                        {inner}
                      </a>
                    ) : (
                      <div className={cell}>{inner}</div>
                    )}
                  </li>
                );
              })}
            </ol>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
              {legend.map((s) => (
                <li key={s} className="inline-flex items-center gap-1.5">
                  <Icon name={WEEK_ICON[s]} size={14} /> {WEEK_LABEL[s]}
                </li>
              ))}
            </ul>
          </>
        )}

        {problemWeeks.length > 0 && (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface px-4">
            {problemWeeks.map((week) => (
              <li key={week} id={`semana-${week}`} className="flex scroll-mt-4 gap-4 py-3 target:bg-surface-elevated">
                <span className="w-9 shrink-0 pt-0.5 font-mono text-sm font-medium tabular-nums">S{week}</span>
                <div className="min-w-0 flex-1 space-y-2">
                  {issuesByWeek.get(week)!.map((i) => (
                    <div key={i.key} className="space-y-0.5">
                      <p className="flex flex-wrap items-center gap-x-2 text-sm">
                        <span className={`inline-flex items-center gap-1 font-medium ${i.tone}`}>
                          <Icon name={i.icon} size={14} /> {i.label}
                        </span>
                        {i.player && <span>{i.player}</span>}
                      </p>
                      {i.detail && <p className="text-sm text-muted">{i.detail}</p>}
                    </div>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <details className="group rounded-xl border border-border bg-surface">
        <summary className="flex cursor-pointer list-none items-center gap-2 p-4 text-xl font-semibold [&::-webkit-details-marker]:hidden">
          <Icon name="chevronRight" className="transition-transform group-open:rotate-90" />
          Elenco{roster.length > 0 && <span className="text-sm font-normal text-muted">{roster.length} jogadores</span>}
        </summary>
        <div className="p-4 pt-0">
          {roster.length === 0 ? (
            <p className="text-sm text-muted">Elenco indisponível — atualize os dados.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {byPosition.map(([position, players]) => (
                <div key={position}>
                  <h3 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted">{position}</h3>
                  <ul className="space-y-0.5 text-sm">
                    {players.map((p) => (
                      <li key={p.playerId} className="flex justify-between gap-2">
                        <span className="truncate">{p.name}</span>
                        <span className="font-mono text-xs text-muted">{p.team ?? "FA"}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
