const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(6500);
    await p.goto((process.env.BASE_URL || "http://localhost:3027") + "/review");
    await p.waitForTimeout(700);
    const nav = (t) =>
      p.locator(".rail").getByRole("button", { name: t, exact: true }).click();
    const shot = async (n) => {
      if (process.env.CAPTURE)
        await require("sharp")(await p.screenshot())
          .resize(850)
          .toFile(require("path").join(require("os").tmpdir(), n + ".png"));
    };
    await nav("Dashboard");
    assert.equal(await p.locator(".vendor").count(), 5);
    await shot("dashboard");
    await nav("Contracts");
    await p.getByLabel("Search contracts").fill("Atlas");
    assert.equal(await p.locator(".vendor").count(), 1);
    await p.getByLabel("Search contracts").fill("");
    await p.getByLabel("Filter status").selectOption("Reviewed");
    assert.equal(await p.locator(".vendor").count(), 1);
    await p.getByLabel("Filter status").selectOption("All statuses");
    await p.getByLabel("Use dark mode").click();
    await shot("contracts");
    await p.setViewportSize({ width: 390, height: 844 });
    await nav("Dashboard");
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      390,
    );
    await p.setViewportSize({ width: 1440, height: 960 });
    for (const name of [
      "Risk report",
      "Compare",
      "Ask contract",
      "Negotiation",
      "Agent activity",
      "Audit trail",
    ]) {
      await nav(name);
      await p.locator(".featurePreview").waitFor();
    }
    await nav("Contracts");
    await p.locator(".rowBtns button").first().click();
    await p.locator(".snapshot").waitFor();
    await nav("Risk report");
    await p.getByText("Policy coverage").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "Dashboard, contract filters, examples, feature intros and mobile passed",
    );
  } finally {
    await b.close();
  }
})();
