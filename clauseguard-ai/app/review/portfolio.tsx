import { useState } from "react";
import {
  Files,
  ShieldAlert,
  Clock3,
  CheckCheck,
  Search,
  ArrowUpRight,
  Trash2,
  ArrowRight,
} from "lucide-react";
import { defaults } from "../../lib/policy";
import type { RecordData } from "./desk";

export const intros: Record<string, string> = {
  Dashboard:
    "See which contracts need attention, how severe the findings are and where your team has made decisions.",
  Contracts:
    "Find a saved review, reopen its findings or explore a sample agreement. Cloud copies are managed separately.",
  "Risk report":
    "See which terms drive risk, inspect conflicts and print a report for your legal team.",
  Compare:
    "Compare a revised file or accepted edits against the original review to see which issues remain.",
  "Ask contract":
    "Ask a question in plain language and check the answer against quotes from the original contract.",
  Negotiation:
    "Turn policy gaps into negotiation priorities and an editable vendor email. Nothing is sent automatically.",
  "Agent activity":
    "Follow the review from extraction through verification and see how long each completed step took.",
  "Audit trail":
    "Trace accepted changes, rejected suggestions and manual edits in the current review.",
};
const vendors = [
  "Brightline Systems",
  "Atlas Freight",
  "Juniper Analytics",
  "Cedar Studio",
  "Vale Networks",
];
const titles = [
  "Cloud hosting agreement",
  "Logistics services agreement",
  "Data processing agreement",
  "Design services agreement",
  "Managed network services",
];
const examples: RecordData[] = vendors.map((vendor, i) => {
  const title = titles[i];
  const original = [
    "Either party may terminate for convenience on 7 days’ written notice.",
    "Cancel automatic renewal without penalty with 10 days’ notice.",
    "Payment is due within 15 days of receipt.",
    "Liability is capped at 18 months of fees paid.",
    "Only the customer must indemnify the vendor.",
    "The vendor owns all processed customer data.",
    "Only courts in the vendor’s home jurisdiction may hear disputes.",
  ];
  const fixed = [
    "Either party may terminate for convenience on 30 days’ written notice.",
    "Cancel automatic renewal without penalty with 30 days’ notice.",
    "Payment is due within 30 days of receipt.",
    "Liability is capped at 12 months of fees paid.",
    "Each party indemnifies the other for claims arising from its own breach.",
    "Zycus or its customer owns all processed customer data.",
    "The parties have chosen a mutually neutral jurisdiction in the signed schedule.",
  ];
  const issues = [
    [0, 1, 2, 3, 5, 6],
    [0, 2, 4],
    [1, 4, 5, 6],
    [2, 3],
    [0, 1],
  ][i];
  const accepted = [[0], [0, 4], [1], [2, 3], [0]][i];
  const rows = defaults.map((d, rule) => {
    const issue = issues.includes(rule);
    const quote = issue ? original[rule] : fixed[rule];
    return {
      rule,
      index: rule + 2,
      quote,
      edit: issue && rule !== 6 ? fixed[rule] : "",
      decision: accepted.includes(rule) ? "Accepted" : undefined,
      status: !issue
        ? "Pass"
        : [2, 5, 6].includes(rule)
          ? "Review"
          : "Deviation",
      risk: [0, 3, 5].includes(rule)
        ? "High"
        : [1, 4].includes(rule)
          ? "Medium"
          : "Low",
      reason: !issue
        ? "This provision meets the sample policy."
        : [
            "Seven days gives too little transition time.",
            "The renewal window falls short of 30 days.",
            "Finance must approve the shorter payment period.",
            "The cap exceeds 12 months of fees.",
            "Only one party provides protection.",
            "The vendor claims ownership of customer data.",
            "Legal must confirm a neutral forum.",
          ][rule],
    };
  });
  const value = ["$84,000", "$125,000", "$48,000", "$32,500", "$76,000"][i];
  const date = "2026-12-" + (20 - i);
  return {
    demo: true,
    date,
    title,
    applied: defaults,
    rows,
    lines: [
      title,
      "This 12-month agreement between " +
        vendor +
        " and Zycus Inc. takes effect on " +
        date +
        " for " +
        value +
        ".",
      ...rows.map((f) => f.quote),
    ],
    snapshot: {
      vendor,
      customer: "Zycus Inc.",
      value,
      term: "12 months",
      effective: date,
    },
    trace: [
      "Illustrative workflow · no live model calls",
      "Extraction · 7 quoted provisions",
      "Compliance · " + issues.length + " policy exceptions",
      "Redlining · " + rows.filter((f) => f.edit).length + " example drafts",
    ],
    audit: [
      "Example review created",
      ...accepted.map((n) => defaults[n].name + " · Accepted"),
    ],
    complete: true,
    conflicts: [],
  };
});
export function Portfolio({
  history,
  restore,
  remove,
  score,
  dashboard,
  go,
}: {
  history: RecordData[];
  restore: (x: RecordData) => void;
  remove: (i: number) => void;
  score: (rows: RecordData["rows"]) => number | null;
  dashboard: boolean;
  go: (s: string) => void;
}) {
  const [demo, D] = useState(!history.length),
    [query, Q] = useState(""),
    [filter, F] = useState("All statuses");
  const records = demo ? examples : history;
  const issues = records
    .flatMap((r) => r.rows)
    .filter((f) => f.status !== "Pass");
  const open = issues.filter((f) => !f.decision);
  const counts = ["High", "Medium", "Low"].map(
    (l) => open.filter((f) => f.risk === l).length,
  );
  const end = (100 * counts[0]) / (open.length || 1),
    middle = end + (100 * counts[1]) / (open.length || 1);
  const stage = (r: RecordData) =>
    r.rows.some((f) => !f.decision && f.status === "Review")
      ? "Needs review"
      : r.rows.some((f) => !f.decision && f.status !== "Pass")
        ? "In progress"
        : "Reviewed";
  const list = records
    .map((r, i) => ({ r, i }))
    .filter(
      ({ r }) =>
        (filter === "All statuses" || stage(r) === filter) &&
        (r.title + " " + r.snapshot?.vendor)
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    );
  const stats = [
    ["Contracts", records.length, Files],
    ["High risk", counts[0], ShieldAlert],
    ["Human review", open.filter((f) => f.status === "Review").length, Clock3],
    [
      "Accepted edits",
      records.reduce(
        (sum, r) =>
          sum +
          new Set(
            r.rows.filter((f) => f.decision === "Accepted").map((f) => f.index),
          ).size,
        0,
      ),
      CheckCheck,
    ],
  ] as const;
  const breakdown = new Map<string, number>();
  for (const r of records)
    for (const f of r.rows)
      if (!f.decision && f.status !== "Pass") {
        const name = r.applied[f.rule].name;
        breakdown.set(name, (breakdown.get(name) || 0) + 1);
      }
  return (
    <div className="portfolio">
      <div className="sourceBar">
        <div className="switcher">
          {["My reviews", "Examples"].map((label, i) => (
            <button
              key={label}
              aria-pressed={demo === !!i}
              onClick={() => {
                D(!!i);
                Q("");
                F("All statuses");
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <span>
          {demo
            ? "Illustrative data · 5 fictional agreements"
            : "Saved on this device"}
        </span>
        <button className="primary" onClick={() => go("Review")}>
          Review workspace <ArrowRight />
        </button>
      </div>
      {dashboard && records.length > 0 && (
        <>
          <div className="statGrid">
            {stats.map(([label, n, Icon]) => (
              <section key={label}>
                <Icon />
                <div>
                  {label}
                  <b>{n}</b>
                </div>
              </section>
            ))}
          </div>
          <div className="charts">
            <section>
              <h2>Open findings by risk</h2>
              <div className="wheelRow">
                <div
                  className="wheel"
                  style={{
                    background: open.length
                      ? "conic-gradient(#d96055 " +
                        end +
                        "%,#efa943 0 " +
                        middle +
                        "%,#29998c 0)"
                      : "#cbd5e1",
                  }}
                >
                  <div>
                    <b>{open.length}</b>Open
                  </div>
                </div>
                <div>
                  {counts.map((n, i) => (
                    <div key={i} className="legend">
                      <span /> {["High", "Medium", "Low"][i]}
                      <b>{n}</b>
                    </div>
                  ))}
                </div>
              </div>
            </section>
            <section>
              <h2>Policies needing attention</h2>
              {Array.from(breakdown)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 4)
                .map(([name, n]) => (
                  <div key={name} className="rank">
                    {name}
                    <progress max={Math.max(records.length, n)} value={n} />
                    <b>{n}</b>
                  </div>
                ))}
              {!open.length && <p>No outstanding findings in these reviews.</p>}
            </section>
          </div>
        </>
      )}
      <section className="library">
        <div className="libTop">
          <h2>{demo ? "Example contracts" : "Saved contracts"}</h2>
          <div className="lookup">
            <Search />
            <input
              aria-label="Search contracts"
              placeholder="Search title or vendor"
              value={query}
              onChange={(e) => Q(e.target.value)}
            />
          </div>
          <select
            aria-label="Filter status"
            value={filter}
            onChange={(e) => F(e.target.value)}
          >
            {["All statuses", "Needs review", "In progress", "Reviewed"].map(
              (s) => (
                <option key={s}>{s}</option>
              ),
            )}
          </select>
        </div>
        {list.length > 0 ? (
          <>
            <div className="libRow captions">
              <span>Agreement / Vendor</span>
              <span>Risk index</span>
              <span>Status</span>
              <span>Saved</span>
              <span />
            </div>
            {list.map(({ r, i }) => (
              <div className="libRow" key={i}>
                <div className="vendor">
                  <b>
                    {(r.snapshot?.vendor || r.title).slice(0, 2).toUpperCase()}
                  </b>
                  <div>
                    {r.title}
                    <p>{r.snapshot?.vendor || "Vendor unspecified"}</p>
                  </div>
                </div>
                <span>{score(r.rows) ?? "—"} / 100</span>
                <span>
                  <span className="badge" data-stage={stage(r)}>
                    {stage(r)}
                  </span>
                </span>
                <span>{r.date.slice(0, 10)}</span>
                <div className="rowBtns">
                  <button onClick={() => restore(r)}>
                    Open <ArrowUpRight />
                  </button>
                  {!demo && (
                    <button
                      aria-label="Delete review"
                      onClick={() => remove(i)}
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </>
        ) : (
          <p>
            {records.length
              ? "No matches. Try another search or status."
              : "Use Save review in the workspace to keep a contract here. Switch to Examples to explore the workflow."}
          </p>
        )}
      </section>
    </div>
  );
}
export function Preview({
  view,
  go,
  restore,
}: {
  view: string;
  go: (s: string) => void;
  restore: (r: RecordData) => void;
}) {
  const content: Record<string, string[]> = {
    "Risk report": [
      "High risk · Data ownership",
      "The vendor owns all processed customer data. The playbook reserves ownership for Zycus or its customer.",
    ],
    Compare: [
      "Seven days → 30 days",
      "The revised termination notice meets the minimum. The payment clause still needs finance review.",
    ],
    "Ask contract": [
      "Who owns our data?",
      "Paragraph 8 · “The vendor owns all processed customer data.”",
    ],
    Negotiation: [
      "Priority 1 · Retain data ownership",
      "We propose that Zycus or its customer retain ownership of all data processed under the agreement.",
    ],
    "Agent activity": [
      "Extraction → Compliance → Verification",
      "Seven clauses located. One conflicting provision held for manual review.",
    ],
    "Audit trail": [
      "Termination · Accepted",
      "The reviewer changed the notice period from seven days to 30 days.",
    ],
  };
  const [heading, body] = content[view];
  return (
    <section className="featurePreview">
      <small>EXAMPLE　 /　 BRIGHTLINE SYSTEMS</small>
      <h2>{heading}</h2>
      <blockquote>{body}</blockquote>
      <p>Open an example contract or run a fresh review to use this feature.</p>
      <div className="actions">
        <button className="primary" onClick={() => restore(examples[0])}>
          Open example contract
        </button>
        <button onClick={() => go("Review")}>Start a review</button>
      </div>
    </section>
  );
}
