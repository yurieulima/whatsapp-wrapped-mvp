import test from "node:test";
import assert from "node:assert/strict";
import { calculateStats } from "../../../lib/analytics.ts";
import type { ChatMessage } from "@/types/chat";
import { GET, POST } from "./route.ts";

test("stores only share statistics with a seven-day TTL and retrieves them by bearer link", async () => {
  const oldUrl = process.env.UPSTASH_REDIS_REST_URL;
  const oldToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  const oldFetch = globalThis.fetch;
  process.env.UPSTASH_REDIS_REST_URL = "https://redis.example.test";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";
  const messages: ChatMessage[] = [{ timestamp: new Date(2026, 0, 1, 12), author: "Ana", text: "mensagem privada", index: 0 }];
  const stats = calculateStats(messages, 2026, "Grupo");
  let saved = "";
  let setUrl = "";
  globalThis.fetch = (async (input, init) => {
    setUrl = String(input);
    saved = String(init?.body ?? "");
    return Response.json({ result: "OK" });
  }) as typeof fetch;
  try {
    const created = await POST(new Request("https://wrapped.example/api/share", { method: "POST", body: JSON.stringify(stats) }));
    assert.equal(created.status, 200);
    const { id } = await created.json() as { id: string };
    assert.match(id, /^[A-Za-z0-9_-]{32}$/);
    assert.match(setUrl, /EX=604800$/);
    assert.equal(JSON.parse(saved).groupName, "Grupo");
    assert.equal(saved.includes("mensagem privada"), false);

    globalThis.fetch = (async () => Response.json({ result: saved })) as typeof fetch;
    const loaded = await GET(new Request(`https://wrapped.example/api/share?id=${id}`));
    assert.equal(loaded.status, 200);
    assert.equal((await loaded.json() as { stats: { totalMessages: number } }).stats.totalMessages, 1);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL; else process.env.UPSTASH_REDIS_REST_URL = oldUrl;
    if (oldToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN; else process.env.UPSTASH_REDIS_REST_TOKEN = oldToken;
  }
});
