import type { ChatMessage, ChatStats, ParticipantStats } from "@/types/chat";

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const emojiPattern = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u;
const emojiSegmenter = new Intl.Segmenter("pt-BR", { granularity: "grapheme" });
function extractEmojis(text: string): string[] {
  return [...emojiSegmenter.segment(text)].map(part => part.segment).filter(segment => emojiPattern.test(segment));
}

export function calculateStats(messages: ChatMessage[], year: number, groupName: string): ChatStats {
  const filtered = messages.filter(m => m.timestamp instanceof Date && !Number.isNaN(m.timestamp.getTime()) && m.timestamp.getFullYear() === year)
    .slice().sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  const byAuthor = new Map<string, ChatMessage[]>(), byDate = new Map<string, number>();
  const months = Array(12).fill(0) as number[], hours = Array(24).fill(0) as number[], weekdays = Array(7).fill(0) as number[];
  const participantDayCounts = new Map<string, Map<string, number>>();
  const emojiCounts = new Map<string, number>();
  for (const m of filtered) {
    const list = byAuthor.get(m.author) ?? []; list.push(m); byAuthor.set(m.author, list);
    const key = dayKey(m.timestamp); byDate.set(key, (byDate.get(key) ?? 0) + 1);
    const personalDays = participantDayCounts.get(m.author) ?? new Map<string, number>();
    personalDays.set(key, (personalDays.get(key) ?? 0) + 1); participantDayCounts.set(m.author, personalDays);
    months[m.timestamp.getMonth()]++; hours[m.timestamp.getHours()]++; weekdays[m.timestamp.getDay()]++;
    for (const emoji of extractEmojis(m.text)) emojiCounts.set(emoji, (emojiCounts.get(emoji) ?? 0) + 1);
  }
  const participants: ParticipantStats[] = [...byAuthor.entries()].map(([name, list]) => {
    const days = [...new Set(list.map(m => dayKey(m.timestamp)))].sort();
    let streak = 0, best = 0, previous: number | null = null;
    for (const key of days) {
      const [y, mo, d] = key.split("-").map(Number), ordinal = Date.UTC(y, mo - 1, d) / 86400000;
      streak = previous !== null && ordinal - previous === 1 ? streak + 1 : 1;
      best = Math.max(best, streak); previous = ordinal;
    }
    return {
      name, messages: list.length, nightMessages: list.filter(m => m.timestamp.getHours() < 6).length,
      activeDays: days.length, longestStreak: best,
      emojiCount: list.reduce((n, m) => n + extractEmojis(m.text).length, 0),
      linkCount: list.filter(m => /https?:\/\/|www\./i.test(m.text)).length,
      busiestDayCount: Math.max(0, ...[...(participantDayCounts.get(name)?.values() ?? [])]),
      averageMessagesPerActiveDay: days.length ? list.length / days.length : 0,
      sharePercent: filtered.length ? list.length / filtered.length * 100 : 0,
    };
  }).sort((a, b) => b.messages - a.messages || a.name.localeCompare(b.name));

  let longestRun: ChatStats["longestRun"] = null, runAuthor = "", runCount = 0;
  for (const m of filtered) {
    if (m.author === runAuthor) runCount++; else { runAuthor = m.author; runCount = 1; }
    if (!longestRun || runCount > longestRun.count) longestRun = { author: runAuthor, count: runCount };
  }
  const dateEntries = [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  let groupStreak = 0, bestGroupStreak = 0, previousOrdinal: number | null = null;
  for (const [key] of dateEntries) {
    const [y, mo, d] = key.split("-").map(Number), ordinal = Date.UTC(y, mo - 1, d) / 86400000;
    groupStreak = previousOrdinal !== null && ordinal - previousOrdinal === 1 ? groupStreak + 1 : 1;
    bestGroupStreak = Math.max(bestGroupStreak, groupStreak); previousOrdinal = ordinal;
  }
  let longestSilenceHours = 0;
  for (let i = 1; i < filtered.length; i++) longestSilenceHours = Math.max(longestSilenceHours,
    (filtered[i].timestamp.getTime() - filtered[i - 1].timestamp.getTime()) / 3600000);
  const busiest = dateEntries.reduce<[string, number] | null>((best, item) => !best || item[1] > best[1] ? item : best, null);
  const busiestMonthIndex = months.indexOf(Math.max(0, ...months));
  const busiestWeekdayIndex = weekdays.indexOf(Math.max(0, ...weekdays));
  const highest = (select: (p: ParticipantStats) => number) => {
    if (!participants.length || participants.every(p => select(p) === 0)) return null;
    return participants.reduce<ParticipantStats | null>((best, p) => !best || select(p) > select(best) ? p : best, null);
  };
  const nightOwl = highest(p => p.nightMessages);
  const mostUsedEmojiEntry = [...emojiCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return {
    year, groupName, totalMessages: filtered.length, participants, messagesByMonth: months, messagesByHour: hours,
    messagesByDay: dateEntries.map(([date, count]) => ({ date, count })),
    busiestDay: busiest ? { date: busiest[0], count: busiest[1] } : null,
    busiestMonth: filtered.length ? { month: busiestMonthIndex, count: months[busiestMonthIndex] } : null,
    topTalker: participants[0] ?? null, nightOwl, longestRun,
    longestGroupStreak: bestGroupStreak, longestSilenceHours,
    activeDays: dateEntries.length, messagesByWeekday: weekdays,
    averageMessagesPerActiveDay: dateEntries.length ? filtered.length / dateEntries.length : 0,
    busiestWeekday: filtered.length ? busiestWeekdayIndex : null,
    mostPresent: highest(p => p.activeDays), leastTalkative: participants.length ? participants[participants.length - 1] : null,
    mostEmojis: highest(p => p.emojiCount), mostLinks: highest(p => p.linkCount),
    mostConsistent: highest(p => p.longestStreak), biggestSingleDay: highest(p => p.busiestDayCount),
    mostUsedEmoji: mostUsedEmojiEntry ? { emoji: mostUsedEmojiEntry[0], count: mostUsedEmojiEntry[1] } : null,
  };
}
export { MONTHS };
