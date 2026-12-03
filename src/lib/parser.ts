import type { ChatMessage } from "@/types/chat";

export type ParseResult = {
  messages: ChatMessage[];
  totalLines: number;
  recognizedMessageStarts: number;
  ignoredLines: number;
  invalidTimestamps: number;
  participantCount: number;
  years: number[];
  firstDate: Date | null;
  lastDate: Date | null;
};

const patterns = [
  /^\[(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)\]\s*(.*)$/i,
  /^(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)\s*[-–]\s*(.*)$/i,
  /^(\d{4}-\d{1,2}-\d{1,2}),?\s+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)\s*[-–]\s*(.*)$/i,
];

function parseDate(datePart: string, timePart: string): Date | null {
  let year: number, month: number, day: number;
  if (/^\d{4}-/.test(datePart)) {
    [year, month, day] = datePart.split("-").map(Number);
  } else {
    const parts = datePart.split(/[\/.-]/).map(Number);
    if (parts[2] > 31) [day, month, year] = parts;
    else if (parts[0] > 12) [day, month, year] = parts;
    else if (parts[1] > 12) [month, day, year] = parts;
    else [day, month, year] = parts; // Ambiguous exports default to Brazilian DD/MM.
  }
  if (year < 100) year += year < 70 ? 2000 : 1900;
  const t = timePart.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!t) return null;
  let hour = Number(t[1]);
  const minute = Number(t[2]);
  const second = Number(t[0].match(/:(\d{2}):\d{2}/)?.[0]?.slice(1, 3) ?? 0);
  const meridiem = t[3]?.toUpperCase();
  if (meridiem && (hour < 1 || hour > 12)) return null;
  if (meridiem === "PM" && hour < 12) hour += 12;
  if (meridiem === "AM" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59 || second > 59) return null;
  const result = new Date(year, month - 1, day, hour, minute, second);
  if (Number.isNaN(result.getTime()) || result.getFullYear() !== year || result.getMonth() !== month - 1 || result.getDate() !== day) return null;
  return result;
}

export function parseWhatsAppTextDetailed(raw: string): ParseResult {
  const lines = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const messages: ChatMessage[] = [];
  let current: ChatMessage | null = null;
  let recognizedMessageStarts = 0;
  let invalidTimestamps = 0;
  let ignoredLines = 0;
  for (const line of lines) {
    let matched: RegExpMatchArray | null = null;
    for (const pattern of patterns) {
      matched = line.match(pattern);
      if (matched) break;
    }
    if (matched) {
      if (current) messages.push(current);
      const [, datePart, timePart, rest] = matched;
      const timestamp = parseDate(datePart, timePart);
      // A sender is separated from its body by the first colon followed by whitespace.
      const senderMatch = rest.match(/^(.+?):\s([\s\S]*)$/);
      if (!timestamp) {
        invalidTimestamps++;
        current = null;
      } else if (!senderMatch || !senderMatch[1].trim()) {
        // Timestamped system events (group changes, encryption notices, etc.) are expected.
        ignoredLines++;
        current = null;
      } else {
        recognizedMessageStarts++;
        current = { timestamp, author: senderMatch[1].trim(), text: senderMatch[2].trim(), index: messages.length };
      }
    } else if (current && line.trim()) {
      current.text += `\n${line}`;
    } else if (line.trim()) {
      ignoredLines++;
    }
  }
  if (current) messages.push(current);
  messages.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  messages.forEach((m, index) => { m.index = index; });
  const timestamps = messages.map(m => m.timestamp);
  return {
    messages, totalLines: lines.filter(line => line.trim()).length,
    recognizedMessageStarts, ignoredLines, invalidTimestamps,
    participantCount: new Set(messages.map(m => m.author)).size,
    years: [...new Set(timestamps.map(d => d.getFullYear()))].sort((a, b) => b - a),
    firstDate: timestamps[0] ?? null, lastDate: timestamps[timestamps.length - 1] ?? null,
  };
}

export function parseWhatsAppText(raw: string): ChatMessage[] {
  return parseWhatsAppTextDetailed(raw).messages;
}
