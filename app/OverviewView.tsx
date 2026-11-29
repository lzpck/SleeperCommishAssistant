"use client";

import { useState } from "react";
import Link from "next/link";
import Avatar from "./components/Avatar";
import FlagBadge from "./components/FlagBadge";
import Icon, { type IconName } from "./components/Icon";
import { useOverview } from "./components/OverviewProvider";
import type { LeagueOverview } from "@/lib/types";

function Stat({
  label,
  value,
  icon,
  tone,
  big,
  href,
}: {
  label: string;
  value: number;
  icon: IconName;
  tone: string;
  big?: boolean;
  href?: string;
}) {
  const body = (
    <div className="flex items-center gap-3 p-4">
      <span className={`grid shrink-0 place-items-center rounded-lg ${big ? "h-12 w-12" : "h-10 w-10"} ${tone}`}>
        <Icon name={icon} size={big ? 24 : 20} />
      </span>
      <div>
        <p className={`font-mono font-semibold leading-none tabular-nums ${big ? "text-4xl" : "text-2xl"}`}>{value}</p>
        <p className="mt-1 text-sm text-muted">{label}</p>
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block transition-colors hover:bg-surface-elevated">
      {body}
    </Link>
  ) : (
    body
  );
}

// Same footprint as the loaded page, so nothing jumps when data arrives.
function Skeleton() {
  const block = "animate-[pulse-soft_1.6s_ease-in-out_infinite] rounded-xl bg-surface-elevated";
  return (
    <div className="space-y-6" role="status" aria-label="Carregando visão geral">
      <div className="space-y-2">
        <div className={`${block} h-8 w-48`} />
        <div className={`${block} h-4 w-80 max-w-full`} />
      </div>
      <div className={`${block} h-20`} />
      <div className={`${block} h-48`} />
      <div className="grid gap-3 md:grid-cols-2">
        <div className={`${block} h-28`} />
        <div className={`${block} h-28`} />
      </div>
    </div>
  );
}

function LeagueCard({ l }: { l: LeagueOverview }) {
  const { ok, suspicious, inactive } = l.counts;
  const n = ok + suspicious + inactive || 1;
  return (
    <Link
      href={`/leagues/${l.leagueId}`}
      className="block space-y-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary/50"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-medium">{l.name}</p>
          <p className="text-sm text-muted">Temporada {l.season}</p>
        </div>
        <Icon name="chevronRight" className="text-muted" />
      </div>
      <div className="flex h-2.5 gap-px overflow-hidden rounded-full bg-surface-elevated" aria-hidden>
        <span className="bg-ok" style={{ width: `${(ok / n) * 100}%` }} />
        <span className="bg-suspicious" style={{ width: `${(suspicious / n) * 100}%` }} />
        <span className="bg-inactive" style={{ width: `${(inactive / n) * 100}%` }} />
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <span className="inline-flex items-center gap-1 text-ok">
          <Icon name="check" size={14} /> {ok} participando
        </span>
        <span className="inline-flex items-center gap-1 text-suspicious">
          <Icon name="alert" size={14} /> {suspicious} em observação
        </span>
        <span className="inline-flex items-center gap-1 text-inactive">
          <Icon name="x" size={14} /> {inactive} não participando
        </span>
        {l.pendingReviews > 0 && (
          <span className="inline-flex items-center gap-1 text-accent">
            <Icon name="review" size={14} /> {l.pendingReviews} {l.pendingReviews === 1 ? "revisão" : "revisões"}
          </span>
        )}
      </p>
    </Link>
  );
}

