// Minimal ElevenLabs TTS wrapper. Streams MP3 audio for a given text.

export async function ttsStream(text: string): Promise<ReadableStream<Uint8Array>> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID;
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY is not set in .env.local");
  if (!voiceId) {
    throw new Error(
      "ELEVENLABS_VOICE_ID is not set in .env.local. Pick a pt-BR voice from " +
      "https://api.elevenlabs.io/v1/voices and paste its voice_id.",
    );
  }

  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?output_format=mp3_44100_128`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      model_id: "eleven_multilingual_v2",
      voice_settings: { stability: 0.45, similarity_boost: 0.75 },
    }),
  });

  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    const hint =
      res.status === 401
        ? " — check ELEVENLABS_API_KEY"
        : res.status === 404
        ? " — voice_id not found on this account; check ELEVENLABS_VOICE_ID"
        : res.status === 422
        ? " — request rejected by ElevenLabs (often: voice_id incompatible with eleven_multilingual_v2)"
        : "";
    throw new Error(`ElevenLabs ${res.status}${hint}: ${detail.slice(0, 300)}`);
  }
  return res.body;
}
