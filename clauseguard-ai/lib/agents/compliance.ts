import { z } from "zod";
import type { gemini } from "../gemini";
export async function assess(call: typeof gemini, evidence: unknown[]) {
  return z
    .array(
      z.object({
        id: z.number().int(),
        status: z.enum(["Review", "Deviation", "Pass"]),
        risk: z.enum(["High", "Medium", "Low"]),
        reason: z.string().trim().min(1),
      }),
    )
    .parse(
      await call(
        "Compare each verified fact to its policy in context. Return one object per fact as array [{id,status,risk,reason}]. Preserve numeric id. status is Pass, Deviation or Review for ambiguity. risk is High, Medium or Low. Give one short sentence explaining evidence against policy. A maximum is a ceiling. Flag asymmetric exclusions separately. Do not draft edits.",
        evidence,
      ),
    );
}
