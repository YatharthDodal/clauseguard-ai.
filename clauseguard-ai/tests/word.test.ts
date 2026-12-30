import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { changes, buildDraft } from "../lib/word";
import sample from "../lib/sample.json";
import example from "../lib/example.json";
test("tracks linked decisions once and excludes rejected or pending edits", async () => {
  const parts = changes(
    sample,
    example.map((f) => ({
      ...f,
      decision:
        f.index === 2 ? "Accepted" : f.index === 3 ? "Rejected" : undefined,
    })),
  );
  const blob = await buildDraft(parts);
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file("word/document.xml")!.async("string");
  assert.equal(xml.match(/<w:ins /g)?.length, 2);
  assert.equal(xml.match(/<w:del /g)?.length, 2);
  assert.match(xml, /w:author="ClauseGuard"/);
  assert.match(xml, /within 15 days/);
  assert.match(
    await zip.file("word/settings.xml")!.async("string"),
    /w:trackRevisions/,
  );
});
test("manual edits preserve special characters and whitespace", () => {
  const parts = changes(
    ["A & B"],
    [{ ...example[0], index: 0, decision: "Accepted", edit: "A  < B" }],
  )[0];
  assert.equal(
    parts
      .filter((x) => !x.removed)
      .map((x) => x.value)
      .join(""),
    "A  < B",
  );
});
