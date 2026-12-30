"use client";
import { Desk, Signals, Snapshot, Rail, RecordData } from "./desk";
import "./desk.css";
import "./portfolio.css";
import { Editor, confidence, readResult } from "./tools";
import { useEffect, useState } from "react";
import {
  BookOpen,
  ShieldCheck,
  Upload,
  Download,
  FileText,
  Sparkles,
  RotateCw,
  ChevronDown,
  Check,
  Columns2,
} from "lucide-react";
import { diffWords } from "diff";
import sample from "../../lib/sample.json";

import { Finding, defaults, policies } from "../../lib/policy";
export default function Page() {
  const [view, V] = useState("Review"),
    [history, H] = useState<RecordData[]>([]),
    [info, I] = useState<Partial<RecordData>>({}),
    [audit, U] = useState<string[]>([]),
    [message, M] = useState("");
  const book = view === "Playbook";
  function B(open: boolean) {
    V(open ? "Playbook" : "Review");
  }
  const [settings, setSettings] = useState(defaults),
    [applied, setApplied] = useState(defaults),
    [steps, setSteps] = useState<string[]>([]);
  const rules = policies(applied);
  useEffect(() => {
    try {
      H(JSON.parse(localStorage.getItem("cg-records") || "[]"));
      const stored = localStorage.getItem("cg-book-v1");
      if (stored) setSettings(JSON.parse(stored));
    } catch {}
  }, []);
  const [source, setSource] = useState<File>();
  const [exporting, setExporting] = useState(false);
  const [trace, setTrace] = useState<string[]>([]);
  const [lines, L] = useState<string[]>([]),
    [rows, R] = useState<Finding[]>([]),
    [title, T] = useState(""),
    [active, A] = useState(0),
    [filter, F] = useState("All"),
    [busy, W] = useState(false),
    [error, E] = useState(""),
    [original, O] = useState(false);
  async function run(file?: File) {
    W(true);
    setSteps([]);
    E("");
    try {
      let data = lines.length ? lines : sample;
      if (file) {
        if (file.size > 5000000)
          throw Error("Choose a DOCX or PDF under 5 MB.");
        if (/\.pdf$/i.test(file.name)) {
          data = await (await import("../../lib/pdf")).extractPdf(file);
        } else {
          const raw = (
            await (
              await import("mammoth")
            ).extractRawText({ arrayBuffer: await file.arrayBuffer() })
          ).value;
          data = raw
            .split(/\n/)
            .map((x) => x.trim())
            .filter(Boolean);
        }
        if (
          data.some(
            (x) => x.startsWith("Track B") && x.includes("Sample Input Pack"),
          )
        )
          data = data.slice(
            data.indexOf("VENDOR SERVICES AGREEMENT"),
            data.findIndex((x) => x.startsWith("4. What your agent")),
          );
        if (!data.length) throw Error("No document text found.");
      }
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines: data, book: settings }),
      });
      const result = await readResult(res, (s) =>
        setSteps((prev) => [...prev, s]),
      );
      setApplied(settings);
      if (!res.ok) throw Error(result.error);
      if (file) setSource(file);
      L(data);
      R(result.findings);
      setTrace(result.trace);
      I({
        snapshot: result.snapshot,
        conflicts: result.conflicts,
        complete: result.complete,
      });
      U([new Date().toLocaleString() + " · Review completed"]);
      M("");
      if (!file && !lines.length) T("Vendor Services Agreement");
      A(0);
      F("All");
      O(false);
      B(false);
      if (file) T(file.name.replace(/\.(docx|pdf)$/i, ""));
    } catch (e) {
      E(e instanceof Error ? e.message : "Review failed");
    } finally {
      W(false);
    }
  }
  function decide(f: Finding, decision: string, edit = f.edit) {
    if (
      decision === "Accepted" &&
      f.status === "Review" &&
      !confirm(
        "This clause needs human review. Confirm the required approvals before accepting this edit.",
      )
    )
      return;
    const linked = rows.filter((x) => x.index === f.index && x !== f);
    if (
      decision &&
      linked.length &&
      !confirm(
        "This decision also covers the following findings. Confirm you have reviewed them before continuing.\n\n" +
          linked.map((x) => rules[x.rule][0] + " — " + x.reason).join("\n"),
      )
    )
      return;
    M("");
    U((a) => [
      ...a,
      new Date().toLocaleString() +
        " · " +
        rules[f.rule][0] +
        " · paragraph " +
        (f.index + 1) +
        " · " +
        (decision || "Undone") +
        (edit !== f.edit ? " · manually edited" : ""),
    ]);
    R(
      rows.map((x) =>
        x === f || (x.index === f.index && x.index >= 0)
          ? { ...x, decision, edit }
          : x,
      ),
    );
  }
  async function download(pdf = false) {
    setExporting(true);
    E("");
    try {
      const { changes, patchOriginal, buildDraft } =
        await import("../../lib/word");
      const parts = changes(lines, rows);
      const isPdf = source?.name.toLowerCase().endsWith(".pdf");
      const unchanged = !parts.some((p) => p.some((x) => x.added || x.removed));
      let blob: Blob | undefined =
        source && unchanged && pdf === !!isPdf
          ? source
          : source && !isPdf
            ? await patchOriginal(source, lines, parts).catch(() => undefined)
            : undefined;
      if (!blob) {
        if (
          source &&
          !confirm(
            "The source layout cannot be preserved. Rebuild the " +
              (pdf ? "PDF" : "Word document") +
              " from the reviewed text? Images, comments and prior revisions will be omitted.",
          )
        )
          return;
        blob = await buildDraft(parts);
      }
      if (pdf && blob !== source) {
        await (await import("../../lib/pdf")).printDraft(blob, title);
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = title + (pdf ? " - review.pdf" : " - review.docx");
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch {
      E((pdf ? "PDF" : "Word") + " export failed. Please retry.");
    } finally {
      setExporting(false);
    }
  }
  const record: RecordData = {
    ...info,
    title,
    lines,
    rows,
    applied,
    trace,
    audit,
    date: new Date().toISOString(),
  };
  function persist(records: RecordData[]) {
    try {
      localStorage.setItem("cg-records", JSON.stringify(records));
      H(records);
      return true;
    } catch {
      alert("Browser storage full or disabled. No changes saved.");
      return false;
    }
  }
  function restore(r: RecordData) {
    if (
      lines.length &&
      !confirm("Replace the active review with this snapshot?")
    )
      return;
    I(r);
    T(r.title);
    L(r.lines);
    R(r.rows);
    setApplied(r.applied);
    setTrace(r.trace);
    U(r.audit);
    setSource(undefined);
    A(0);
    F("All");
    O(false);
    V("Review");
    E("");
    M(
      r.demo
        ? "Fictional example · Reanalyze to run a fresh Gemini review."
        : "Restored from a saved snapshot. Exports use a rebuilt layout.",
    );
  }
  const tabs = ["All", "Deviation", "Review", "Pass"];
  return (
    <>
      <Rail has={!!lines.length} view={view} go={V} busy={busy || exporting} />
      <main className="workspace">
        {!book && view !== "Review" ? (
          <Desk
            key={view}
            view={view}
            record={record}
            history={history}
            restore={restore}
            remove={(i) => {
              if (confirm("Delete this saved review from this browser?"))
                persist(history.filter((_, j) => i !== j));
            }}
            go={V}
            jump={(i) => {
              V("Review");
              F("All");
              A(i);
              setTimeout(() => {
                document
                  .getElementById("row" + i)
                  ?.scrollIntoView({ block: "nearest" });
                document
                  .getElementById("line" + rows[i].index)
                  ?.scrollIntoView({ block: "nearest" });
              }, 80);
            }}
          />
        ) : book ? (
          <Editor
            book={settings}
            save={(b) => {
              setSettings(b);
              localStorage.setItem("cg-book-v1", JSON.stringify(b));
              B(false);
              window.scrollTo(0, 0);
            }}
          />
        ) : !lines.length ? (
          <div className="startReview">
            <small>PROCUREMENT WORKSPACE</small>
            <h1>Start a contract review</h1>
            <p>
              Find policy gaps, review proposed edits and export a marked-up
              agreement. Gemini checks{" "}
              {settings.filter((r) => r.enabled).length} active{" "}
              {JSON.stringify(settings) === JSON.stringify(defaults)
                ? "Zycus"
                : "custom"}{" "}
              playbook rules.
            </p>
            <section className="choices">
              <div>
                <Upload />
                <h2>Use your own contract</h2>
                <p>Choose a DOCX or searchable PDF up to 5 MB.</p>
                <input
                  type="file"
                  id="agreement"
                  hidden
                  accept=".docx,.pdf"
                  disabled={busy}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) run(f);
                    e.target.value = "";
                  }}
                />
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => document.getElementById("agreement")?.click()}
                >
                  Upload contract
                </button>
              </div>
              <div>
                <FileText />
                <h2>Explore a sample</h2>
                <p>
                  Review the Northwind Vendor Services Agreement from the Zycus
                  assignment.
                </p>
                <button disabled={busy} onClick={() => run()}>
                  Try Zycus sample
                </button>
              </div>
            </section>
            {busy && (
              <>
                <div className="live" role="status">
                  {steps.length
                    ? steps.map((s, i) => (
                        <span key={s}>
                          {i === steps.length - 1 ? "● " : "✓ "}
                          {s}
                        </span>
                      ))
                    : "Preparing document…"}
                  <progress
                    max="5"
                    value={steps.length ? steps.length - 0.5 : 0}
                  />
                </div>
              </>
            )}

            {error && <p role="alert">{error}</p>}
            <footer>
              Both options start a fresh Gemini analysis. Only upload contracts
              you’re authorized to share.
            </footer>
          </div>
        ) : (
          <>
            <div className="bar">
              <div>
                <small>
                  {info.demo ? "EXAMPLE REVIEW" : "GEMINI REVIEW"}　 /　{" "}
                  {JSON.stringify(applied) === JSON.stringify(defaults)
                    ? "ZYCUS"
                    : "CUSTOM"}
                  PLAYBOOK
                </small>
                <h1>{title}</h1>
              </div>
              <button
                disabled={busy || exporting}
                onClick={() => {
                  if (
                    rows.some((r) => r.decision) &&
                    !confirm(
                      "Discard current decisions and start a new review?",
                    )
                  )
                    return;
                  L([]);
                  R([]);
                  setSource(undefined);
                  setTrace([]);
                  I({});
                  M("");
                  U([]);
                  T("");
                  E("");
                }}
              >
                New review
              </button>
              <button
                disabled={busy || !!info.demo}
                title={
                  info.demo ? "Reanalyze before saving an example" : undefined
                }
                onClick={() => {
                  if (
                    confirm(
                      "Store this contract text, decisions and findings in this browser until you delete the saved review?",
                    )
                  ) {
                    if (persist([record, ...history]))
                      M("Saved in Contracts on this device.");
                  }
                }}
              >
                Save review
              </button>
              <button disabled={busy} onClick={() => run()}>
                <RotateCw />
                Reanalyze
              </button>
              <label>
                <Upload />
                Upload file
                <input
                  type="file"
                  hidden
                  disabled={busy || exporting}
                  accept=".docx,.pdf"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) run(f);
                    e.target.value = "";
                  }}
                />
              </label>
              <button
                className="primary"
                disabled={busy || exporting}
                onClick={() => download()}
              >
                <Download />
                {exporting ? "Exporting…" : "Export Word"}
              </button>
              <button
                disabled={busy || exporting}
                onClick={() => download(true)}
              >
                <Download />
                Export PDF
              </button>
            </div>
            {message && <p role="status">{message}</p>}
            <p className="featureIntro">
              Select a finding to inspect the evidence. Accept, edit or keep the
              original wording before exporting.
            </p>
            <Snapshot record={record} />
            {info.complete === false && (
              <p role="alert">
                Conflict check incomplete. Confirm all clauses manually.
              </p>
            )}
            {!!info.conflicts?.length && (
              <button onClick={() => V("Risk report")}>
                {info.conflicts.length} cross-clause conflicts · Inspect
              </button>
            )}
            <footer>
              Uploads send extracted text to Gemini for review. New reviews
              replace current decisions. Word tracks accepted edits. For a clean
              PDF, choose Save as PDF in the print dialog. Pagination may vary.
            </footer>
            {busy && (
              <>
                <div className="live" role="status">
                  {steps.length
                    ? steps.map((s, i) => (
                        <span key={s}>
                          {i === steps.length - 1 ? "● " : "✓ "}
                          {s}
                        </span>
                      ))
                    : "Preparing document…"}
                  <progress
                    max="5"
                    value={steps.length ? steps.length - 0.5 : 0}
                  />
                </div>
              </>
            )}
            {!busy && trace.length > 0 && (
              <details>
                <summary>Agent activity · Last completed review</summary>
                {trace.map((step) => (
                  <p key={step}>{step}</p>
                ))}
              </details>
            )}
            {error && <p role="alert">{error}</p>}
            {JSON.stringify(settings) !== JSON.stringify(applied) && (
              <p className="pending">
                Playbook changed. Reanalyze to apply the saved rules.
              </p>
            )}
            <div className="metrics">
              {["Open findings", "High risk", "Human review", "Passed"].map(
                (label, i) => (
                  <div key={label}>
                    <b>
                      {
                        rows.filter((f) =>
                          i === 3
                            ? f.status === "Pass"
                            : !f.decision &&
                              f.status !== "Pass" &&
                              (i === 0 ||
                                (i === 1
                                  ? f.risk === "High"
                                  : f.status === "Review")),
                        ).length
                      }
                    </b>
                    {label}
                  </div>
                ),
              )}
            </div>
            <div className="grid" inert={busy}>
              <article>
                <div className="toolbar">
                  <FileText />
                  Contract <span />
                  <button
                    className={!original ? "tint" : ""}
                    onClick={() => O(false)}
                  >
                    Redlines
                  </button>
                  <button
                    className={original ? "tint" : ""}
                    onClick={() => O(true)}
                  >
                    Original
                  </button>
                </div>
                <div className="paper">
                  {lines.map((s, i) => {
                    const f = rows.find((x) => x.index === i && x.edit);
                    const focused = rows[active]?.index === i;
                    const edit =
                      original || !f || f.decision === "Rejected" ? s : f.edit;
                    return (
                      <div
                        id={"line" + i}
                        className={focused ? "focus" : ""}
                        key={i}
                        onClick={() => {
                          const j = rows.findIndex((x) => x.index === i);
                          if (j >= 0) {
                            F("All");
                            A(j);
                            document
                              .getElementById("row" + j)
                              ?.scrollIntoView({ block: "nearest" });
                          }
                        }}
                      >
                        {f?.decision === "Accepted" && !original
                          ? edit
                          : diffWords(s, edit).map((d, k) =>
                              d.added ? (
                                <ins key={k}>{d.value}</ins>
                              ) : d.removed ? (
                                <del key={k}>{d.value}</del>
                              ) : (
                                <span key={k}>{d.value}</span>
                              ),
                            )}
                      </div>
                    );
                  })}
                </div>
              </article>
              <aside>
                <div className="toolbar">
                  <Sparkles />
                  Review findings <span />
                  {
                    rows.filter((x) => x.decision || x.status === "Pass").length
                  }{" "}
                  / {rows.length} resolved
                </div>
                <div className="tabs">
                  {tabs.map((t) => (
                    <button
                      key={t}
                      className={filter === t ? "tint" : ""}
                      onClick={() => F(t)}
                    >
                      {t === "Deviation" ? "Deviations" : t}{" "}
                      {rows.filter((x) => t === "All" || x.status === t).length}
                    </button>
                  ))}
                </div>
                {rows.map((f, j) =>
                  filter !== "All" && filter !== f.status ? null : (
                    <section
                      id={"row" + j}
                      key={j}
                      className={active === j ? "selected" : ""}
                    >
                      <button
                        className="heading"
                        onClick={() => {
                          A(active === j ? -1 : j);
                          document
                            .getElementById("line" + f.index)
                            ?.scrollIntoView({ block: "nearest" });
                        }}
                      >
                        <i className={f.status} />
                        {rules[f.rule][0]}
                        <span />
                        <em>{f.decision || f.status}</em>
                        <ChevronDown />
                      </button>
                      {active === j && (
                        <>
                          <small>
                            {f.risk.toUpperCase()} RISK　 ·　{" "}
                            {f.status === "Review"
                              ? "HUMAN REVIEW"
                              : "EVIDENCE MATCHED"}
                          </small>
                          <p>{f.reason}</p>
                          {f.impact && (
                            <p>
                              <b>{f.category} impact</b> · {f.impact}
                            </p>
                          )}
                          <Signals f={f} />
                          <p className="confidence">{confidence(f)}</p>
                          {f.quote && (
                            <details>
                              <summary>Verified source text</summary>
                              <p>{f.quote}</p>
                            </details>
                          )}
                          <blockquote>
                            <b>Playbook rule</b>
                            <br />
                            {rules[f.rule][1]}
                          </blockquote>
                          {f.index >= 0 && f.status !== "Pass" && (
                            <>
                              <footer>
                                Actions apply to the entire paragraph and its
                                linked findings.
                              </footer>
                              {f.decision ? (
                                <button onClick={() => decide(f, "")}>
                                  Undo decision
                                </button>
                              ) : (
                                <div className="actions">
                                  {f.edit && (
                                    <button
                                      className="primary"
                                      onClick={() => decide(f, "Accepted")}
                                    >
                                      <Check />
                                      Accept
                                    </button>
                                  )}
                                  <button
                                    onClick={() => {
                                      const edit = prompt(
                                        "Review paragraph",
                                        f.edit || lines[f.index],
                                      );
                                      if (edit?.trim())
                                        decide(f, "Accepted", edit);
                                    }}
                                  >
                                    Edit & accept
                                  </button>
                                  <button onClick={() => decide(f, "Rejected")}>
                                    Keep original
                                  </button>
                                </div>
                              )}
                            </>
                          )}
                        </>
                      )}
                    </section>
                  ),
                )}
              </aside>
            </div>
          </>
        )}
      </main>
    </>
  );
}
