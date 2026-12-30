import { z } from "zod";
import type { gemini } from "../gemini";
export async function draft(call: typeof gemini, jobs: unknown[]) {
  return z
    .array(z.object({ index: z.number().int(), edit: z.string().trim() }))
    .parse(
      await call(
        "Draft minimal contract redlines only for listed breaches. Return array of {index:original numeric paragraph index,edit:full revised paragraph}. Combine all fixes per paragraph. Preserve heading, formatting, unrelated terms and parties. Use the exact threshold in each supplied policy for notice, payment or liability. Require penalty-free cancellation for renewal. Never invent obligations, monetary amounts or a forum. Return empty edit if unsure.",
        jobs,
      ),
    );
}
