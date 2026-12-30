const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 910 } });
    p.on("pageerror", (e) => console.log("ERROR", e.message));
    p.on("dialog", (d) => d.accept());
    p.setDefaultTimeout(65000);
    await p.goto((process.env.BASE_URL || "http://localhost:3020") + "/review");
    await p.waitForTimeout(900);
    async function shot(name) {
      await require("sharp")(await p.screenshot())
        .resize(890)
        .toFile(
          require("path").join(require("os").tmpdir(), "cg-" + name + ".png"),
        );
    }
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    await shot("start");
    await click("Try Zycus sample");
    await p.locator(".metrics,main [role=alert]").first().waitFor();
    console.log(
      await p.locator(".metrics,main [role=alert],.snapshot").allTextContents(),
    );
    assert.equal(await p.locator(".metrics").count(), 1);
    await shot("review");
    await click("Save review");
    await click("Dashboard");
    await click("Open");
    await click("Risk report");
    await shot("risk");
    await click("Ask contract");
    await p.locator("textarea").fill("Who owns the data?");
    await click("Ask Gemini");
    await p.locator("blockquote,main [role=alert]").first().waitFor();
    console.log(
      await p.locator("blockquote,main [role=alert]").allTextContents(),
    );
    await click("Negotiation");
    await click("Draft response");
    await p.locator("textarea,main [role=alert]").waitFor();
    console.log("Email", await p.locator("textarea").count());
    await click("Compare");
    await p
      .locator("input[type=file]")
      .setInputFiles("Harborline-Test-Agreement.docx");
    await p.locator(".record,main [role=alert]").first().waitFor();
    console.log(await p.locator(".record,main [role=alert]").allTextContents());
  } finally {
    await b.close();
  }
})();
