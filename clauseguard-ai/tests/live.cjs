const assert = require("node:assert/strict");
const cases = [
  [
    "Supplier may terminate for convenience by giving 45 days written notice.",
    "Client pays Net 60.",
    "The parties cap liability at 6 months of fees paid.",
  ],
  [
    "Termination for convenience requires reasonable written notice.",
    "Payment is due within 9 days.",
    "Vendor has exclusive ownership of all processed data.",
  ],
  [
    "Either party may terminate for convenience with 5 days written notice.",
    "However, termination for convenience requires 60 days written notice.",
    "Exclusive venue shall be the vendor's home jurisdiction.",
  ],
];
async function run() {
  for (const [i, lines] of cases.entries()) {
    const res = await fetch("http://localhost:3010/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(lines),
    });
    const data = (await res.text()).trim().split("\n").map(JSON.parse);
    const result = data.at(-1);
    if (result.error) throw Error(result.error);
    const rows = result.findings;
    console.log(
      i,
      rows.map((r) => r.rule + " " + r.status + " " + r.index),
    );
    assert.ok(data.filter((e) => e.stage).length >= 3);
    const status = (n) => rows.find((r) => r.rule === n).status;
    assert.equal(status(1), "Review");
    if (i === 0) for (const n of [0, 2, 3]) assert.equal(status(n), "Pass");
    if (i === 1) {
      assert.equal(status(0), "Review");
      assert.equal(status(2), "Review");
      assert.notEqual(status(5), "Pass");
    }
    if (i === 2) {
      assert.equal(status(0), "Review");
      assert.equal(status(6), "Review");
    }
  }
}
run();

