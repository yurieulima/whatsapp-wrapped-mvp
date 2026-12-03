import { randomBytes } from "node:crypto";
import type { ChatStats } from "@/types/chat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const TTL_SECONDS = 60 * 60 * 24 * 7;
const MAX_PAYLOAD_BYTES = 100_000;

function redisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

function isStats(value: unknown): value is ChatStats {
  if (!value || typeof value !== "object") return false;
  const s = value as Partial<ChatStats>;
  const finite = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0;
  const person = (p: unknown) => {
    if (!p || typeof p !== "object") return false;
    const item = p as Partial<ChatStats["participants"][number]>;
    return typeof item.name === "string" && item.name.length <= 120 && finite(item.messages) && finite(item.nightMessages) &&
      finite(item.activeDays) && finite(item.longestStreak) && finite(item.emojiCount) && finite(item.linkCount) &&
      finite(item.busiestDayCount) && finite(item.averageMessagesPerActiveDay) && finite(item.sharePercent);
  };
  return Number.isInteger(s.year) && typeof s.groupName === "string" && s.groupName.length <= 120 &&
    finite(s.totalMessages) && s.totalMessages! <= 10_000_000 &&
    Array.isArray(s.participants) && s.participants.length <= 5_000 && s.participants.every(person) &&
    Array.isArray(s.messagesByMonth) && s.messagesByMonth.length === 12 && s.messagesByMonth.every(finite) &&
    Array.isArray(s.messagesByHour) && s.messagesByHour.length === 24 && s.messagesByHour.every(finite) &&
    Array.isArray(s.messagesByDay) && s.messagesByDay.every(d => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date) && finite(d.count)) &&
    Array.isArray(s.messagesByWeekday) && s.messagesByWeekday.length === 7 && s.messagesByWeekday.every(finite) &&
    finite(s.activeDays) && finite(s.longestGroupStreak) && finite(s.longestSilenceHours) && finite(s.averageMessagesPerActiveDay) &&
    (s.topTalker === null || person(s.topTalker)) && (s.nightOwl === null || person(s.nightOwl)) &&
    (s.mostPresent === null || person(s.mostPresent)) && (s.leastTalkative === null || person(s.leastTalkative)) &&
    (s.mostEmojis === null || person(s.mostEmojis)) && (s.mostLinks === null || person(s.mostLinks)) &&
    (s.mostConsistent === null || person(s.mostConsistent)) && (s.biggestSingleDay === null || person(s.biggestSingleDay)) &&
    (s.mostUsedEmoji === null || (!!s.mostUsedEmoji && typeof s.mostUsedEmoji.emoji === "string" && s.mostUsedEmoji.emoji.length <= 16 && finite(s.mostUsedEmoji.count))) &&
    (s.busiestDay === null || (!!s.busiestDay && typeof s.busiestDay.date === "string" && finite(s.busiestDay.count))) &&
    (s.busiestMonth === null || (!!s.busiestMonth && Number.isInteger(s.busiestMonth.month) && finite(s.busiestMonth.count))) &&
    (s.busiestWeekday === null || Number.isInteger(s.busiestWeekday)) &&
    (s.longestRun === null || (!!s.longestRun && typeof s.longestRun.author === "string" && s.longestRun.author.length <= 120 && finite(s.longestRun.count)));
}

async function redisRequest(command: string, key: string, options?: { value?: string; ttl?: number }) {
  const config = redisConfig();
  if (!config) throw new Error("SHARE_STORAGE_UNCONFIGURED");
  const url = `${config.url}/${command.toLowerCase()}/${encodeURIComponent(key)}${options?.ttl ? `?EX=${options.ttl}` : ""}`;
  const response = await fetch(url, {
    method: options?.value === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${config.token}`, ...(options?.value === undefined ? {} : { "Content-Type": "text/plain" }) },
    body: options?.value,
    cache: "no-store",
  });
  if (!response.ok) throw new Error("SHARE_STORAGE_FAILED");
  const result = await response.json() as { result?: unknown; error?: string };
  if (result.error) throw new Error("SHARE_STORAGE_FAILED");
  return result.result;
}

export async function POST(request: Request) {
  if (!redisConfig()) return Response.json({ error: "Compartilhamento temporário ainda não foi configurado neste deploy." }, { status: 503 });
  let raw: string;
  try { raw = await request.text(); } catch { return Response.json({ error: "Não foi possível ler os dados." }, { status: 400 }); }
  if (new TextEncoder().encode(raw).byteLength > MAX_PAYLOAD_BYTES) return Response.json({ error: "A retrospectiva é grande demais para compartilhar." }, { status: 413 });
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return Response.json({ error: "Dados inválidos." }, { status: 400 }); }
  if (!isStats(payload)) return Response.json({ error: "Os dados da retrospectiva estão incompletos." }, { status: 400 });
  const id = randomBytes(24).toString("base64url");
  try {
    await redisRequest("set", `wrapped-share:${id}`, { value: JSON.stringify(payload), ttl: TTL_SECONDS });
  } catch {
    return Response.json({ error: "Não foi possível criar o link agora. Tente novamente." }, { status: 503 });
  }
  return Response.json({ id, expiresAt: new Date(Date.now() + TTL_SECONDS * 1000).toISOString() }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  if (!redisConfig()) return Response.json({ error: "Compartilhamento temporário ainda não foi configurado neste deploy." }, { status: 503 });
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[A-Za-z0-9_-]{32}$/.test(id)) return Response.json({ error: "Link inválido." }, { status: 400 });
  try {
    const result = await redisRequest("get", `wrapped-share:${id}`);
    if (typeof result !== "string") return Response.json({ error: "Este link expirou ou não existe mais." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    const stats: unknown = JSON.parse(result);
    if (!isStats(stats)) return Response.json({ error: "Os dados deste link estão inválidos." }, { status: 500 });
    return Response.json({ stats }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch {
    return Response.json({ error: "Não foi possível abrir esta retrospectiva agora." }, { status: 503 });
  }
}
