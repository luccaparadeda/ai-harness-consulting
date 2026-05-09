# Lucca Paradeda — Consulting Harness

Production Next.js 16 (App Router) port of the [claude.ai/design](https://claude.ai/design) prototype.

Three live AI demos plus an autonomous AgentMail lead-capture flow:

- **Voz** — Web Speech API STT (pt-BR) + Claude reply + ElevenLabs TTS.
- **Chat** — streaming `useChat` against Claude (Vercel AI SDK + AI Gateway).
- **Agente** — weekly AI news with server-side `unstable_cache(7d)` over the HN Algolia API, or custom-topic research using `generateObject`.
- **Contato** — visitor submits the form → templated ack email → Tavily search on their company → Claude drafts a briefing → AgentMail sends it TO Lucca with the visitor in CC. The form section IS the demo: visitor watches the pipeline run live via SSE.

## Run locally

```bash
cp .env.local.example .env.local
# fill in keys
npm install
npm run dev
```

Then open http://localhost:3000.

## Environment variables

| Variable | Used by |
| --- | --- |
| `ANTHROPIC_API_KEY` | All Claude calls (used by AI SDK, or routed through Vercel AI Gateway when `AI_GATEWAY_API_KEY` is set) |
| `AI_GATEWAY_API_KEY` | Optional — routes Claude calls through the Vercel AI Gateway |
| `AGENTMAIL_API_KEY` | AgentMail SDK |
| `AGENTMAIL_INBOX_ID` | The inbox ID to send from |
| `TAVILY_API_KEY` | Web search for the lead enrichment |
| `ELEVENLABS_API_KEY` | TTS for the voice demo |
| `ELEVENLABS_VOICE_ID` | pt-BR voice id |
| `OWNER_EMAIL` | Where the briefing is sent (default: `luccaparadedaprofessional@gmail.com`) |
| `OWNER_NAME` | Used in prompts and emails (default: `Lucca`) |

The voice demo requires Chrome (Web Speech API). The chat and agent demos work everywhere.

## Lead pipeline

1. Visitor submits `name + email + context`.
2. Server emits SSE events back to the browser as it runs.
3. **Templated ack** sent to visitor (no LLM — strictly safe content).
4. **Tavily** search using the email's company domain (or the context, if the email is on a generic provider like gmail).
5. **Claude** writes a briefing tailored for Lucca but visible to the visitor (third-person tone, fact-grounded, no salesy assumptions).
6. **AgentMail** sends the briefing TO Lucca with the visitor in CC. Lucca replies-all to start the conversation.

## Deploy

Plain `vercel deploy`. Set the same env vars in the project, then production URL works as-is.
