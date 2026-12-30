import test from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/analyze/route";
import { defaults } from "../lib/policy";
import { review } from "../lib/orchestrator";
function request(body: unknown, origin = "http://localhost") {
  return POST(
    new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify(body),
    }),
  );
}
test("rejects foreign origins, invalid thresholds and oversized documents before calling Gemini", async () => {
  assert.equal((await request(["terms"], "https://example.org")).status, 403);
  assert.equal((await request(["terms"], "null")).status, 403);
  assert.equal(
    (
      await request({
        lines: ["terms"],
        book: defaults.map((r) => ({ ...r, limit: -1 })),
      })
    ).status,
    400,
  );
  assert.equal((await request(["x".repeat(35001)])).status, 413);
});
test("custom thresholds and scope control redline validation", async () => {
  const book = defaults.map((r, i) => ({ ...r, enabled: i === 0, limit: 60 }));
  for (const days of [30, 60]) {
    const responses: unknown[] = [
      [{ rule: 0, index: 0, quote: "45 days", value: 45 }],
      [{ id: 0, status: "Deviation", reason: "Short notice", risk: "High" }],
      [{ index: 0, edit: days + " days" }],
    ];
    const stages: string[] = [];
    const out = await review(
      ["45 days"],
      async () => responses.shift(),
      book,
      (s) => stages.push(s),
    );
    assert.equal(out.findings.length, 1);
    assert.equal(stages.length, 4);
    assert.equal(out.findings[0].edit, days === 60 ? "60 days" : "");
  }
});
test("quota error does not leak API credentials or contract contents", async (t) => {
  const before = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "dummy-secret";
  try {
    t.mock.method(
      globalThis,
      "fetch",
      async () => new Response("private error", { status: 429 }),
    );
    const text = await (await request(["sensitive contract"])).text();
    assert.match(text, /quota reached/);
    assert.doesNotMatch(text, /dummy-secret|sensitive contract|private error/);
  } finally {
    if (before === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = before;
  }
});
