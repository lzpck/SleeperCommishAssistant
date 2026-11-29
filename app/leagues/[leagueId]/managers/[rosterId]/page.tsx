"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Avatar from "@/app/components/Avatar";
import FlagBadge from "@/app/components/FlagBadge";
import Icon from "@/app/components/Icon";
import type { ManagerFlag, RosterPlayer } from "@/lib/types";

type Profile = {
  league: { leagueId: string; name: string; season: string };
  manager: ManagerFlag;
  roster: RosterPlayer[];
  message: string | null;
};

type WeekState = "ok" | "inactive" | "bye" | "empty" | "review" | "none";

const WEEK_STYLE: Record<WeekState, { label: string; classes: string }> = {
  ok: { label: "Sem problemas", classes: "border-ok/40 bg-ok-soft text-ok" },
  inactive: { label: "Jogador inativo escalado", classes: "border-inactive/40 bg-inactive-soft text-inactive" },
  bye: { label: "Jogador em bye escalado", classes: "border-suspicious/40 bg-suspicious-soft text-suspicious" },
  empty: { label: "Posição titular vazia", classes: "border-suspicious/40 bg-suspicious-soft text-suspicious" },
  review: { label: "Revisão pendente", classes: "border-accent/40 bg-accent-soft text-accent" },
  none: { label: "Sem lineup registrado", classes: "border-border text-muted" },
};

const WEEK_ICON = { ok: "check", inactive: "x", bye: "alert", empty: "alert", review: "review", none: "minus" } as const;

const POSITION_ORDER = ["QB", "RB", "WR", "TE", "K", "DEF", "DL", "LB", "DB"];
const positionRank = (p: string) => {
  const i = POSITION_ORDER.indexOf(p);
  return i === -1 ? POSITION_ORDER.length : i;
};

function weekState(m: ManagerFlag, week: number): WeekState {
  if (!m.trackedWeeks.includes(week)) return "none";
  if (m.inactiveStarterWeeks.includes(week)) return "inactive";
  if (m.byeStarterWeeks.includes(week)) return "bye";
  if (m.emptyStarterWeeks.includes(week)) return "empty";
  if (m.reviewStarters.some((r) => r.week === week && r.verdict === "needs_review")) return "review";
  return "ok";
}

export default function ManagerProfileRoute() {
  const { leagueId, rosterId } = useParams<{ leagueId: string; rosterId: string }>();
  return <ManagerProfile key={`${leagueId}-${rosterId}`} leagueId={leagueId} rosterId={rosterId} />;
}

