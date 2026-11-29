import type { ReviewEvidence } from "./types";

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const fmtDay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** One plain sentence on what the data shows, so the call can be made without leaving the queue. */
export function describeEvidence(e: ReviewEvidence): string {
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
