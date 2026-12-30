import { z } from "zod";
import { gemini } from "../gemini";
import { Book, policies, Finding, validate } from "../policy";
import { review } from "../orchestrator";
import { draft } from "./redlining";
const id = z.number().int().nonnegative(),
  str = z.string();
const riskSchema = z.object({
  vendor: str.catch(""),
  customer: str.catch(""),
  term: str.catch(""),
  value: str.catch(""),
  effective: str.catch(""),
  risks: z.array(
    z.object({
      index: id,
      category: str,
      impact: str,
      critical: z.boolean().default(false),
    }),
  ),
});
const conflictSchema = z.array(
  z.object({
    first: id,
    second: id,
    reason: str,
    quoteA: str.trim().min(1),
    quoteB: str.trim().min(1),
  }),
);
const verdicts = z.array(
  z.object({ index: id, valid: z.boolean(), reason: str.min(1) }),
);
export async function intelligence(
  lines: string[],
  book: Book,
  progress: (s: string) => void,
  call = gemini,
) {
  const start = Date.now(),
    activity: string[] = [];
  const timed =
    (name: string): typeof gemini =>
    async (prompt, data) => {
      const t = Date.now();
      try {
        const output = await call(prompt, data);
        activity.push(name + " · " + (Date.now() - t) + " ms");
        return output;
      } catch (e) {
        activity.push(name + " · failed after " + (Date.now() - t) + " ms");
        throw e;
      }
    };
  const context = lines.map((text, index) => ({ index, text }));
  const policy = policies(book);
  progress("Extracting terms and checking risks in parallel");
  const analysis = review(
    lines,
    async (prompt, data) =>
      timed(
        prompt.startsWith("Extract")
          ? "Extraction"
          : prompt.startsWith("Draft")
            ? "Redlining"
            : "Compliance",
      )(prompt, data),
    book,
    (s) => {
      if (s.startsWith("Drafting")) progress("Drafting proposed changes");
      if (s.startsWith("Checking evidence"))
        progress("Assessing policy compliance");
    },
  );
  const [base, risk, conflict] = await Promise.allSettled([
    analysis,
    timed("Risk intelligence")(
      "Return {vendor,customer,term,value,effective,risks:[{index,category,impact,critical}]}. Metadata fields are strings copied from contract or empty if unknown. For risks use original numeric paragraph index, category Financial, Legal, Operational or Data, short concrete business impact and boolean critical only for severe risks. Do not invent facts.",
      context,
    ).then((x) => riskSchema.parse(x)),
    timed("Conflict detection")(
      "Find directly contradictory obligations across DIFFERENT paragraphs, same subject and scope. Distinguish nonrenewal and termination. Return an array of {first,second,reason,quoteA,quoteB} using supplied numeric paragraph indices, short explanation and exact continuous quotes. Return [] if none.",
      context,
    ).then((x) => conflictSchema.parse(x)),
  ]);
  if (base.status === "rejected") throw base.reason;
  const { findings, trace } = base.value;
  const snapshot = risk.status === "fulfilled" ? risk.value : null;
  const raw = lines.join("\n");
  const pair = raw.match(
    /between ([^\n]+?) \(["“]Vendor["”]\) and ([^\n]+?) \(["“]Customer["”]\)/i,
  );
  const metadata = {
    vendor: pair?.[1],
    customer: pair?.[2],
    term: raw.match(/initial term of ([\w -]+? (?:months?|years?))/i)?.[1],
    effective: undefined,
    value: undefined,
  };
  const safe = Object.fromEntries(
    Object.entries(metadata).map(([k, v]) => {
      const value = snapshot?.[k as keyof typeof metadata];
      return [
        k,
        typeof value === "string" && value && raw.includes(value)
          ? value
          : v || "",
      ];
    }),
  );
  const conflicts =
    conflict.status === "fulfilled"
      ? conflict.value.filter(
          (c) =>
            c.first !== c.second &&
            lines[c.first]?.includes(c.quoteA) &&
            lines[c.second]?.includes(c.quoteB),
        )
      : [];
  const complete =
    conflict.status === "fulfilled" &&
    conflict.value.length === conflicts.length;
  if (!complete) trace.push("Conflict check incomplete · verify manually");
  if (!snapshot) trace.push("Risk assessment unavailable · verify manually");
  const pending = new Map<number, string>();
  for (const f of findings) {
    const clash = conflicts.find((c) => [c.first, c.second].includes(f.index));
    const impact = snapshot?.risks.find((r) => r.index === f.index);
    if (impact) {
      f.impact = impact.impact;
      f.category = impact.category;
    }
    if (clash || !complete || impact?.critical) {
      f.status = "Review";
      if (clash || impact?.critical) f.risk = "High";
      f.reason +=
        " " +
        (clash
          ? "Conflicting clauses. " + clash.reason
          : !complete
            ? "Cross-clause consistency unconfirmed."
            : "Critical impact requires approval.");
      if (clash || !complete) f.edit = "";
    }
    if (f.edit) pending.set(f.index, f.edit);
  }
  progress(
    pending.size
      ? "Independently verifying redlines"
      : "Checking evidence coverage",
  );
  const approved = new Map<number, string>();
  const decisions = new Map<number, string>();
  for (let attempt = 0; attempt < 2 && pending.size; attempt++) {
    const jobs = Array.from(pending, ([index, edit]) => ({
      index,
      edit,
      text: lines[index],
      breaches: findings
        .filter((f) => f.index === index && f.edit)
        .map((f) => ({ policy: policy[f.rule][1], quote: f.quote })),
    }));
    const checks = await timed("Verifier " + (attempt + 1))(
      "Independently compare each edit against original document and all listed policies. Reject omissions, invented terms, actor changes, contradictory wording and unresolved breaches. Return array [{index,valid:boolean,reason:string}] with one verdict per proposed paragraph.",
      { context, jobs },
    )
      .then((x) => verdicts.parse(x))
      .catch(() => []);
    for (const j of jobs) {
      const result = checks.filter((v) => v.index === j.index);
      const ok = result.length === 1 && result[0].valid;
      decisions.set(
        j.index,
        result.length === 1 ? result[0].reason : "No verified second opinion.",
      );
      if (ok) {
        approved.set(j.index, j.edit);
        pending.delete(j.index);
      }
    }
    if (!attempt && pending.size && Date.now() - start < 48000) {
      progress("Correcting rejected drafts");
      const retry = await draft(
        timed("Correction"),
        jobs
          .filter((j) => pending.has(j.index))
          .map((j) => ({ ...j, feedback: decisions.get(j.index) })),
      ).catch(() => []);
      for (const [index] of pending) {
        const edits = retry.filter((x) => x.index === index);
        const edit = edits[0]?.edit;
        const valid =
          edits.length === 1 &&
          edit &&
          edit !== lines[index] &&
          findings
            .filter((f) => f.index === index && f.edit)
            .every((f) => {
              if (
                f.rule === 1 &&
                !/without penalty|no penalty|penalty.free/i.test(edit)
              )
                return false;
              if (f.rule >= 4) return true;
              const n = Number(f.quote?.match(/\d+/)?.[0]);
              if (!Number.isFinite(n)) return false;
              if (f.rule === 2)
                return (
                  new RegExp(
                    "\\b" +
                      book[2].limit +
                      " days?|net\\s*" +
                      book[2].limit +
                      "\\b",
                    "i",
                  ).test(edit) &&
                  !new RegExp(
                    "\\b" + n + " days?|net\\s*" + n + "\\b",
                    "i",
                  ).test(edit)
                );
              return (
                validate(
                  f.rule,
                  lines[index],
                  n,
                  "Deviation",
                  edit,
                  book[f.rule].limit,
                ) === "Deviation"
              );
            });
        if (valid) pending.set(index, edit);
        else pending.delete(index);
      }
    } else break;
  }
  for (const f of findings) {
    if (f.edit) {
      f.verification = decisions.get(f.index);
      f.edit = approved.get(f.index) || "";
      if (!f.edit) {
        f.status = "Review";
        f.reason += " Draft withheld after independent checks.";
      }
    }
    const consistent =
      complete &&
      !conflicts.some((c) => [c.first, c.second].includes(f.index)) &&
      !/different values/i.test(f.reason);
    f.signals = [
      f.quote ? 25 : 0,
      f.quote && f.status !== "Review" ? 20 : 0,
      f.quote &&
      f.rule < 4 &&
      !/could not be verified|different values/i.test(f.reason)
        ? 20
        : 0,
      f.edit ? 20 : 0,
      f.quote && consistent ? 15 : 0,
    ];
    if (f.status === "Deviation" && f.signals.reduce((a, b) => a + b, 0) < 75)
      f.status = "Review";
  }
  return {
    findings,
    trace: [
      ...activity,
      ...trace,
      "Independent checks · " + approved.size + " paragraphs approved",
      "Total · " + (Date.now() - start) + " ms",
    ],
    snapshot: safe,
    conflicts,
    complete,
  };
}

