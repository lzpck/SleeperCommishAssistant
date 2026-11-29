import { test } from "node:test";
import assert from "node:assert/strict";
import { pickAttention } from "./attention";
import type { AttentionItem } from "./types";

const item = (rosterId: number, level: AttentionItem["level"]): AttentionItem => ({
  leagueId: "l", leagueName: "Liga", rosterId, displayName: `m${rosterId}`, teamName: "T", avatar: null, level, reason: "r",
});

test("pickAttention: inactive first, input order kept inside each group", () => {
  const { shown } = pickAttention([item(1, "suspicious"), item(2, "inactive"), item(3, "suspicious"), item(4, "inactive")], 10);
  assert.deepEqual(shown.map((i) => i.rosterId), [2, 4, 1, 3]);
});

test("pickAttention: caps the list but reports the full total", () => {
  const items = [item(1, "suspicious"), item(2, "suspicious"), item(3, "inactive")];
  const { shown, total } = pickAttention(items, 2);
  assert.deepEqual(shown.map((i) => i.rosterId), [3, 1]);
  assert.equal(total, 3);
});
