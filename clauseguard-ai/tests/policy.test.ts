import test from "node:test";
import assert from "node:assert/strict";
import { validate } from "../lib/policy";
test("notice thresholds", () => {
  assert.equal(validate(0, "7 days", 7, "Pass", "30 days"), "Deviation");
  assert.equal(validate(0, "45 days", 45, "Pass", ""), "Pass");
  assert.equal(validate(0, "7 days", 7, "Deviation", "15 days"), "Review");
});
test("escalation and cap direction", () => {
  assert.equal(validate(2, "15 days", 15, "Deviation", "30 days"), "Review");
  assert.equal(validate(3, "3 months", 3, "Pass", ""), "Pass");
});
