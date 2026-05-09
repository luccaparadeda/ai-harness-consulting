import { ttsStream } from "@/app/lib/elevenlabs";
import { clientIp, rateLimit, rateLimitResponse } from "@/app/lib/rateLimit";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const rl = rateLimit(`voice-tts:${clientIp(req)}`, 60, 60 * 60_000);
  if (!rl.ok) return rateLimitResponse(rl);

  const { text } = (await req.json()) as { text?: string };
  const t = (text || "").trim();
  if (!t) return new Response("text is required", { status: 400 });

  try {
    const stream = await ttsStream(t);
    return new Response(stream, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "tts failure";
    // Server-side log so the user can read the underlying cause in `next dev` output
    console.error("[/api/voice/tts] ElevenLabs failed:", message);
    return new Response(message, {
      status: 500,
      headers: { "Content-Type": "text/plain" },
    });
  }
}
