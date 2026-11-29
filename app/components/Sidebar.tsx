"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon, { type IconName } from "./Icon";
import ThemeToggle from "./ThemeToggle";
import { useOverview } from "./OverviewProvider";
import { formatAgo, useNow } from "./useNow";

const STALE_MS = 3 * 60 * 60 * 1000;

function Count({ n, label, tone = "bg-accent-soft text-accent" }: { n: number; label: string; tone?: string }) {
  if (n === 0) return null;
  return (
    <span
      aria-label={`${n} ${label}`}
      title={`${n} ${label}`}
      className={`ml-auto rounded-full px-2 py-0.5 font-mono text-xs font-medium tabular-nums ${tone}`}
    >
      {n}
    </span>
  );
}

function SyncStatus() {
  const { overview, syncing, sync, error } = useOverview();
  const now = useNow();
  const last = overview?.lastSyncAt ?? null;
  const stale = last !== null && now > 0 && now - last > STALE_MS;
  return (
    <div className="space-y-2 rounded-lg border border-border bg-surface-elevated p-3">
      <p className="flex items-center gap-2 text-xs text-muted" role="status">
        <Icon name="clock" size={14} />
        {last ? `Atualizado ${formatAgo(last, now)}` : "Ainda não sincronizado"}
      </p>
      {stale && (
        <p className="flex items-center gap-1.5 text-xs text-suspicious">
          <Icon name="alert" size={14} /> Dados defasados
        </p>
      )}
      {error && <p className="text-xs text-inactive">{error}</p>}
      <button
        onClick={sync}
        disabled={syncing}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        <Icon name="refresh" className={syncing ? "animate-spin" : ""} />
        {syncing ? "Atualizando…" : "Atualizar"}
      </button>
    </div>
  );
}

function navClass(active: boolean) {
  return `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
    active ? "bg-primary/15 text-primary-text font-medium" : "text-muted hover:bg-surface-elevated hover:text-foreground"
  }`;
}

export default function Sidebar() {
  const pathname = usePathname();
  const { overview, syncing, sync } = useOverview();
  const pending = overview?.pendingReviews ?? 0;

  const top: { href: string; label: string; icon: IconName; exact?: boolean; count?: number }[] = [
    { href: "/", label: "Visão geral", icon: "dashboard", exact: true },
    { href: "/reviews", label: "Revisões", icon: "review", count: pending },
  ];
  const isActive = (href: string, exact?: boolean) => (exact ? pathname === href : pathname.startsWith(href));

  return (
    <>
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col gap-6 overflow-y-auto border-r border-border bg-surface p-4 lg:flex">
        <Link href="/" className="flex items-center gap-2 px-1">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-on-primary">
            <Icon name="users" size={18} />
          </span>
          <span className="font-semibold tracking-tight">Commish Assistant</span>
        </Link>

        <nav aria-label="Principal" className="space-y-1">
          {top.map((item) => (
            <Link key={item.href} href={item.href} className={navClass(isActive(item.href, item.exact))}>
              <Icon name={item.icon} />
              {item.label}
              <Count n={item.count ?? 0} label="pendentes" />
            </Link>
          ))}
        </nav>

        <nav aria-label="Ligas" className="flex-1 space-y-1">
          <p className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-muted">Ligas</p>
          {overview?.leagues.map((l) => (
            <Link
              key={l.leagueId}
              href={`/leagues/${l.leagueId}`}
              className={navClass(pathname.startsWith(`/leagues/${l.leagueId}`))}
            >
              <span className="truncate">{l.name}</span>
              <Count
                n={l.counts.inactive + l.counts.suspicious}
                label={l.counts.inactive > 0 ? `managers para olhar, ${l.counts.inactive} não participando` : "managers em observação"}
                tone={l.counts.inactive > 0 ? "bg-inactive-soft text-inactive" : "bg-suspicious-soft text-suspicious"}
              />
            </Link>
          ))}
          {overview && overview.leagues.length === 0 && (
            <p className="px-3 text-xs text-muted">Nenhuma liga acompanhada.</p>
          )}
        </nav>

        <div className="space-y-2">
          <SyncStatus />
          <ThemeToggle className="w-full justify-center" />
          <Link href="/settings" className={navClass(pathname === "/settings")}>
            <Icon name="settings" />
            Configurações
          </Link>
        </div>
      </aside>

      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <Link
          href="/"
          className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${pathname === "/" ? "text-primary-text" : "text-muted"}`}
        >
          <Icon name="dashboard" size={20} />
          Visão geral
        </Link>
        <Link
          href="/reviews"
          className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${pathname.startsWith("/reviews") ? "text-primary-text" : "text-muted"}`}
        >
          <Icon name="review" size={20} />
          Revisões{pending > 0 && <span className="sr-only">, {pending} pendentes</span>}
          {pending > 0 && (
            <span
              aria-hidden
              className="absolute right-1/4 top-1.5 rounded-full bg-accent px-1.5 text-xs font-semibold text-background"
            >
              {pending}
            </span>
          )}
        </Link>
        <button
          onClick={sync}
          disabled={syncing}
          className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs text-muted disabled:opacity-50"
        >
          <Icon name="refresh" size={20} className={syncing ? "animate-spin" : ""} />
          {syncing ? "Atualizando" : "Atualizar"}
        </button>
        <Link
          href="/settings"
          className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${pathname === "/settings" ? "text-primary-text" : "text-muted"}`}
        >
          <Icon name="settings" size={20} />
          Config
        </Link>
      </nav>
    </>
  );
}
