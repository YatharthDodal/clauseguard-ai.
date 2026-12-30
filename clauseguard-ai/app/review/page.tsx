"use client";
import Theme from "../theme";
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
  const [settings, setSettings] = useState(defaults),
    [applied, setApplied] = useState(defaults),
    [steps, setSteps] = useState<string[]>([]);
  const rules = policies(applied);
  useEffect(() => {
    try {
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
    [book, B] = useState(false),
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
        if (file.size > 5000000) throw Error("Choose a DOCX under 5 MB.");
        const raw = (
          await (
            await import("mammoth")
          ).extractRawText({ arrayBuffer: await file.arrayBuffer() })
        ).value;
        data = raw
          .split(/\n/)
          .map((x) => x.trim())
          .filter(Boolean);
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
      if (!file && !lines.length) T("Vendor Services Agreement");
      A(0);
      F("All");
      O(false);
      B(false);
      if (file) T(file.name.replace(/\.docx$/i, ""));
    } catch (e) {
      E(e instanceof Error ? e.message : "Review failed");
    } finally {
      W(false);
    }
  }
  function decide(f: Finding, decision: string, edit = f.edit) {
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
    R(
      rows.map((x) =>
        x === f || (x.index === f.index && x.index >= 0)
          ? { ...x, decision, edit }
          : x,
      ),
    );
  }
  async function download() {
    setExporting(true);
    E("");
    try {
      const { changes, patchOriginal, buildDraft } =
        await import("../../lib/word");
      const parts = changes(lines, rows);
      let blob = source
        ? await patchOriginal(source, lines, parts).catch(() => undefined)
        : undefined;
      if (!blob) {
        if (
          source &&
          !confirm(
            "The original layout could not be preserved. Export a new Word document using only the reviewed text and tracked changes? Images, comments and existing revisions will be omitted.",
          )
        )
          return;
        blob = await buildDraft(parts);
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = title + " - review.docx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch {
      E("Word export failed. Please retry.");
    } finally {
      setExporting(false);
    }
  }
  const tabs = ["All", "Deviation", "Review", "Pass"];
  return (
    <>
      <header>
        <a href="/" style={{ color: "inherit", textDecoration: "none" }}>
          <strong>
            <ShieldCheck />
            ClauseGuard
          </strong>
        </a>
        <button className={!book ? "nav on" : "nav"} onClick={() => B(false)}>
          <Columns2 />
          Review
        </button>
        <button
          disabled={busy}
          className={book ? "nav on" : "nav"}
          onClick={() => B(true)}
        >
          <BookOpen />
          Playbook
        </button>
        <div style={{ marginLeft: "auto" }}>
          <Theme />
        </div>
      </header>
      <main>
        {book ? (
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
            <small>CONTRACT REVIEW</small>
            <h1>Start a new review</h1>
            <p>
              Gemini will check your contract against{" "}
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
                <p>Choose a Word document up to 5 MB.</p>
                <input
                  type="file"
                  id="agreement"
                  hidden
                  accept=".docx"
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
                    max="4"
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
                  GEMINI REVIEW　 /　{" "}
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
                  T("");
                  E("");
                }}
              >
                New review
              </button>
              <button disabled={busy} onClick={() => run()}>
                <RotateCw />
                Reanalyze
              </button>
              <label>
                <Upload />
                Upload DOCX
                <input
                  type="file"
                  hidden
                  disabled={busy}
                  accept=".docx"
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
                onClick={download}
              >
                <Download />
                {exporting ? "Exporting…" : "Export Word"}
              </button>
            </div>
            <footer>
              Uploads send extracted text to Gemini for review. New reviews
              replace current decisions. Word tracks only edits you accept here
              (.docx).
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
                    max="4"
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
