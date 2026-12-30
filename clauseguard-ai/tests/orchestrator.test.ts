import test from "node:test";
import assert from "node:assert/strict";
import { review } from "../lib/orchestrator";
const fact = { rule: 0, index: 0, value: 7, quote: "7 days" };
const check = { id: 0, status: "Deviation", risk: "High", reason: "Too short" };
function mock(...responses: unknown[]) {
  return async () => {
    assert.ok(responses.length);
    return responses.shift();
  };
}
test("unverified quotes cannot reach compliance or drafting", async () => {
  const r = await review(["45 days"], mock([fact]));
  assert.equal(r.findings[0].status, "Review");
  assert.match(r.trace[1], /skipped/);
});
test("compliant notice never reaches drafting", async () => {
  const r = await review(
    ["45 days"],
    mock(
      [{ ...fact, value: 45, quote: "45 days" }],
      [{ ...check, status: "Pass" }],
    ),
  );
  assert.equal(r.findings[0].status, "Pass");
  assert.match(r.trace[2], /skipped/);
});
test("reject invalid, ambiguous and failed edits", async () => {
  for (const draft of [
    null,
    [],
    [{ index: 0, edit: "15 days" }],
    [
      { index: 0, edit: "30 days" },
      { index: 0, edit: "31 days" },
    ],
  ]) {
    const r = await review(["7 days"], mock([fact], [check], draft));
    assert.equal(r.findings[0].status, "Review");
    assert.equal(r.findings[0].edit, "");
  }
});
test("one paragraph with two notices gets a single linked edit", async () => {
  const edit =
    "Terminate after 30 days. Cancel renewal without penalty with 30 days notice.";
  const r = await review(
    ["Terminate after 7 days. Cancel renewal with 10 days notice."],
    mock(
      [fact, { ...fact, rule: 1, value: 10, quote: "10 days" }],
      [check, { ...check, id: 1 }],
      [{ index: 0, edit }],
    ),
  );
  assert.equal(r.findings[0].edit, edit);
  assert.equal(r.findings[1].edit, edit);
  assert.equal(r.findings[1].status, "Review");
});
