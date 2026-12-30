import { extract } from "./agents/extraction";
import { assess } from "./agents/compliance";
import { draft } from "./agents/redlining";
import { gemini } from "./gemini";
import { defaults, policies, validate, Finding } from "./policy";

export async function review(
  lines: string[],
  call = gemini,
  book = defaults,
  progress: (stage: string) => void = () => {},
) {
  const rules = policies(book);
  progress("Extracting clause evidence");
  const trace: string[] = [];
  const facts = await extract(
    call,
    lines,
    rules
      .map(([name, policy], rule) => ({ name, policy, rule }))
      .filter((t) => book[t.rule].enabled),
  );
  const evidence = facts
    .map((f, id) => ({
      ...f,
      id,
      text: lines[f.index],
      policy: rules[f.rule]?.[1],
    }))
    .filter(
      (f) => book[f.rule]?.enabled && f.policy && f.text?.includes(f.quote),
    );
  trace.push(
    "Extraction · " +
      evidence.length +
      " of " +
      facts.length +
      " quotes verified",
  );
  progress("Checking evidence against the playbook");
  const checks = evidence.length ? await assess(call, evidence) : [];
  trace.push(
    evidence.length
      ? "Compliance · " + checks.length + " assessments"
      : "Compliance skipped · no verified quotes",
  );
  const findings: Finding[] = [];
  const targets = new Map<number, typeof evidence>();
  const blocked = new Set<number>();
  for (const [rule] of rules.entries()) {
    if (!book[rule].enabled) continue;
    const limit = book[rule].limit;
    const missing: Finding = {
      rule,
      index: -1,
      status: "Review",
      risk: "Medium",
      reason: "No verified evidence. Check coverage manually.",
      edit: "",
    };
    const matched = facts
      .map((f, id) => ({ ...f, id }))
      .filter((f) => f.rule === rule);
    if (!matched.length) findings.push(missing);
    for (const fact of matched) {
      const { index, id, value, quote } = fact;
      const source = lines[index];
      const results = checks.filter((c) => c.id === id);
      const verified = evidence.find((e) => e.id === id);
      if (
        !verified ||
        results.length !== 1 ||
        matched.filter((m) => m.index === index).length !== 1
      ) {
        findings.push({
          ...missing,
          index: source ? index : -1,
          reason:
            "Missing, duplicate or unverified evidence or assessment. Check manually.",
        });
        blocked.add(index);
        continue;
      }
      const c = results[0];
      const row: Finding = {
        rule,
        index,
        quote,
        status: c.status,
        risk: c.risk,
        reason: c.reason,
        edit: "",
      };
      findings.push(row);
      function escalate(reason: string) {
        row.status = "Review";
        row.reason = reason;
        blocked.add(index);
      }
      if (rule < 4 && matched.some((m) => m.value !== value)) {
        escalate(
          "Different values were found for the same policy. Check which terms apply.",
        );
        continue;
      }
      if (rule < 4) {
        const unit = rule === 3 ? "months?" : "days?";
        const has =
          new RegExp("\\b" + value + "\\)?[ -]*" + unit + "\\b", "i").test(
            quote,
          ) ||
          (rule === 2 &&
            new RegExp("net\\s*" + value + "\\b", "i").test(quote));
        if (value < 0 || !has) {
          escalate("The extracted amount or unit could not be verified.");
          continue;
        }
        if (rule === 3 && value <= limit) {
          if (/consequential|indirect/i.test(source) || c.status !== "Pass")
            escalate(
              "The cap is within the " +
                limit +
                "-month ceiling. Verify the scope and exclusions separately.",
            );
          continue;
        }
        if (rule === 3 ? value > limit : value < limit) {
          row.status =
            rule === 2 || c.status === "Review" ? "Review" : "Deviation";
          row.reason =
            value +
            (rule === 3
              ? " months exceeds the " + limit + "-month maximum."
              : " days is below the " + limit + "-day minimum.") +
            (rule === 2 ? " Escalate to finance." : "");
        }
      }
      if (
        rule === 1 &&
        !/without penalty|no penalty|penalty.free/i.test(source)
      ) {
        row.status = "Review";
        row.reason += " Confirm penalty-free cancellation.";
      }
      if (rule === 5 && /improve|reuse/i.test(source)) {
        row.status = "Review";
        row.reason += " Verify vendor reuse rights.";
      }
      if (
        rule === 6 &&
        /will agree|to be (?:determined|agreed|decided)|separate (?:written )?addendum|mutually agreed (?:later|in the future)/i.test(
          source,
        )
      ) {
        escalate(
          "Governing law or venue is deferred. Legal must confirm the forum.",
        );
        continue;
      }
      if (rule === 6 && row.status !== "Pass") {
        escalate(row.reason + " Legal must select the forum.");
        continue;
      }
      if (row.status === "Pass") continue;
      if (c.status !== "Deviation" && !(rule < 3 && value < limit)) {
        escalate(row.reason);
        continue;
      }
      targets.set(index, [...(targets.get(index) || []), verified]);
    }
  }
  const jobs = Array.from(targets, ([index, items]) => ({
    index,
    text: lines[index],
    breaches: items.map(({ policy, quote }) => ({ policy, quote })),
  })).filter((j) => !blocked.has(j.index));
  progress(
    jobs.length ? "Drafting proposed changes" : "Checking review routes",
  );
  let failed = false;
  const edits = jobs.length
    ? await draft(call, jobs).catch(() => {
        failed = true;
        return [];
      })
    : [];
  trace.push(
    failed
      ? "Redlining failed · routed to human review"
      : jobs.length
        ? "Redlining · " + jobs.length + " paragraphs requested"
        : "Redlining skipped · no eligible paragraphs",
  );
  progress("Validating proposed changes");
  let count = 0;
  for (const [index, items] of targets) {
    const proposals = edits.filter((e) => e.index === index);
    const edit = proposals[0]?.edit;
    const valid =
      !blocked.has(index) &&
      proposals.length === 1 &&
      edit &&
      edit !== lines[index] &&
      items.every(({ rule, value, text }) => {
        if (
          rule === 1 &&
          !/without penalty|no penalty|penalty.free/i.test(edit)
        )
          return false;
        if (rule === 2)
          return (
            new RegExp(
              "\\b" +
                book[rule].limit +
                " days?|net\\s*" +
                book[rule].limit +
                "\\b",
              "i",
            ).test(edit) &&
            !new RegExp(
              "\\b" + value + " days?|net\\s*" + value + "\\b",
              "i",
            ).test(edit)
          );
        return (
          validate(rule, text, value, "Deviation", edit, book[rule].limit) ===
          "Deviation"
        );
      });
    if (valid) count++;
    for (const row of findings.filter(
      (f) => f.index === index && f.status !== "Pass",
    )) {
      if (valid) row.edit = edit;
      else {
        row.status = "Review";
        row.reason +=
          " No verified replacement. Review this paragraph manually.";
      }
    }
  }
  trace.push(
    "Validation · " +
      count +
      " drafts retained, " +
      findings.filter((f) => f.status === "Review").length +
      " findings need review",
  );
  return { findings, trace };
}
