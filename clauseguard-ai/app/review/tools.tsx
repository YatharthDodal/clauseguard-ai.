import { invoke, extractFile } from "./desk";
import { useState } from "react";
import { Book, defaults, policies, Finding } from "../../lib/policy";
export function Editor({
  book,
  save,
}: {
  book: Book;
  save: (b: Book) => void;
}) {
  const [note, N] = useState("");
  const [draft, set] = useState(book);
  function change(i: number, patch: Partial<Book[number]>) {
    set(draft.map((r, j) => (i === j ? { ...r, ...patch } : r)));
  }
  return (
    <form
      className="editor"
      onSubmit={(e) => {
        e.preventDefault();
        save(draft);
      }}
    >
      <h1>Contract playbook</h1>
      <p className="featureIntro">
        Set the rules Gemini checks during review. Adjust limits or import
        policies, then enable the rules you want to use.
      </p>
      <label>
        Import policies from DOCX or PDF
        <input
          type="file"
          hidden
          accept=".pdf,.docx"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            e.target.value = "";
            N("Extracting policies with Gemini…");
            try {
              const result = await invoke(
                await extractFile(file),
                draft,
                "import",
              );
              const items = result.items.slice(0, 15 - draft.length);
              set([
                ...draft,
                ...items.map((x: any) => ({ ...x, enabled: false, limit: 0 })),
              ]);
              N(
                items.length +
                  " of " +
                  result.items.length +
                  " proposals added below. Review and enable each before saving. Maximum 15 rules.",
              );
            } catch (e) {
              N("Import failed. Check the document and retry.");
            }
          }}
        />
      </label>
      <p role="status">{note}</p>
      <p>
        Saved in this browser. New reviews use your saved policies. Existing
        findings keep the rules used for that review.
      </p>
      {draft.map((r, i) => (
        <section key={i}>
          <div className="bar">
            <b>{i < 7 ? r.name : "Custom rule"}</b>
            <label>
              <input
                type="checkbox"
                checked={r.enabled}
                onChange={(e) => change(i, { enabled: e.target.checked })}
              />
              Enabled
            </label>
            {i >= 7 && (
              <button
                type="button"
                onClick={() => set(draft.filter((_, j) => j !== i))}
              >
                Remove
              </button>
            )}
          </div>
          {i >= 7 && (
            <input
              aria-label="Rule name"
              required
              maxLength={60}
              placeholder="Rule name"
              value={r.name}
              onChange={(e) => change(i, { name: e.target.value })}
            />
          )}
          {i < 4 ? (
            <>
              <input
                aria-label={r.name}
                type="number"
                required
                min={1}
                max={365}
                value={r.limit || ""}
                onChange={(e) => change(i, { limit: Number(e.target.value) })}
              />{" "}
              {i === 3 ? "months maximum" : "days minimum"}
              <p>{policies(draft)[i][1]}</p>
            </>
          ) : (
            <textarea
              aria-label={r.name || "Requirement"}
              required
              maxLength={500}
              placeholder="State the requirement"
              value={r.text}
              onChange={(e) => change(i, { text: e.target.value })}
            />
          )}
        </section>
      ))}
      <div className="actions">
        <button
          type="button"
          disabled={draft.length >= 15}
          onClick={() =>
            set([...draft, { name: "", text: "", enabled: true, limit: 0 }])
          }
        >
          Add rule
        </button>
        <button type="button" onClick={() => set(defaults)}>
          Restore defaults
        </button>
        <button
          className="primary"
          disabled={
            !draft.some((r) => r.enabled) ||
            draft.some((r) => !r.name.trim() || !r.text.trim())
          }
        >
          Save playbook
        </button>
      </div>
    </form>
  );
}
export function confidence(f: Finding) {
  if (
    f.index < 0 ||
    /could not be verified|unverified|different values/i.test(f.reason)
  )
    return "Low confidence · Evidence is missing, inconsistent or unverified. Check the original contract.";
  if (f.status === "Review")
    return "Human decision required · The policy requires escalation or a condition remains unresolved. Check the reason above before accepting.";
  if (f.rule < 4)
    return "High confidence in the numeric comparison · The amount and unit match the source. Check exceptions separately.";
  return "Moderate confidence · The model interpreted the clause against the policy. Confirm the parties and scope.";
}
export async function readResult(res: Response, step: (s: string) => void) {
  if (!res.ok) throw Error((await res.json()).error);
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done)
      throw Error("Review interrupted. Your previous results are unchanged.");
    buffer += value;
    while (buffer.includes("\n")) {
      const pos = buffer.indexOf("\n");
      const event = JSON.parse(buffer.slice(0, pos));
      buffer = buffer.slice(pos + 1);
      if (event.error) throw Error(event.error);
      if (event.stage) step(event.stage);
      if (event.findings || event.items || event.answer || event.email)
        return event;
    }
  }
}
