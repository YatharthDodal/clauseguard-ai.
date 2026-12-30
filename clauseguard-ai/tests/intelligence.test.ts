import test from "node:test";
import assert from "node:assert/strict";
import { intelligence } from "../lib/agents/intelligence";
import { defaults } from "../lib/policy";
const lines = [
  "Terminate for convenience on 7 days written notice.",
  "Only 60 days notice applies.",
];
function simulate(conflict: boolean, approve: boolean) {
  let checks = 0;
  return intelligence(
    lines,
    defaults,
    () => {},
    async (prompt) => {
      if (prompt.startsWith("Extract"))
        return [{ index: 0, rule: 0, quote: "7 days", value: 7 }];
      if (prompt.startsWith("Return")) return { vendor: "Invented", risks: [] };
      if (prompt.startsWith("Find"))
        return conflict
          ? [
              {
                first: 0,
                second: 1,
                quoteA: "7 days",
                quoteB: "60 days",
                reason: "Different notice periods.",
              },
            ]
          : [];
      if (prompt.startsWith("Compare"))
        return [
          { id: 0, status: "Deviation", reason: "Short notice", risk: "High" },
        ];
      if (prompt.startsWith("Draft"))
        return [
          {
            index: 0,
            edit: "Terminate for convenience on 30 days written notice.",
          },
        ];
      if (prompt.startsWith("Independently"))
        return [
          { index: 0, valid: ++checks === 2 && approve, reason: "Recheck" },
        ];
      throw Error("unexpected call");
    },
  );
}
test("conflicting evidence blocks an otherwise valid edit", async () => {
  const result = await simulate(true, true);
  assert.equal(result.conflicts.length, 1);
  assert.equal(result.findings[0].edit, "");
  assert.equal(result.findings[0].status, "Review");
  assert.equal(result.snapshot.vendor, "");
});
test("one correction passes independent verification", async () => {
  const result = await simulate(false, true);
  assert.match(result.findings[0].edit, /30 days/);
  assert.equal(result.trace.filter((x) => x.startsWith("Verifier")).length, 2);
});
test("failed second check withholds the proposal", async () => {
  const result = await simulate(false, false);
  assert.equal(result.findings[0].edit, "");
  assert.equal(result.findings[0].status, "Review");
});
test("unresolved venue overrides model pass", async () => {
  const result = await intelligence(
    ["The parties will agree on governing law later."],
    defaults,
    () => {},
    async (p) =>
      p.startsWith("Extract")
        ? [{ index: 0, rule: 6, value: -1, quote: "governing law" }]
        : p.startsWith("Compare")
          ? [{ id: 0, status: "Pass", risk: "Low", reason: "Fine" }]
          : p.startsWith("Return")
            ? { risks: [] }
            : [],
  );
  assert.equal(result.findings[6].status, "Review");
});
