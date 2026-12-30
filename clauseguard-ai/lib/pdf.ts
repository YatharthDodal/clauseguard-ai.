export async function extractPdf(file: File) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const task = pdf.getDocument({
    data: await file.arrayBuffer(),
    useSystemFonts: true,
  });
  try {
    const doc = await task.promise;
    const rows: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let line = "",
        paragraph = "",
        lastY = 0;
      const start = rows.length;
      function flush() {
        if (paragraph.trim()) rows.push(paragraph.trim());
        paragraph = "";
      }
      for (const item of content.items) {
        if (!("str" in item)) continue;
        const y = item.transform[5];
        if (
          item.str.trim() &&
          !line.trim() &&
          lastY &&
          Math.abs(lastY - y) > item.height * 1.65
        )
          flush();
        line += item.str;
        if (item.str.trim()) lastY = y;
        if (item.hasEOL) {
          if (
            /^\s*(?:\d+[.)]|section\s+\d+|article\s+)/i.test(line) ||
            /[.!?]$/.test(paragraph)
          )
            flush();
          paragraph = (paragraph + " " + line.trim()).trim();
          line = "";
        }
      }
      paragraph += " " + line;
      flush();
      if (rows.length === start)
        throw Error(
          "Page " +
            i +
            " has no readable text. Upload a searchable PDF or DOCX.",
        );
    }
    return rows;
  } finally {
    await task.destroy();
  }
}

export async function printDraft(blob: Blob, title: string) {
  const { renderAsync } = await import("docx-preview");
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-same-origin allow-modals");
  frame.title = "PDF print layout";
  frame.style.cssText =
    "position:fixed;left:-200vw;top:0;width:900px;height:1100px;border:none";
  document.body.append(frame);
  try {
    const doc = frame.contentDocument!;
    doc.title = title;
    const policy = doc.createElement("meta");
    policy.httpEquiv = "Content-Security-Policy";
    policy.content =
      "default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:";
    doc.head.append(policy);
    const root = doc.createElement("div");
    doc.body.append(root);
    await renderAsync(blob, root, doc.head, {
      inWrapper: false,
      useBase64URL: true,
      renderAltChunks: false,
      renderChanges: false,
    });
    const page = root.querySelector("section");
    if (!page) throw Error("Empty document");
    const style = doc.createElement("style");
    const w = page.style.width,
      h = page.style.minHeight;
    style.textContent =
      "@page{margin:0;" +
      (w && h ? "size:" + w + " " + h + ";" : "") +
      "} body{margin:0;print-color-adjust:exact} section{box-decoration-break:clone;-webkit-box-decoration-break:clone}section+section{break-before:page}tr,img{break-inside:avoid}p{orphans:2;widows:2}";
    doc.head.append(style);
    await Promise.all(
      Array.from(doc.images, (img) => img.decode().catch(() => {})),
    );
    await doc.fonts.ready;
    const win = frame.contentWindow!;
    win.addEventListener(
      "afterprint",
      () => setTimeout(() => frame.remove(), 500),
      { once: true },
    );
    win.focus();
    win.print();
    setTimeout(() => frame.remove(), 300000);
  } catch (e) {
    frame.remove();
    throw e;
  }
}
