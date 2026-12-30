"use client";
import { useState } from "react";
import { FileText, BookOpen, ChevronLeft, ChevronRight } from "lucide-react";
const examples = [
  [
    "1. Term and Termination",
    "Either party may terminate for convenience upon ",
    "7 days",
    "30 days",
    "’ written notice.",
    "Termination requires at least 30 days’ written notice.",
  ],
  [
    "2. Fees and Payment",
    "Customer shall pay all invoiced amounts within ",
    "15 days",
    "30 days",
    " of receipt.",
    "Net 30 is the minimum. Escalate shorter payment terms.",
  ],
  [
    "5. Data Ownership",
    "All data processed under this Agreement shall be owned by ",
    "Vendor",
    "Zycus or its customer",
    ".",
    "Zycus or its customer must retain ownership of processed data.",
  ],
];
export default function Demo() {
  const [i, set] = useState(0);
  const [title, before, old, edit, after, rule] = examples[i];
  return (
    <div className="scene">
      <div className="sheet">
        <div className="fileline">
          <FileText />
          Vendor Services Agreement.docx
        </div>
        <div className="excerpt" aria-live="polite">
          <b>{title}</b>
          <div>
            {before}
            <del>{old}</del> <ins>{edit}</ins>
            {after}
          </div>
        </div>
        <div className="callout">
          <BookOpen />
          <div>
            <b>Playbook rule</b>
            {rule}
          </div>
        </div>
        <div className="pager">
          Example {i + 1} of 3
          <button
            aria-label="Previous example"
            onClick={() => set((i + 2) % 3)}
          >
            <ChevronLeft />
          </button>
          <button aria-label="Next example" onClick={() => set((i + 1) % 3)}>
            <ChevronRight />
          </button>
        </div>
      </div>
    </div>
  );
}
