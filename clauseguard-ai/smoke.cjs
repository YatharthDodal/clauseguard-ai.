const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1360, height: 830 } });
    p.setDefaultTimeout(6000);
    p.on("dialog", (d) => d.accept());
    p.on("pageerror", (e) => console.log(e.message));
    await p.goto("http://localhost:3010");
    await p.getByText("Open workspace").click();
    await p.waitForURL("**/review");
    await p.waitForTimeout(800);
    await p.getByText("Try Zycus sample").click();
    await p.locator(".metrics").waitFor({ timeout: 90000 });
    await p.getByText("Accept", { exact: true }).click();
    await p.getByText("Undo decision").waitFor();
    console.log(await p.locator("aside .toolbar").innerText());
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      p.getByText("Export Word").click(),
    ]);
    await download.saveAs(
      require("path").join(require("os").tmpdir(), "ClauseGuard-smoke.docx"),
    );
    await p.getByText("Undo decision").click();
    await p.screenshot({ path: "preview.png" });
  } finally {
    await b.close();
  }
})();
