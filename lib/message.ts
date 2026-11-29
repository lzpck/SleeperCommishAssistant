import type { ManagerFlag } from "./types";

/** Ready-to-paste pt-BR nudge for the league chat, citing the exact weeks; null when there is nothing to say. */
export function buildNudgeMessage(m: ManagerFlag): string | null {
  const lines: string[] = [];
  if (m.byeStarterWeeks.length) lines.push(`jogador em bye escalado (semana ${m.byeStarterWeeks.join(", ")})`);
  if (m.inactiveStarterWeeks.length) lines.push(`jogador Out/inativo escalado (semana ${m.inactiveStarterWeeks.join(", ")})`);
  if (m.emptyStarterWeeks.length) lines.push(`posição titular vazia (semana ${m.emptyStarterWeeks.join(", ")})`);
  if (m.level === "inactive") {
    lines.push(`lineup parado há ${m.consecutiveStaticWeeks} semanas, sem nenhuma transação`);
  }
  if (!lines.length) return null;
  return `Fala, ${m.displayName}! Dei uma olhada no ${m.teamName} e vi: ${lines.join("; ")}. Dá pra ajustar o time antes da próxima rodada?`;
}
