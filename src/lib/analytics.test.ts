import test from "node:test";
import assert from "node:assert/strict";
import { calculateStats } from "./analytics.ts";
import type { ChatMessage } from "@/types/chat";

const message = (day: string, author: string, text = "ok"): ChatMessage => ({
  timestamp: new Date(`${day}T12:00:00`), author, text, index: 0,
});

test("calculates activity, streaks, shares and participant categories", () => {
  const stats = calculateStats([
    message("2026-01-01", "Ana", "🔥 https://example.com"),
    message("2026-01-01", "Ana", "🔥"),
    message("2026-01-02", "Bia", "👨‍👩‍👧‍👦"),
    message("2026-01-02", "Ana"),
    message("2025-12-31", "fora"),
  ], 2026, "Grupo");
  assert.equal(stats.totalMessages, 4);
  assert.equal(stats.topTalker?.name, "Ana");
  assert.equal(stats.longestRun?.count, 2);
  assert.equal(stats.longestGroupStreak, 2);
  assert.equal(stats.messagesByMonth[0], 4);
  assert.equal(stats.mostLinks?.name, "Ana");
  assert.equal(stats.mostEmojis?.emojiCount, 2);
  assert.equal(stats.participants.find(p => p.name === "Bia")?.emojiCount, 1);
  assert.deepEqual(stats.mostUsedEmoji, { emoji: "🔥", count: 2 });
  assert.equal(stats.averageMessagesPerActiveDay, 2);
  assert.equal(stats.participants.reduce((sum, p) => sum + p.sharePercent, 0), 100);
});

test("returns empty metric values for a year without messages", () => {
  const stats = calculateStats([message("2026-01-01", "Ana")], 2024, "Grupo");
  assert.equal(stats.totalMessages, 0);
  assert.equal(stats.topTalker, null);
  assert.equal(stats.busiestWeekday, null);
});
