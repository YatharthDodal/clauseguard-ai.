import { z } from "zod";

import type { gemini } from "../gemini";
export async function extract(
  call: typeof gemini,
  lines: string[],
  topics: unknown[],
) {
  const response = await call(
    "Extract one fact per applicable rule and paragraph. Distinguish termination from non-renewal. Check all supplied topics individually, including qualitative clauses such as indemnification, data ownership and governing law even if they contain NO numbers. For nonnumeric evidence set value to -1 and quote a short verbatim phrase. Skip only absent topics. Return an array of {rule: numeric topic ID,index: paragraph ID,quote: exact continuous substring including the amount and unit if applicable,value: number of notice or payment days or liability months, otherwise -1}. Do not assess or draft.",
    {
      topics,
      paragraphs: lines.map((text, index) => ({ index, text })),
    },
  );
  return z
    .array(
      z.object({
        rule: z.number().int(),
        index: z.number().int(),
        quote: z.string().trim().min(1),
        value: z.number(),
      }),
    )
    .parse(response);
}
