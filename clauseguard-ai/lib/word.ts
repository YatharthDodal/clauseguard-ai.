import {
  Document,
  Paragraph,
  TextRun,
  InsertedTextRun,
  DeletedTextRun,
  Packer,
} from "docx";
import { diffWordsWithSpace } from "diff";
import JSZip from "jszip";
import type { Finding } from "./policy";

const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const mime =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const author = "ClauseGuard";
export function changes(lines: string[], rows: Finding[]) {
  return lines.map((line, index) => {
    const target =
      rows.find((r) => r.index === index && r.decision === "Accepted")?.edit ||
      line;
    return diffWordsWithSpace(line, target);
  });
}
type Parts = ReturnType<typeof changes>;
export async function buildDraft(parts: Parts) {
  let id = 1;
  const date = new Date().toISOString();
  const doc = new Document({
    creator: author,
    features: { trackRevisions: true },
    styles: {
      default: {
        document: { run: { font: "Cambria", size: 22, color: "192639" } },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1080, bottom: 1080, left: 1260, right: 1260 },
          },
        },
        children: parts.map(
          (segments, i) =>
            new Paragraph({
              alignment: i === 0 ? "center" : "both",
              spacing: { after: i === 0 ? 320 : 180, line: 288 },
              keepNext: i === 0,
              children: segments.map((s) => {
                const text = s.value;
                const opts = { text, id: id++, author, date };
                if (s.removed) return new DeletedTextRun(opts);
                if (s.added) return new InsertedTextRun(opts);
                return new TextRun({
                  text,
                  bold: i === 0,
                  size: i === 0 ? 30 : 22,
                });
              }),
            }),
        ),
      },
    ],
  });
  return Packer.toBlob(doc);
}

// Patch only simple paragraphs whose text maps exactly to the review.
// Preserve original runs, styles and package parts outside each changed span.
export async function patchOriginal(file: File, lines: string[], parts: Parts) {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const parse = async (path: string) =>
    new DOMParser().parseFromString(
      await zip.file(path)!.async("string"),
      "application/xml",
    );
  const xml = await parse("word/document.xml");
  const settings = await parse("word/settings.xml");
  const all = (el: XMLDocument | Element, name: string) =>
    Array.from(el.getElementsByTagNameNS(ns, name));
  if (
    all(xml, "ins").length ||
    all(xml, "del").length ||
    !all(settings, "settings").length
  )
    return;
  const paragraphs = all(xml, "p").filter((p) =>
    all(p, "t").some((t) => t.textContent?.trim()),
  );
  if (paragraphs.length !== lines.length) return;
  let id = 1;
  const date = new Date().toISOString();
  for (const [i, p] of paragraphs.entries()) {
    const raw = all(p, "t")
      .map((t) => t.textContent)
      .join("");
    if (raw.trim() !== lines[i]) return;
    if (!parts[i].some((s) => s.added || s.removed)) continue;
    const runs = Array.from(p.children).filter((r) => r.localName !== "pPr");
    if (
      runs.some(
        (r) =>
          r.localName !== "r" ||
          Array.from(r.children).some(
            (c) => !["rPr", "t"].includes(c.localName),
          ),
      )
    )
      return;
    const spans = runs
      .map((r) => ({
        style: all(r, "rPr")[0],
        length: all(r, "t")
          .map((t) => t.textContent)
          .join("").length,
      }))
      .filter((s) => s.length);
    runs.forEach((r) => r.remove());
    let offset = 0,
      k = 0;
    let deletedStyle: Element | undefined;
    for (const segment of diffWordsWithSpace(
      raw,
      raw.replace(lines[i], () =>
        parts[i]
          .filter((s) => !s.removed)
          .map((s) => s.value)
          .join(""),
      ),
    )) {
      if (!segment.added)
        deletedStyle = segment.removed ? spans[k]?.style : undefined;
      let parent = p;
      if (segment.added || segment.removed) {
        parent = xml.createElementNS(ns, segment.added ? "w:ins" : "w:del");
        for (const [key, val] of Object.entries({
          author,
          date,
          id: String(id++),
        }))
          parent.setAttributeNS(ns, "w:" + key, val);
        p.append(parent);
      }
      let rest = segment.value;
      while (rest) {
        const span = spans[Math.min(k, spans.length - 1)];
        if (!span || (!segment.added && k >= spans.length)) return;
        const size = segment.added
          ? rest.length
          : Math.min(rest.length, span.length - offset);
        const r = xml.createElementNS(ns, "w:r");
        const style = segment.added && deletedStyle ? deletedStyle : span.style;
        if (style) r.append(style.cloneNode(true));
        const t = xml.createElementNS(
          ns,
          segment.removed ? "w:delText" : "w:t",
        );
        t.setAttributeNS(
          "http://www.w3.org/XML/1998/namespace",
          "xml:space",
          "preserve",
        );
        t.textContent = rest.slice(0, size);
        r.append(t);
        parent.append(r);
        rest = rest.slice(size);
        if (!segment.added) {
          offset += size;
          if (offset === span.length) {
            offset = 0;
            k++;
          }
        }
      }
    }
  }
  const track =
    all(settings, "trackRevisions")[0] ||
    settings.createElementNS(ns, "w:trackRevisions");
  track.setAttributeNS(ns, "w:val", "true");
  if (!track.parentNode)
    settings.documentElement.insertBefore(
      track,
      all(settings, "defaultTabStop")[0] || null,
    );
  const serialize = new XMLSerializer();
  zip.file("word/document.xml", serialize.serializeToString(xml));
  zip.file("word/settings.xml", serialize.serializeToString(settings));
  return zip.generateAsync({
    type: "blob",
    mimeType: mime,
    compression: "DEFLATE",
  });
}