export default function OverviewView() {
  const { overview, error, reload } = useOverview();
  const [retrying, setRetrying] = useState(false);

  if (!overview) {
    if (!error) return <Skeleton />;
    return (
      <div className="flex flex-col items-start gap-3 rounded-xl border border-border bg-surface p-6" role="alert">
        <p className="text-sm">{error}</p>
        <button
          onClick={async () => {
            setRetrying(true);
            await reload();
            setRetrying(false);
          }}
          disabled={retrying}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <Icon name="refresh" className={retrying ? "animate-spin" : ""} /> {retrying ? "Tentando…" : "Tentar de novo"}
        </button>
      </div>
    );
  }

  const total = (k: "ok" | "suspicious" | "inactive") => overview.leagues.reduce((s, l) => s + l.counts[k], 0);
  // Most urgent league first; the sidebar keeps alphabetical order for stable navigation.
  const leagues = [...overview.leagues].sort(
    (a, b) =>
      b.counts.inactive - a.counts.inactive ||
      b.counts.suspicious - a.counts.suspicious ||
      a.name.localeCompare(b.name, "pt-BR"),
  );
  const hidden = overview.attentionTotal - overview.attention.length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight">Visão geral</h1>
        <p className="mt-1 text-sm text-muted">
          {overview.leagues.length} {overview.leagues.length === 1 ? "liga" : "ligas"}
          {overview.nflWeek ? ` · semana ${overview.nflWeek} da NFL` : ""}. Participação dos managers que você comissiona.
        </p>
      </div>

      {overview.leagues.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">
          Nenhuma liga acompanhada ainda. Vá em{" "}
          <Link href="/settings" className="text-primary-text underline">
            Configurações
          </Link>{" "}
          e sincronize.
        </div>
      ) : (
        <>
          <div className="grid divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface sm:grid-cols-[1.25fr_1fr_1fr] sm:divide-x sm:divide-y-0">
            <Stat label="Não participando" value={total("inactive")} icon="x" tone="bg-inactive-soft text-inactive" big />
            <Stat label="Em observação" value={total("suspicious")} icon="alert" tone="bg-suspicious-soft text-suspicious" />
            <Stat
              label="Revisões pendentes"
              value={overview.pendingReviews}
              icon="review"
              tone="bg-accent-soft text-accent"
              href="/reviews"
            />
          </div>

          <section aria-labelledby="atencao" className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="atencao" className="text-lg font-semibold tracking-tight">
                Exigem ação
              </h2>
              {overview.pendingReviews > 0 ? (
                <Link href="/reviews" className="inline-flex items-center gap-1 text-sm text-accent underline">
                  <Icon name="review" size={14} /> {overview.pendingReviews} para decidir
                </Link>
              ) : (
                <p className="text-sm text-muted">Nada para revisar.</p>
              )}
            </div>

            {overview.attention.length === 0 ? (
              <p className="rounded-xl border border-border bg-surface p-4 text-sm text-ok">
                Ninguém com sinal de ausência nas suas ligas.
              </p>
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
                {overview.attention.map((a) => (
                  <li key={`${a.leagueId}:${a.rosterId}`}>
                    <Link
                      href={`/leagues/${a.leagueId}/managers/${a.rosterId}`}
                      className="flex items-center gap-3 p-3 transition-colors hover:bg-surface-elevated"
                    >
                      <Avatar avatar={a.avatar} name={a.displayName} size={36} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">
                          {a.displayName} <span className="font-normal text-muted">· {a.leagueName}</span>
                        </p>
                        <p className="truncate text-sm text-muted" title={a.reason}>
                          {a.reason}
                        </p>
                      </div>
                      <FlagBadge level={a.level} />
                      <Icon name="chevronRight" className="text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {hidden > 0 && (
              <p className="text-sm text-muted">+{hidden} em observação nas páginas das ligas abaixo.</p>
            )}
          </section>

          <section aria-labelledby="ligas" className="space-y-3">
            <h2 id="ligas" className="text-lg font-semibold tracking-tight">
              Ligas, da mais urgente à menos
            </h2>
            <ul className="grid gap-3 md:grid-cols-2">
              {leagues.map((l) => (
                <li key={l.leagueId}>
                  <LeagueCard l={l} />
                </li>
              ))}
            </ul>
          </section>

          <details className="group rounded-xl border border-border bg-surface text-sm">
            <summary className="flex items-center justify-between gap-2 p-4 font-medium">
              Como lemos os sinais
              <Icon name="chevronRight" className="text-muted transition-transform group-open:rotate-90" />
            </summary>
            <dl className="space-y-3 border-t border-border p-4 text-muted">
              <div>
                <dt className="font-medium text-ok">Participando</dt>
                <dd>Sem nenhum sinal de baixo engajamento.</dd>
              </div>
              <div>
                <dt className="font-medium text-suspicious">Em observação</dt>
                <dd>Há um sinal, mas ele não prova ausência: lineup parado, jogador em bye, titular vazio ou possível OUT/NA. É um pedido de olhar, não uma acusação.</dd>
              </div>
              <div>
                <dt className="font-medium text-inactive">Não participando</dt>
                <dd>Lineup parado e nenhuma transação por semanas seguidas.</dd>
              </div>
              <div>
                <dt className="font-medium text-accent">Revisões</dt>
                <dd>
                  Um OUT/NA só conta como erro se o status foi capturado antes do dia do jogo. Quando os dados não
                  permitem saber, o caso vai para a fila e a decisão é sua.
                </dd>
              </div>
            </dl>
          </details>
        </>
      )}
    </div>
  );
}
