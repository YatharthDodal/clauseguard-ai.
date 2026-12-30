const { chromium } = require("playwright"),
  assert = require("assert/strict");
(async () => {
  let b = await chromium.launch({ channel: "chrome" });
  try {
    let p = await b.newPage(),
      requests = [];
    p.on("request", (r) => {
      if (r.url().endsWith("/api/analyze"))
        requests.push(r.postDataJSON().lines[0]);
    });
    await p.goto("http://localhost:3010/review");
    await p.waitForTimeout(1200);
    assert.equal(requests.length, 0);
    assert.equal(await p.locator(".metrics").count(), 0);
    for (const upload of [false, true]) {
      if (upload)
        await p
          .locator("#agreement")
          .setInputFiles("Harborline-Test-Agreement.docx");
      else await p.getByText("Try Zycus sample").click();
      await p
        .locator(".metrics,main [role=alert]")
        .first()
        .waitFor({ timeout: 85000 });
      console.log(
        requests,
        await p.locator("h1,.metrics,main [role=alert]").allTextContents(),
      );
      assert.equal(await p.locator(".metrics").count(), 1);
      await p.getByText("New review", { exact: true }).click();
    }
    assert.equal(requests.length, 2);
  } finally {
    await b.close();
  }
})();
