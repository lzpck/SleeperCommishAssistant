# Commish Assistant — Design System (MASTER)

Status: **proposal, awaiting approval.** Source: ui-ux-pro-max `--design-system`
("sports fantasy football analytics dashboard"), adapted: style/typography taken
as returned, palette re-tuned for a dark-first UI (the tool returned a light
palette) and checked for WCAG AA. The tool's "Enterprise Gateway" landing
pattern was discarded — this is an app, not a marketing page.

## Direction
- Style: **Data-Dense Dashboard** — compact rows, KPI tiles, tables, filters first.
- Dark default, light via toggle (`data-theme` on `<html>`, `prefers-color-scheme` as the first-visit default).
- Desktop first; sidebar ≥1024px, bottom nav below (max 5 items: Visão geral, Ligas, Revisões, Config).
- Status is never color alone: always icon + label (✓ Participando / ! Em observação / ✕ Não participando → SVG, not emoji).

## Typography
- Body/UI: **Fira Sans** 400/500/600. Numbers, stats, IDs: **Fira Code** (tabular).
- Load via `next/font/google` (self-hosted), not a CSS @import.
- Scale: 12 meta · 14 body (dense tables) · 16 inputs · 20 section title · 28 page title. Line-height 1.5 body, 1.2 titles.

## Color tokens
| Token | Dark (default) | Light |
|---|---|---|
| `--background` | `#0B1020` | `#F8FAFC` |
| `--surface` (cards) | `#111830` | `#FFFFFF` |
| `--surface-elevated` | `#172040` | `#EEF2F9` |
| `--border` | `#25304F` | `#D5DEEE` |
| `--foreground` | `#E8ECF6` | `#0F172A` |
| `--muted-foreground` | `#94A3B8` | `#475569` |
| `--primary` (actions, links) | `#2563EB` (text/links `#60A5FA`) | `#1E40AF` |
| `--on-primary` | `#FFFFFF` | `#FFFFFF` |
| `--accent` (review queue only, never a status) | `#A78BFA` | `#6D28D9` |
| `--ok` | `#34D399` | `#047857` |
| `--suspicious` ("Em observação") | `#FBBF24` | `#92400E` |
| `--inactive` | `#F87171` | `#B91C1C` |
| `--ring` (focus) | `#60A5FA` | `#1E40AF` |

`*-soft` backgrounds = the color at 15% alpha. Contrast checked (text on surface):
dark fg 14.8 · muted 6.8 · link 6.9 · ok 9.1 · inactive 6.3 · button 5.2;
light fg 17.9 · muted 7.2 · primary 8.7 · ok 5.5 · suspicious 5.0 · inactive 6.5. All ≥ 4.5.

## Spacing, shape, motion
- Density 7/10: 4/8/12/16/24/32 scale; table rows 40px min (touch targets ≥44px on mobile via padding).
- Radius: 8 controls, 12 cards. Borders over shadows; no decorative gradients.
- Motion 3/10: 150–200ms color/opacity transitions on hover/focus; ≤300ms panel open; honor `prefers-reduced-motion`. No scroll-reveal.
- Visible focus ring on every interactive element; `cursor-pointer` on clickables.

## Components (to build)
Sidebar (leagues + pending count) · Sync indicator · KPI tile · Manager table (search, status filter, sort) · Status badge (icon+text) · Manager profile (header, week timeline, read-only reviews, roster, "copiar mensagem") · Review row (player, status, hint, affected managers, two decision buttons) · Theme toggle · Empty/loading/error states.

## Anti-patterns
Emoji as icons · color-only status · placeholder-only labels · removed focus rings · hover-only affordances · horizontal page scroll · raw hex in components (tokens only).
