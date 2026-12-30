export const rules = [
  [
    "Termination",
    "At least 30 days’ written notice for termination for convenience.",
  ],
  [
    "Auto-renewal",
    "At least 30 days’ notice and cancellation without penalty.",
  ],
  ["Payment", "Net 30 or longer. Escalate shorter terms."],
  [
    "Liability",
    "Maximum 12 months of fees paid. Review asymmetric exclusions separately.",
  ],
  ["Indemnification", "Both parties must provide indemnification."],
  ["Data ownership", "All processed data belongs to Zycus or its customer."],
  [
    "Governing law",
    "Neutral or Zycus-favorable jurisdiction. No automatic vendor home forum.",
  ],
];
export const defaults = rules.map(([name, text], i) => ({
  name,
  text,
  limit: [30, 30, 30, 12][i] || 0,
  enabled: true,
}));
export type Book = typeof defaults;
export function policies(book: Book) {
  return book.map(({ name, text, limit }, i) => [
    name,
    i < 4 ? rules[i][1].replace(/\d+/, String(limit)) : text,
  ]);
}
export type Finding = {
  rule: number;
  index: number;
  status: string;
  reason: string;
  edit: string;
  risk: string;
  decision?: string;
  quote?: string;
  signals?: number[];
  verification?: string;
  impact?: string;
  category?: string;
};
export function validate(
  r: number,
  s: string,
  n: number,
  status: string,
  edit: string,
  limit = defaults[r]?.limit,
) {
  if (r < 4) {
    const has = (t: string, v: number) =>
      new RegExp(
        "\\b" + v + "\\)?[ -]*" + (r === 3 ? "months?" : "days?") + "\\b",
        "i",
      ).test(t) ||
      (r === 2 && new RegExp("net\\s*" + v + "\\b", "i").test(t));
    if (n < 0 || !has(s, n) || (r === 3 && /consequential|indirect/i.test(s)))
      return "Review";
    if (r === 3 ? n > limit : n < limit)
      return r === 2 || !has(edit, limit) || has(edit, n)
        ? "Review"
        : "Deviation";
  }
  return status === "Deviation" && !edit ? "Review" : status;
}
