import { generateText } from "ai";
import { CLAUDE_MODEL, VOICE_SYSTEM_PT_BR } from "@/app/lib/ai";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const { transcript } = (await req.json()) as { transcript?: string };
  const text = (transcript || "").trim();
  if (!text) {
    return Response.json({ reply: "" });
  }

  const { text: reply } = await generateText({
    model: CLAUDE_MODEL,
    system: VOICE_SYSTEM_PT_BR,
    prompt: `O usuário disse por voz: "${text}"\n\nResponda em português do Brasil de forma curta e natural.`,
  });

  return Response.json({ reply: reply.trim() });
}
