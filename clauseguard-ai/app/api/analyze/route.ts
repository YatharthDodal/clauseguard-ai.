import { intelligence, assist } from "../../../lib/agents/intelligence";
import { defaults } from "../../../lib/policy";
import { z } from "zod";
export const maxDuration = 90;
const schema = z.object({
  mode: z.enum(["review", "ask", "import", "strategy"]).default("review"),
  question: z.string().max(1500).default(""),
  lines: z.array(z.string().trim().min(1)).min(1).max(300),
  book: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(60),
        text: z.string().trim().min(1).max(500),
        limit: z.number().int().min(0).max(365),
        enabled: z.boolean(),
      }),
    )
    .min(7)
    .max(15)
    .default(defaults),
});
let recent: number[] = [];
let active = 0;
function reject(error: string, status = 400) {
  return Response.json({ error }, { status });
}
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (
    origin &&
    (!URL.canParse(origin) ||
      !["http:", "https:"].includes(new URL(origin).protocol) ||
      (new URL(req.url).origin !== origin &&
        req.headers.get("host") !== new URL(origin).host))
  )
    return reject("Cross-site request denied.", 403);
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return reject("JSON required.", 415);
  const reader = req.body?.getReader();
  if (!reader) return reject("Missing document.");
  let raw = "",
    size = 0;
  const decoder = new TextDecoder();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 180000) {
      await reader.cancel();
      return reject("Request too large.", 413);
    }
    raw += decoder.decode(value, { stream: true });
  }
  let body;
  try {
    body = JSON.parse(raw + decoder.decode());
  } catch {
    return reject("Invalid JSON.");
  }
  const input = schema.safeParse(Array.isArray(body) ? { lines: body } : body);
  if (!input.success)
    return reject("Check playbook fields and use 1–300 paragraphs.");
  const { lines, book } = input.data;
  if (lines.join("").length > 35000)
    return reject("Limit the contract to 35,000 characters.", 413);
  if (
    !book.some((r) => r.enabled) ||
    book.some(
      (r, i) => (i < 4 && !r.limit) || (i < 7 && r.name !== defaults[i].name),
    )
  )
    return reject("Invalid playbook.");
  const now = Date.now();
  recent = recent.filter((t) => now - t < 60000);
  if (active >= 3 || recent.length >= 12)
    return reject("Review capacity reached. Retry in one minute.", 429);
  recent.push(now);
  active++;
  let stopped = false;
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: unknown) => {
        if (!stopped)
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      };
      try {
        const result =
          input.data.mode !== "review"
            ? await assist(input.data.mode, lines, input.data.question, book)
            : await intelligence(lines, book, (stage) => {
                if (stopped) throw Error();
                send({ stage });
              });
        send(result);
      } catch (e) {
        const message = e instanceof Error ? e.message : "";
        send({
          error: /^Gemini returned 429/.test(message)
            ? "Gemini quota reached. Wait a minute before retrying."
            : /^Gemini returned (400|401|403|404)|^Set GEMINI/.test(message)
              ? "Gemini access failed. Check server credentials and model settings."
              : "Gemini could not complete a verified review. Please retry.",
        });
      } finally {
        active--;
        if (!stopped) controller.close();
      }
    },
    cancel() {
      stopped = true;
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
