import Theme from "./theme";
import {
  ArrowRight,
  ArrowDown,
  ShieldCheck,
  FileUp,
  ListChecks,
  FileDown,
} from "lucide-react";
import Demo from "./demo";
import "./landing.css";

export const metadata = {
  title: "ClauseGuard | AI contract redlining",
  description:
    "Compare vendor agreements with the Zycus playbook, check the evidence and export tracked changes to Word.",
};
const steps = [
  [
    FileUp,
    "Start with a contract",
    "Open the Northwind sample or upload a DOCX or searchable PDF. The browser extracts the text and sends it to Gemini through the Next.js server.",
  ],
  [
    ListChecks,
    "Check each finding",
    "Compare the original wording with the applicable rule. Accept the suggestion, edit it yourself or keep the original paragraph.",
  ],
  [
    FileDown,
    "Export Word or PDF",
    "Export the changes you approved as native Word revisions. For a clean copy, select Export PDF and choose Save as PDF.",
  ],
] as const;
const agents = [
  [
    "Extraction",
    "The first Gemini agent locates relevant clauses and returns quotes, paragraph numbers and values. The server checks that each quote appears in the cited paragraph.",
  ],
  [
    "Compliance",
    "The second agent compares verified evidence with seven Zycus policies. TypeScript checks enforce numerical limits and route uncertain findings to a reviewer.",
  ],
  [
    "Redlining",
    "The drafting agent proposes replacements for eligible paragraphs. The server combines linked findings into one drafting request and checks proposed edits before displaying them.",
  ],
  [
    "Risk intelligence",
    "Identify the parties and commercial terms, then connect obligations to their business impact.",
  ],
  [
    "Conflict detection",
    "Check the whole agreement for contradictory language. Each conflict must cite both passages.",
  ],
  [
    "Independent verification",
    "A separate Gemini call checks edits for omissions and invented terms. Failed edits get one correction opportunity or go to human review.",
  ],
  [
    "Negotiation",
    "Request a prioritized negotiation plan and an editable email draft. You decide what to share.",
  ],
];
export default function Home() {
  return (
    <div className="landing">
      <nav>
        <div className="wrap">
          <strong>
            <ShieldCheck />
            ClauseGuard
          </strong>
          <div className="links">
            <a href="#workflow">How it works</a>
            <a href="#architecture">Architecture</a>
            <a href="#faq">FAQ</a>
          </div>
          <Theme />
          <a className="cta" href="/review">
            Open workspace <ArrowRight />
          </a>
        </div>
      </nav>
      <div className="hero">
        <div className="wrap split">
          <div>
            <div className="eyebrow">AI contract redlining</div>
            <h1>
              Review contracts
              <br />
              with <span>evidence.</span>
            </h1>
            <p>
              Check vendor terms against your playbook, see the exact wording
              behind each finding, and send back tracked changes in Word.
            </p>
            <div className="buttons">
              <a className="cta" href="/review">
                Try the sample contract <ArrowRight />
              </a>
              <a href="#workflow">
                How it works <ArrowDown />
              </a>
            </div>
          </div>
          <Demo />
        </div>
      </div>
      <div className="wrap band" id="workflow">
        <div className="eyebrow">The review workflow</div>
        <h2>From vendor draft to Word redlines</h2>
        <div className="three">
          {steps.map(([Icon, title, body]) => (
            <div key={title}>
              <Icon />
              <h3>{title}</h3>
              <p>{body}</p>
            </div>
          ))}
        </div>
      </div>
      <div id="architecture">
        <div className="wrap band split">
          <div>
            <div className="eyebrow">System architecture</div>
            <h2>
              Seven agents.
              <br />
              You make the call.
            </h2>
            <p>
              A Next.js orchestrator coordinates separate Gemini calls. Zod
              checks the structure of each response. Open Agent activity after a
              review to see what ran.
            </p>
            <p>
              For example, Net 15 is clearly below the 30-day minimum. The
              system can propose Net 30, but the policy still requires
              escalation.
            </p>
          </div>
          <div>
            {agents.map(([title, body], i) => (
              <div className="agent" key={title}>
                <b>0{i + 1}</b>
                <div>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div id="faq" className="wrap band split">
        <h2>Common questions</h2>
        <div>
          {[
            [
              "What does the playbook cover?",
              "The seven rules cover termination, auto-renewal, payment, liability, indemnification, data ownership and governing law. Open Playbook in the workspace to read the exact rules.",
            ],
            [
              "What happens if a clause is missing?",
              "When an agent cannot verify evidence for a rule, the workspace flags it for human review. A missing quote does not prove that the agreement complies.",
            ],
            [
              "Where does my contract go?",
              "Mammoth and PDF.js extract text in your browser. Running a review sends that text through the server to Google’s Gemini API. Use only documents you are authorized to share. The sample runs through the same live review as uploaded contracts.",
            ],
            [
              "Will Word keep my formatting?",
              "ClauseGuard writes native insertions and deletions into compatible DOCX files. If the layout cannot be preserved, you can choose to export a rebuilt document containing the reviewed text.",
            ],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </div>
      <div className="end">
        <div className="wrap">
          <strong>
            <ShieldCheck />
            ClauseGuard
          </strong>
          <a href="/review">
            Start a review <ArrowRight />
          </a>
        </div>
      </div>
    </div>
  );
}
