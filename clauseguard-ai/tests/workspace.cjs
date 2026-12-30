const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage();
    p.on("pageerror", (e) => console.log(e.message));
    await p.goto("http://localhost:3010/review");
    await p.waitForTimeout(1200);
    await p.getByLabel("Use dark mode").click();
    await p.getByText("Playbook", { exact: true }).click();
    await p.getByLabel("Termination", { exact: true }).fill("60");
    await p.getByText("Save playbook").click();
    await p.getByText("Try Zycus sample", { exact: true }).click();
    await p.locator(".live").waitFor();
    await p.locator(".live").waitFor({ state: "hidden", timeout: 90000 });
    console.log(
      await p
        .locator("main [role=alert],.metrics,.selected,.pending")
        .allTextContents(),
    );
    assert.match(await p.locator(".selected").innerText(), /60-day/);
    await p.reload();
    await p.getByLabel("Use light mode").waitFor();
    await p.getByText("Playbook", { exact: true }).click();
    assert.equal(
      await p.getByLabel("Termination", { exact: true }).inputValue(),
      "60",
    );
  } finally {
    await b.close();
  }
})();

