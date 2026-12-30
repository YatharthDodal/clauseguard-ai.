const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  { Document, Packer, Paragraph, TextRun } = require("docx");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => console.log(e.message));
    p.on("dialog", (d) => {
      console.log(d.message());
      d.accept();
    });
    await p.setContent("<p>Notice requires 7 days.</p>");
    const pdf = await p.pdf();
    const word = await Packer.toBuffer(
      new Document({
        sections: [
          {
            children: [
              new Paragraph({
                children: [
                  new TextRun("Notice requires "),
                  new TextRun({ text: "7", bold: true }),
                  new TextRun(" days."),
                ],
              }),
            ],
          },
        ],
      }),
    );
    await p.route("**/api/analyze", (r) => {
      const lines = r.request().postDataJSON().lines;
      console.log(lines);
      return r.fulfill({
        body:
          JSON.stringify({
            trace: [],
            findings: [
              {
                status: "Deviation",
                risk: "High",
                rule: 0,
                index: 0,
                reason: "Short notice",
                edit: "Notice requires 30 days.",
              },
            ],
          }) + "\n",
      });
    });
    for (const ext of ["docx", "pdf"]) {
      await p.goto("http://localhost:3010/review");
      await p.waitForTimeout(750);
      await p
        .locator("#agreement")
        .setInputFiles({
          name: "test." + ext,
          mimeType:
            ext === "pdf"
              ? "application/pdf"
              : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          buffer: ext === "pdf" ? pdf : word,
        });
      await p.locator(".metrics,[role=alert]").first().waitFor();
      console.log(await p.locator("[role=alert]").allTextContents());
      await p.getByText("Accept", { exact: true }).click();
      await p.getByText("Export PDF", { exact: true }).click();
      const frame = p.frameLocator("iframe[title='PDF print layout']");
      await frame.locator("section").first().waitFor();
      const text = await frame.locator("body").innerText();
      console.log(ext, text);
      assert.match(text, /Notice requires 30 days/);
      if (ext === "docx")
        console.log(
          await frame
            .getByText("30", { exact: true })
            .first()
            .evaluate((el) => getComputedStyle(el).fontWeight),
        );
    }
  } finally {
    await b.close();
  }
})();