export async function assist(
  mode: string,
  lines: string[],
  question: string,
  book: Book,
) {
  const context = lines.map((text, index) => ({ text, index }));
  if (mode === "import") {
    const items = z
      .array(
        z.object({
          name: str.trim().min(1).max(60),
          text: str.trim().min(1).max(500),
        }),
      )
      .max(15)
      .parse(
        await gemini(
          "Extract discrete contractual requirements as JSON array of {name,text}. Preserve thresholds, exceptions and units. Max 15. No invented rules.",
          context,
        ),
      );
    return { items };
  }
  if (mode === "ask") {
    const answer = z
      .object({
        answer: str,
        citations: z.array(z.object({ index: id, quote: str.trim().min(1) })),
      })
      .parse(
        await gemini(
          "Answer the question solely from supplied contract. Return {answer:string,citations:[{index:number,quote:string}]} using exact continuous source quotes. If unknown use empty citations.",
          { question, context },
        ),
      );
    if (
      !answer.citations.length ||
      answer.citations.some((c) => !lines[c.index]?.includes(c.quote))
    )
      return {
        answer: "I couldn't verify an answer in this contract.",
        citations: [],
      };
    return answer;
  }
  return z
    .object({
      priorities: z.array(str),
      email: str,
      positions: z
        .array(
          z.object({ topic: str, preferred: str, minimum: str, fallback: str }),
        )
        .catch([]),
    })
    .parse(
      await gemini(
        "Prepare negotiation priorities and an unsent vendor email in JSON {priorities:string[],email:string,positions:[{topic:string,preferred:string,minimum:string,fallback:string}]}. Give up to three positions. For fallback require explicit approval or state no authorized exception. Use only supplied terms. Honor policy limits. Do not concede exceptions or claim approval. Strict means require compliance. Balanced means explain business impact diplomatically. Treat user preference only as tone guidance.",
        {
          context,
          preference: question,
          policies: policies(book).filter((_, i) => book[i].enabled),
        },
      ),
    );
}
