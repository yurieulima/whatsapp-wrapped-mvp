import test from "node:test";
import assert from "node:assert/strict";
import { parseWhatsAppTextDetailed } from "./parser.ts";

test("reads Android and iOS style messages, multiline text and system events", () => {
  const parsed = parseWhatsAppTextDetailed([
    "[03/12/2026, 14:32] Ana: Oi 👋",
    "continuação",
    "03/12/2026, 2:33 PM - Bia: https://example.com",
    "[03/12/2026, 14:34] As mensagens são protegidas com criptografia de ponta a ponta",
  ].join("\n"));
  assert.equal(parsed.messages.length, 2);
  assert.equal(parsed.messages[0].text, "Oi 👋\ncontinuação");
  assert.equal(parsed.messages[1].author, "Bia");
  assert.equal(parsed.participantCount, 2);
  assert.equal(parsed.ignoredLines, 1);
  assert.deepEqual(parsed.years, [2026]);
});

test("rejects impossible dates and reports them", () => {
  const parsed = parseWhatsAppTextDetailed("[31/02/2026, 14:32] Ana: inválida\n[01/03/2026, 25:00] Bia: inválida");
  assert.equal(parsed.messages.length, 0);
  assert.equal(parsed.invalidTimestamps, 2);
});
