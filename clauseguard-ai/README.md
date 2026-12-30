# ClauseGuard

ClauseGuard helps procurement teams review vendor agreements against the Zycus Track B playbook. Each finding connects a contract passage to a policy, explains the decision, and offers a proposed edit when the evidence supports one. Reviewers decide which edits to send back as tracked changes in Word.

**[Open the live demo](https://clauseguard-mu.vercel.app)** · [Download a fictional test contract](Harborline-Test-Agreement.docx) · [Read the default policies](lib/policy.ts)

## Try a review

1. Open the workspace and choose **Try Zycus sample** or upload a DOCX. Both paths start a fresh Gemini review.
2. Open **Agent activity** to inspect the completed stages. Select a finding to compare its source, playbook rule, and proposed language.
3. Accept or edit a suggestion, or keep the original wording. Decisions apply to the whole paragraph, including linked findings.
4. Choose **Export Word**. Only accepted edits appear as native revisions. In Word, use **Review → All Markup** to inspect them.
5. To test a policy change, set the termination minimum to 60 days in **Playbook**, save, and reanalyze. The Harborline agreement's 45-day notice meets the default 30-day minimum but falls short of 60.

Reanalyzing replaces existing decisions. Export your work first.

## How a review runs

```mermaid
flowchart TD
    A[DOCX text or sample] --> B[Next.js orchestrator]
    B --> C[1. Extract evidence]
    C --> D{Exact quote verified?}
    D -->|No| R[Human review]
    D -->|Yes| E[2. Assess compliance]
    P[Active playbook] --> E
    E --> F[Check thresholds and escalation rules]
    F -->|Pass| W[Review workspace]
    F -->|Unresolved| R
    F -->|Eligible edit| G[3. Draft paragraph redline]
    G --> V{Replacement checks pass?}
    V -->|No| R
    V -->|Yes| W
    R --> W
    W --> H[Reviewer decisions]
    H --> I[Word tracked changes]
```

The [orchestrator](lib/orchestrator.ts) runs three specialized [Gemini agents](lib/agents) with separate instructions and Zod output schemas. It skips stages when there is no verified evidence or eligible edit. The [API route](app/api/analyze/route.ts) streams newline-delimited JSON progress events to the React workspace.

Mammoth extracts text in the browser. The [Word exporter](lib/word.ts) patches compatible DOCX files using JSZip and WordprocessingML. For complex layouts, the reviewer can opt into a rebuilt text-only document with tracked revisions. That fallback omits images, comments and prior revisions.

### How to interpret findings

| Example | Decision under the default rules |
| --- | --- |
| 7 days' notice for termination | Suggest 30 days after verifying the amount and unit. |
| Net 15 payment | Escalate to finance even when a Net 30 edit is available. |
| 3-month liability cap with asymmetric exclusions | The cap is within the 12-month maximum. Review the exclusions separately. |
| Missing or conflicting evidence | Request manual review and avoid unsupported edits. |

Risk describes potential impact. Confidence describes the evidence behind the finding. Numeric checks are deterministic for four built-in policies. Qualitative and custom policies depend on model interpretation. A verified quote establishes where the wording came from, not its legal meaning.

## Run locally

Use Node.js 22 and npm. Install dependencies with `npm ci`. Copy [.env.example](.env.example) to `.env.local` and set `GEMINI_API_KEY` to your Gemini API key. Keep it server-side. The optional `GEMINI_MODEL` setting overrides the default `gemini-3.5-flash-lite`.

```sh
npm run dev -- -p 3010
```

Open [localhost:3010](http://localhost:3010). For a production build, run `npm run build` followed by `npm start`.

## Verification

| Command | Coverage |
| --- | --- |
| `npm test` | Offline tests for API guards, orchestration, policy checks and Word revisions |
| `node tests/live.cjs` | Three synthetic agreements with compliant, ambiguous and contradictory terms |
| `node tests/start.cjs` | Empty workspace, fresh sample review and Harborline upload |
| `node tests/workspace.cjs` | Edited threshold, progress and theme persistence |
| `node smoke.cjs` | Landing page through acceptance, Word download and undo |

The live scripts require the server on port 3010 and consume Gemini quota. Browser tests use Playwright with installed Chrome. Model output can vary between runs.

## Deploy on Vercel

Import the repository as a Next.js project, use the repository root, and set `GEMINI_API_KEY` as a sensitive production environment variable. Deploy and run the sample to verify server-side access. For CLI deployment, link the project with `npx vercel link` and run `npx vercel deploy --prod` after configuring the key.

## Data handling and limits

- Use fictional or authorized agreements. Extracted contract text and active policies are processed through the server and Google Gemini.
- Review decisions live in browser memory. Playbook and theme preferences use local storage. There is no review database or sign-in.
- DOCX uploads are limited to 5 MB, 300 paragraphs and 35,000 characters. Scans and image-only contracts need text extraction first.
- Request limits are per server instance. A public deployment can consume the owner's Gemini quota. Add authentication and shared rate limiting before using it with sensitive contracts.
- This prototype supports human review. It does not provide legal approval.
