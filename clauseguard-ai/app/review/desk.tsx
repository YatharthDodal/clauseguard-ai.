import { Cloud } from "./cloud";
import { useState } from "react";
import {
  LayoutDashboard,
  Files,
  Columns2,
  ChartNoAxesCombined,
  MessagesSquare,
  Handshake,
  History,
  Activity,
  GitCompare,
  BookOpen,
  Printer,
  ArrowRight,
  FileText,
  Trash2,
  ShieldCheck,
} from "lucide-react";
import { Book, Finding, policies } from "../../lib/policy";
import { readResult } from "./tools";
import Theme from "../theme";

export type RecordData = {
  title: string;
  lines: string[];
  rows: Finding[];
  applied: Book;
  trace: string[];
  audit: string[];
  snapshot?: {
    vendor: string;
    customer: string;
    effective: string;
    term: string;
    value: string;
  };
  conflicts?: {
    first: number;
    second: number;
    reason: string;
    quoteA: string;
    quoteB: string;
  }[];
  complete?: boolean;
  date: string;
};
export const menu = [
  ["Review", Columns2],
  ["Dashboard", LayoutDashboard],
  ["Contracts", Files],
  ["Risk report", ChartNoAxesCombined],
  ["Compare", GitCompare],
  ["Ask contract", MessagesSquare],
  ["Negotiation", Handshake],
  ["Playbook", BookOpen],
  ["Agent activity", Activity],
  ["Audit trail", History],
] as const;
export function Rail({
  view,
  go,
  has,
  busy,
}: {
  view: string;
  go: (s: string) => void;
  has: boolean;
  busy: boolean;
}) {
  return (
    <nav className="rail">
      <a href="/">
        <strong>
          <ShieldCheck />
          ClauseGuard
        </strong>
      </a>
      {menu.map(([name, Icon], i) => (
        <div key={name}>
          {[0, 3, 7].includes(i) && (
            <small>
              {i === 0 ? "WORKSPACE" : i === 3 ? "ANALYSIS" : "CONTROLS"}
            </small>
          )}
          <button
            className={view === name ? "current" : ""}
            disabled={busy || (!has && ![0, 1, 2, 7].includes(i))}
            title={
              !has && ![0, 1, 2, 7].includes(i)
                ? "Start a review to unlock"
                : name
            }
            onClick={() => go(name)}
          >
            <Icon />
            {name}
          </button>
        </div>
      ))}
      <div className="appearance">
        <Theme />
        Appearance
      </div>
    </nav>
  );
}
export async function invoke(
  lines: string[],
  book: Book,
  mode = "review",
  question = "",
  step: (s: string) => void = () => {},
) {
  return readResult(
    await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lines, book, mode, question }),
    }),
    step,
  );
}
export async function extractFile(file: File) {
  if (file.size > 5e6) throw Error("Use a file up to 5 MB.");
  if (/\.pdf$/i.test(file.name))
    return (await import("../../lib/pdf")).extractPdf(file);
  if (!/\.docx$/i.test(file.name)) throw Error("Select a DOCX or PDF.");
  return (
    await (
      await import("mammoth")
    ).extractRawText({ arrayBuffer: await file.arrayBuffer() })
  ).value
    .split(/\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}
export function score(rows: Finding[]) {
  const groups = new Map<number, number>();
  for (const f of rows.filter((r) => r.quote)) {
    const weight =
      f.status === "Pass"
        ? 0
        : f.risk === "High"
          ? 1
          : f.risk === "Medium"
            ? 0.6
            : 0.3;
    groups.set(f.rule, Math.max(weight, groups.get(f.rule) || 0));
  }
  return groups.size
    ? Math.round(
        (100 * Array.from(groups.values()).reduce((a, b) => a + b, 0)) /
          groups.size,
      )
    : null;
}
export function Snapshot({ record }: { record: RecordData }) {
  const s = record.snapshot;
  return (
    <div className="snapshot">
      <div>
        <small>RISK INDEX</small>
        <b>{score(record.rows) ?? "—"} / 100</b>
      </div>
      {[
        ["Vendor", s?.vendor],
        ["Customer", s?.customer],
        ["Term", s?.term],
        ["Value", s?.value],
        ["Effective", s?.effective],
      ].map(([label, value]) => (
        <div key={label}>
          <small>{label}</small>
          <b>{value || "Unspecified"}</b>
        </div>
      ))}
    </div>
  );
}
export function Signals({ f }: { f: Finding }) {
  if (!f.signals) return null;
  return (
    <details>
      <summary>
        Evidence score · {f.signals.reduce((a, b) => a + b, 0)}/100
      </summary>
      {[
        "Verified quote",
        "Clear policy decision",
        "Numeric check",
        "Independent approval",
        "No detected conflict",
      ].map((label, i) => (
        <p key={label}>
          {label} · {f.signals![i]}/{[25, 20, 20, 20, 15][i]}
        </p>
      ))}
      <footer>
        Heuristic support for a proposed edit. Unavailable checks earn no
        points. Escalation rules always apply.
      </footer>
      {f.verification && <p>Verifier · {f.verification}</p>}
    </details>
  );
}
function status(rows: Finding[], i: number) {
  const items = rows.filter((r) => r.rule === i);
  return items.some((r) => r.index < 0)
    ? "Missing"
    : items.some((r) => r.status === "Review")
      ? "Review"
      : items.some((r) => r.status === "Deviation")
        ? "Deviation"
        : "Pass";
}
export function Desk({
  view,
  record: r,
  history,
  restore,
  remove,
  jump,
  go,
}: {
  view: string;
  record: RecordData;
  history: RecordData[];
  restore: (x: RecordData) => void;
  remove: (i: number) => void;
  jump: (i: number) => void;
  go: (name: string) => void;
}) {
  const [response, set] = useState<any>(),
    [query, Q] = useState(""),
    [waiting, W] = useState(""),
    [err, E] = useState("");
  const rules = policies(r.applied);
  async function send(mode: string, file?: File) {
    W("Analyzing…");
    E("");
    set(undefined);
    try {
      const lines = file
        ? await extractFile(file)
        : mode === "review"
          ? r.lines.map(
              (s, i) =>
                r.rows.find((f) => f.index === i && f.decision === "Accepted")
                  ?.edit || s,
            )
          : r.lines;
      set(await invoke(lines, r.applied, mode, query, W));
    } catch (e) {
      E(e instanceof Error ? e.message : "Request failed");
    } finally {
      W("");
    }
  }
  const stats = [
    ["Saved reviews", history.length],
    [
      "High-risk findings",
      history
        .flatMap((x) => x.rows)
        .filter((x) => x.risk === "High" && x.status !== "Pass").length,
    ],
    [
      "Awaiting review",
      history
        .flatMap((x) => x.rows)
        .filter((x) => x.status === "Review" && !x.decision).length,
    ],
    [
      "Accepted edits",
      history.reduce(
        (a, x) =>
          a +
          new Set(
            x.rows.filter((f) => f.decision === "Accepted").map((f) => f.index),
          ).size,
        0,
      ),
    ],
  ];
  return (
    <div className="desk">
      <small>CLAUSEGUARD　 /　 {view.toUpperCase()}</small>
      <h1>{view}</h1>
      {["Dashboard", "Contracts"].includes(view) ? (
        <>
          {view === "Contracts" && <Cloud current={r} restore={restore} />}
          {view === "Dashboard" && (
            <div className="metrics">
              {stats.map(([label, n]) => (
                <div key={label}>
                  <b>{n}</b>
                  {label}
                </div>
              ))}
            </div>
          )}
          <section>
            {history.length > 0 && view === "Dashboard" && (
              <>
                <h2>Risk distribution</h2>
                {["High", "Medium", "Low"].map((level) => {
                  const all = history
                    .flatMap((x) => x.rows)
                    .filter((x) => x.status !== "Pass");
                  const count = all.filter((f) => f.risk === level).length;
                  return (
                    <div key={level} className="distribution">
                      {level}
                      <progress value={count} max={all.length || 1} />
                      {count}
                    </div>
                  );
                })}
              </>
            )}
            <h2>Saved reviews</h2>
            <p>
              Only reviews you save in this browser appear here. Restoring one
              replaces the workspace. Original files are not stored.
            </p>
            {!history.length && (
              <button className="primary" onClick={() => go("Review")}>
                Go to workspace <ArrowRight />
              </button>
            )}
            {history.map((h, i) => (
              <div className="record" key={i}>
                <FileText />
                <div>
                  <b>{h.title}</b>
                  <p>
                    {new Date(h.date).toLocaleString()} · Risk{" "}
                    {score(h.rows) ?? "—"}/100
                  </p>
                </div>
                <button onClick={() => restore(h)}>Open</button>
                <button aria-label="Delete review" onClick={() => remove(i)}>
                  <Trash2 />
                </button>
              </div>
            ))}
          </section>
        </>
      ) : (
        <>
          <p>{r.title}</p>
          {view === "Risk report" && (
            <>
              <button className="primary" onClick={() => window.print()}>
                <Printer />
                Print / Save report as PDF
              </button>
              <Snapshot record={r} />
              <p>
                Risk uses the highest severity per policy with quoted evidence.
                High counts 100, medium 60, low 30 and pass 0. The index
                averages those values before edits.{" "}
                {r.rows.filter((f) => !f.quote).length} findings lack verified
                evidence. This is a prioritization aid.
              </p>
              <section>
                <h2>Cross-clause conflicts</h2>
                {!r.complete && <p>Incomplete check. Confirm manually.</p>}
                {r.complete && !r.conflicts?.length && (
                  <p>
                    No conflicting passages identified by the conflict agent.
                  </p>
                )}
                {r.conflicts?.map((c, i) => (
                  <blockquote key={i}>
                    <b>
                      Paragraphs {c.first + 1} and {c.second + 1}
                    </b>
                    <p>{c.reason}</p>“{c.quoteA}”<br />“{c.quoteB}”
                  </blockquote>
                ))}
              </section>
              <h2>Policy coverage</h2>
              {r.rows.map((f, i) => (
                <section key={i}>
                  <div className="bar">
                    <b>
                      {rules[f.rule][0]} · {f.status} · {f.risk} risk
                    </b>
                    <button onClick={() => jump(i)}>
                      Inspect <ArrowRight />
                    </button>
                  </div>
                  <p>{rules[f.rule][1]}</p>
                  <p>
                    {f.reason} {f.impact}
                  </p>
                  {f.quote && <blockquote>{f.quote}</blockquote>}
                  <p>
                    {f.decision || "No decision"}{" "}
                    {f.signals &&
                      " · Evidence " +
                        f.signals.reduce((a, b) => a + b, 0) +
                        "/100"}
                  </p>
                  {f.edit && <p>Proposed wording · {f.edit}</p>}
                </section>
              ))}
            </>
          )}
          {view === "Compare" && (
            <section>
              <h2>Reassess a new version</h2>
              <p>
                Use the same playbook to check the accepted changes or a revised
                document. This sends the revised text to Gemini and leaves the
                current review intact.
              </p>
              <div className="actions">
                <button
                  disabled={
                    !!waiting || !r.rows.some((f) => f.decision === "Accepted")
                  }
                  onClick={() => send("review")}
                >
                  Check accepted edits
                </button>
                <label>
                  Upload revision
                  <input
                    hidden
                    disabled={!!waiting}
                    type="file"
                    accept=".docx,.pdf"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) send("review", f);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
              {response && (
                <>
                  <h2>
                    Risk index {score(r.rows) ?? "—"} →{" "}
                    {score(response.findings) ?? "—"}
                  </h2>
                  {rules.map(([name], i) => {
                    if (!r.applied[i].enabled) return null;
                    const from = status(r.rows, i),
                      to = status(response.findings, i);
                    return (
                      <div className="record" key={i}>
                        <div>{name}</div>
                        <b>
                          {from} → {to}
                        </b>
                        <span>
                          {from === to
                            ? "Unchanged"
                            : to === "Pass"
                              ? "Now passes"
                              : from === "Pass"
                                ? "New issue"
                                : "Recheck"}
                        </span>
                      </div>
                    );
                  })}
                </>
              )}
            </section>
          )}
          {view === "Ask contract" && (
            <section>
              <h2>Ask about the original agreement</h2>
              <p>
                Answers require a matching source quote. Check the cited
                language before relying on the interpretation.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  send("ask");
                }}
              >
                <textarea
                  required
                  value={query}
                  maxLength={1500}
                  onChange={(e) => {
                    Q(e.target.value);
                    set(undefined);
                  }}
                  placeholder="Who owns data created through the service?"
                />
                <button
                  className="primary"
                  disabled={!!waiting || !query.trim()}
                >
                  Ask Gemini
                </button>
              </form>
              {response && (
                <>
                  <p>{response.answer}</p>
                  {response.citations.map((c: any, i: number) => (
                    <blockquote key={i}>
                      Paragraph {c.index + 1} · “{c.quote}”
                    </blockquote>
                  ))}
                </>
              )}
            </section>
          )}
          {view === "Negotiation" && (
            <section>
              <h2>Prepare a vendor response</h2>
              <p>
                Based on the original agreement and active review policies.
                Nothing is sent.
              </p>
              <select value={query} onChange={(e) => Q(e.target.value)}>
                <option value="">Balanced negotiation</option>
                <option>Strict compliance</option>
                <option>
                  Prioritize critical issues and defer minor requests
                </option>
              </select>
              <button
                disabled={!!waiting}
                className="primary"
                onClick={() => send("strategy")}
              >
                Draft response
              </button>
              {response && (
                <>
                  {response.positions?.map((item: any, i: number) => (
                    <details key={i}>
                      <summary>{item.topic}</summary>
                      <p>Preferred · {item.preferred}</p>
                      <p>Policy · {item.minimum}</p>
                      <p>Fallback · {item.fallback}</p>
                    </details>
                  ))}
                  <ol>
                    {response.priorities.map((x: string, i: number) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ol>
                  <textarea
                    rows={12}
                    value={response.email}
                    onChange={(e) =>
                      set({ ...response, email: e.target.value })
                    }
                  />
                  <button
                    onClick={() =>
                      navigator.clipboard.writeText(response.email)
                    }
                  >
                    Copy email
                  </button>
                </>
              )}
            </section>
          )}
          {["Agent activity", "Audit trail"].includes(view) && (
            <section>
              <h2>
                {view === "Audit trail"
                  ? "Reviewer decisions"
                  : "Execution log"}
              </h2>
              {(view === "Audit trail" ? r.audit : r.trace).map((t, i) => (
                <p className="record" key={i}>
                  {i + 1}. {t}
                </p>
              ))}
            </section>
          )}
          {waiting && <p role="status">{waiting}</p>}
          {err && <p role="alert">{err}</p>}
        </>
      )}
    </div>
  );
}
