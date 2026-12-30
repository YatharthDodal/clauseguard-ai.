# ClauseGuard

ClauseGuard helps procurement teams review vendor agreements against the Zycus Track B playbook. Each finding connects a contract passage to a policy, explains the decision, and offers a proposed edit when the evidence supports one. Reviewers decide which edits to send back as tracked changes in Word.

**[Open the live demo](https://clauseguard-mu.vercel.app)** · [Download a fictional test contract](Harborline-Test-Agreement.docx) · [Read the default policies](lib/policy.ts)

## Try a review

1. Open the workspace and choose **Try Zycus sample** or upload a DOCX or searchable PDF. Both paths start a fresh Gemini review.
2. Open **Agent activity** to inspect the completed stages. Select a finding to compare its source, playbook rule, and proposed language.
3. Accept or edit a suggestion, or keep the original wording. Decisions apply to the whole paragraph, including linked findings.
4. Choose **Export Word**. Only accepted edits appear as native revisions. In Word, use **Review → All Markup** to inspect them.
5. Choose **Export PDF** for a clean copy with accepted edits. Use Save as PDF in the browser print dialog. Unchanged PDF uploads download directly. Edited PDFs require a rebuilt layout and browser pagination may differ from Word.
6. To test a policy change, set the termination minimum to 60 days in **Playbook**, save, and reanalyze. The Harborline agreement's 45-day notice meets the default 30-day minimum but falls short of 60.

Reanalyzing replaces existing decisions. Export your work first.

## Review workspace

- **Risk report** shows the contract snapshot, conflicting passages, policy coverage and printable risk assessment. Use the browser's Save as PDF option.
- **Compare** reruns the same playbook against an uploaded revision or the current accepted edits. Changes are summarized per rule.
- **Ask contract** requires matching source quotes. **Negotiation** prepares editable talking points and a vendor email draft. No email is sent.
- **Save review** stores a local snapshot including contract text and decisions. **Contracts** opens or deletes snapshots. **Dashboard** aggregates saved reviews. Source attachments are not retained, so exports after restoration use a rebuilt layout.
- **Playbook** imports candidate rules from Word or searchable PDF. Imported rules start disabled. Check and enable them before saving.

## How a review runs

~~~mermaid
flowchart TD
    A[Contract and selected playbook] --> B[Extraction]
    A --> C[Risk intelligence]
    A --> D[Conflict detection]
    B --> E[Quote matching and compliance]
    E --> F[Policy checks and redlining]
    F --> G[Aggregate findings]
    C --> G
    D --> G
    G --> H[Independent verifier]
    H -->|One correction if eligible| I[Redraft and recheck]
    I --> J[Reviewer]
    H --> J
    G -->|Escalation| J
    J --> K[Word or PDF]
    A -->|On demand| L[Negotiation agent]
~~~

The [analysis coordinator](lib/agents/intelligence.ts) runs risk and conflict detection alongside the [policy pipeline](lib/orchestrator.ts). Seven Gemini roles share a model with separate prompts. The [API](app/api/analyze/route.ts) streams stages, and the activity log shows timings and failed or skipped checks. Separate verification can still share errors with the drafting model.

Evidence points are heuristic. A verified quote contributes 25, a clear finding 20, a numeric check 20, independent approval 20 and conflict consistency 15. Unsupported checks earn zero. Mandatory review overrides scores. The risk index averages the highest severity per rule with verified evidence (100 high, 60 medium, 30 low, 0 pass). Missing evidence is tracked separately.

Mammoth and PDF.js extract text in the browser. The [Word exporter](lib/word.ts) patches compatible DOCX files using JSZip and WordprocessingML. For complex layouts, the reviewer can opt into a rebuilt text-only document with tracked revisions. That fallback omits images, comments and prior revisions.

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
- Review decisions live in browser memory. Playbook and theme preferences use local storage. Saving a snapshot persists contract text and decisions in this browser until deleted. Use a trusted device.
- DOCX and PDF uploads are limited to 5 MB, 300 paragraphs and 35,000 characters. Scans and image-only contracts need text extraction first.
- Request limits are per server instance. A public deployment can consume the owner's Gemini quota. Add authentication and shared rate limiting before using it with sensitive contracts.
- This prototype supports human review. It does not provide legal approval.


## Optional Supabase accounts

The default workspace runs without cloud storage. To enable cloud snapshots, apply [supabase.sql](supabase.sql) in a new Supabase project. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in your environment, allow the deployment URL ending in /review as an authentication redirect, enable email sign-in and rebuild. Never put a service-role key in the browser.

Contracts then offers email sign-in and explicit private saves. Each row contains a review snapshot and the applied policy version. Row-level policies restrict read, insert and delete access by user ID. Sign-out does not erase local snapshots. The account protects cloud records only. The review endpoint remains available to demo visitors.

Run tests/desk.cjs with Node against the development server on port 3020 or set BASE_URL. It uses live Gemini requests and Chrome.

## Explore before uploading

Dashboard and Contracts open with five clearly marked fictional examples when there are no local saves. Switch to My reviews to see only your saved work. Example records are illustrative and excluded from personal metrics and cloud saves. Reanalyze an example to create a fresh Gemini review. The Review screen starts empty.

Run node tests/portfolio.cjs with the app running on port 3027 or set BASE_URL to your local server. This browser test does not call Gemini.