function ManagerProfile({ leagueId, rosterId }: { leagueId: string; rosterId: string }) {
  const [data, setData] = useState<Profile | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let ignore = false;
    fetch(`/api/leagues/${leagueId}/managers/${rosterId}`).then(async (res) => {
      if (ignore) return;
      if (!res.ok) {
        setNotFound(true);
        return;
      }
      const json = (await res.json()) as Profile;
      if (!ignore) setData(json);
    });
    return () => {
      ignore = true;
    };
  }, [leagueId, rosterId]);

  async function copyMessage() {
    if (!data?.message) return;
    await navigator.clipboard.writeText(data.message);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (notFound) {
    return <p className="text-sm text-muted">Manager não encontrado.</p>;
  }
  if (!data) return <p className="text-sm text-muted">Carregando…</p>;

  const { manager: m, league, roster } = data;
  const lastWeek = Math.max(0, ...m.trackedWeeks);
  const weeks = Array.from({ length: lastWeek }, (_, i) => i + 1);
  const stats: [string, string][] = [
    ["Recorde", m.wins === null ? "—" : `${m.wins}-${m.losses}${m.ties ? `-${m.ties}` : ""}`],
    ["Pontos", m.fpts === null ? "—" : m.fpts.toFixed(1)],
    ["Semanas rastreadas", String(m.weeksTracked)],
    ["Semanas sem mexer", String(m.consecutiveStaticWeeks)],
    ["Transações", String(m.transactionsTotal)],
  ];
  const byPosition = Object.entries(
    roster.reduce<Record<string, RosterPlayer[]>>((acc, p) => {
      (acc[p.position ?? "—"] ??= []).push(p);
      return acc;
    }, {}),
  ).sort(([a], [b]) => positionRank(a) - positionRank(b) || a.localeCompare(b));

  return (
    <div className="space-y-6">
      <nav aria-label="Navegação estrutural">
        <Link href={`/leagues/${league.leagueId}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground">
          <Icon name="chevronLeft" /> {league.name}
        </Link>
      </nav>

      <header className="flex flex-wrap items-center gap-4">
        <Avatar avatar={m.avatar} name={m.displayName} size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[28px] font-semibold leading-tight tracking-tight">{m.teamName}</h1>
          <p className="text-sm text-muted">{m.displayName} · {league.name}</p>
        </div>
        <FlagBadge level={m.level} />
      </header>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-border bg-surface p-3">
            <dd className="font-mono text-xl font-semibold tabular-nums">{value}</dd>
            <dt className="text-xs text-muted">{label}</dt>
          </div>
        ))}
      </dl>

      <section className="space-y-3 rounded-xl border border-border bg-surface p-4">
        <h2 className="text-xl font-semibold">Por que este status</h2>
        <ul className="space-y-1.5 text-sm text-muted">
          {m.reasons.map((reason) => (
            <li key={reason} className="flex gap-2">
              <Icon name="chevronRight" size={14} className="mt-1 text-primary-text" />
              {reason}
            </li>
          ))}
        </ul>
        {data.message && (
          <div className="space-y-2 border-t border-border pt-3">
            <p className="rounded-lg bg-surface-elevated p-3 text-sm">{data.message}</p>
            <button
              onClick={copyMessage}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-on-primary transition-opacity hover:opacity-90"
            >
              <Icon name={copied ? "check" : "copy"} />
              {copied ? "Copiado!" : "Copiar mensagem"}
            </button>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-xl border border-border bg-surface p-4">
        <h2 className="text-xl font-semibold">Linha do tempo</h2>
        {weeks.length === 0 ? (
          <p className="text-sm text-muted">Nenhuma semana avaliada ainda.</p>
        ) : (
          <ol className="flex flex-wrap gap-2">
            {weeks.map((week) => {
              const state = weekState(m, week);
              const style = WEEK_STYLE[state];
              return (
                <li
                  key={week}
                  title={`Semana ${week}: ${style.label}`}
                  className={`flex w-14 flex-col items-center gap-1 rounded-lg border py-2 ${style.classes}`}
                >
                  <span className="font-mono text-xs tabular-nums">S{week}</span>
                  <Icon name={WEEK_ICON[state]} size={16} />
                  <span className="sr-only">{style.label}</span>
                </li>
              );
            })}
          </ol>
        )}
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          {(["ok", "bye", "inactive", "review", "none"] as const).map((s) => (
            <li key={s} className="inline-flex items-center gap-1">
              <Icon name={WEEK_ICON[s]} size={12} /> {WEEK_STYLE[s].label}
            </li>
          ))}
        </ul>
      </section>

      {m.reviewStarters.length > 0 && (
        <section className="space-y-3 rounded-xl border border-border bg-surface p-4">
          <h2 className="text-xl font-semibold">Jogadores inativos escalados</h2>
          <ul className="space-y-2">
            {m.reviewStarters.map((r) => (
              <li key={`${r.week}-${r.playerId}`} className="flex flex-wrap items-center gap-2 text-sm">
                <span className={`inline-flex items-center gap-1 ${r.verdict === "confirmed" ? "text-inactive" : "text-accent"}`}>
                  <Icon name={r.verdict === "confirmed" ? "x" : "review"} size={14} />
                  {r.verdict === "confirmed" ? "Confirmado" : "Pendente"}
                </span>
                <span>{r.playerName} — semana {r.week}</span>
                {r.hint && <span className="text-xs text-muted">{r.hint}</span>}
              </li>
            ))}
          </ul>
          <Link href="/reviews" className="inline-flex items-center gap-1 text-sm text-primary-text underline">
            Decidir em Revisões
          </Link>
        </section>
      )}

      <section className="space-y-3 rounded-xl border border-border bg-surface p-4">
        <h2 className="text-xl font-semibold">Elenco</h2>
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
      </section>
    </div>
  );
}
