import { streamText, convertToModelMessages, type UIMessage } from "ai";
import { CHAT_SYSTEM_PT_BR, CLAUDE_MODEL } from "@/app/lib/ai";
import { clientIp, rateLimit, rateLimitResponse } from "@/app/lib/rateLimit";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const rl = rateLimit(`chat:${clientIp(req)}`, 30, 60 * 60_000);
  if (!rl.ok) return rateLimitResponse(rl);

  const { messages }: { messages: UIMessage[] } = await req.json();

  const result = streamText({
    model: CLAUDE_MODEL,
    system: CHAT_SYSTEM_PT_BR,
    messages: await convertToModelMessages(messages),
  });

  return result.toUIMessageStreamResponse();
}
