import type { AttentionItem } from "./types";

/** Inactive before suspicious, capped. Array.sort is stable, so each group keeps its input order. */
export function pickAttention(items: AttentionItem[], limit: number): { shown: AttentionItem[]; total: number } {
  const sorted = [...items].sort((a, b) => Number(b.level === "inactive") - Number(a.level === "inactive"));
  return { shown: sorted.slice(0, limit), total: items.length };
}
