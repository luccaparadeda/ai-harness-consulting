# Consulting Harness — Next.js port + AgentMail demo

> Author: Lucca Paradeda · Date: 2026-05-09
> Source design: Anthropic claude.ai/design handoff `consulting-harness/` (HTML/CSS/JSX prototype, pt-BR)

## Goal

Port the prototype `consulting-harness` site to a production Next.js 16 (App Router) app, with three live AI demos wired to real APIs and a fourth experience — the Contact form — that **is** an autonomous AgentMail demo: visitor fills the form expecting a human reply, watches the agent enrich + draft live, receives a safe templated acknowledgement, and the agent emails Lucca a briefing about the visitor's company with the visitor in CC, so Lucca can hit reply-all and start the conversation.

## Email flow (two emails, no approval gate)

```
t=0:00  visitor submits form
t=0:00  UI: live SSE inbox view (tavily.search → claude.draft → ...)
t=0:01  AgentMail → visitor: SAFE ACK (templated, no AI claims about their company)
t=0:05  AgentMail → Lucca, CC: visitor:  briefing email
                              subject: "lead: {nome} ({company hint})"
                              body: pt-BR briefing about the visitor's company
                                    + their stated context + suggested first question
   ...  Lucca hits reply-all → conversation starts; visitor was already in the thread
```

The visitor sees AI-generated content about their company in the **second** email (where they are CC'd), not in the templated ack. The briefing is framed as "for Lucca's eyes" — written about the visitor's company in the third person — but it is sent with visitor in CC by design, so Lucca can take over with full context already shared.

## Non-goals

- Reimplement the prototype's tweaks panel (it targets the design tool, not production).
- Build an admin UI for approvals — approval happens via signed links in Lucca's inbox.
- Build a CRM / lead history page — leads are stored only as long as their approval token is valid (24h).
- Multi-tenant or multi-language: site is pt-BR only.
- Translate the briefing email to English — pt-BR everywhere, including emails.

## Stack

- Next.js 16, App Router, React 19, TypeScript (already scaffolded).
- **Vercel AI SDK v6** + **Vercel AI Gateway** for all Claude calls (`anthropic/claude-sonnet-4-6` via the gateway, plain provider strings).
- **Tavily** for web search (`@tavily/core` SDK).
- **AgentMail** Node SDK for outbound email + reply-thread handling.
- **ElevenLabs** REST API for TTS.
- **Web Speech API** (browser) for STT (pt-BR) — same as prototype.
- Server-side weekly news cache via Next.js `unstable_cache` with a 7-day `revalidate`.
- Deploy target: Vercel (Fluid Compute, Node 24 LTS, default 300s timeout — fine for the lead pipeline).

## Architecture overview

```
visitor browser ──┬── /api/chat ────────── streamText (Claude via gateway)
                  ├── /api/voice/reply ─── Claude via gateway  ──┐
                  ├── /api/voice/tts ───── ElevenLabs TTS  ──────┤
                  ├── /api/agent/news ──── unstable_cache(7d) ── HN Algolia API
                  ├── /api/agent/research ─ Claude (plan + synth JSON)
                  └── /api/lead ─────────── enrichment pipeline ──┐
                                              │                    │
                                  Tavily search       Claude draft │
                                              │                    │
                                              └─→ AgentMail (TO: Lucca)
                                                    "approve" / "reject"
                                                       signed link
                                                            │
                                       /api/lead/approve ──┘
                                              │
                                              └─→ AgentMail (TO: visitor, CC: Lucca)
```

## Routes & files

### Pages

- `app/layout.tsx` — html shell, Instrument Serif + IBM Plex Mono + Space Grotesk via `next/font/google`, metadata pt-BR.
- `app/page.tsx` — composes Nav, Hero, Demos (3-card grid), Services, About, Contact, Footer. Server component that imports client components for the interactive bits.
- `app/globals.css` — port the prototype's `styles.css` verbatim (variables, type, layout, components). Add nothing new unless the spec calls for it.

### Client components (`app/components/`)

- `FlowField.tsx` — port of `flow-field.js` as a `useEffect` canvas component; mounts `<canvas id="bg-canvas">`.
- `Nav.tsx`, `Hero.tsx`, `Services.tsx`, `About.tsx`, `Footer.tsx` — pure presentational, pt-BR copy from `app.jsx`.
- `VoiceDemo.tsx` — Web Speech API (`webkitSpeechRecognition`, `lang='pt-BR'`); on submit hits `/api/voice/reply` for text, then `/api/voice/tts` for an audio stream and plays it via `<audio>`. Status pill: GRAVANDO / FALANDO / PRESSIONE PARA FALAR. Mic button + animated waveform from `analyser.getByteFrequencyData`.
- `ChatDemo.tsx` — uses AI SDK `useChat` against `/api/chat`. System prompt + suggestion chips; preserves prototype's bubble UI.
- `AgentDemo.tsx` — two modes (novidades semanais / pesquisa por tópico). News mode hits `/api/agent/news` (server cache exposed via response headers `x-cache: hit|miss`, `x-cache-age: 32h`). Custom mode hits `/api/agent/research`. Reuses the prototype's typewriter `tool-line` rendering and `renderMarkdown` helper.
- `LeadAgentDemo.tsx` — replaces `EmailForm`. Two phases:
  - **idle**: copy reframed to set the magic up — "preencha o formulário como se quisesse falar comigo. Você vai ver por que esta página é, ela mesma, um harness." Form fields: nome, email, "o que você está construindo?".
  - **submitted**: posts to `/api/lead` with `Accept: text/event-stream`. Renders an "INBOX" surface showing live SSE events in this order: `ack.sent` ("email de confirmação enviado para você"), `tavily.search(domain)`, `tavily.results(N)`, `claude.draft.briefing`, `agentmail.briefing.sent` ("briefing enviado para o Lucca · você em cópia"). Final state: "confira sua caixa de entrada — você recebeu o agradecimento, e em segundos chega o briefing que o Lucca recebeu sobre vocês. É a partir daí que ele responde." line.

### API routes (`app/api/`)

- `chat/route.ts` — `POST { messages }` → `streamText` with system prompt + AI Gateway model id. Returns the SDK's standard SSE response.
- `voice/reply/route.ts` — `POST { transcript }` → `generateText` with the voice system prompt. Returns `{ reply }`.
- `voice/tts/route.ts` — `POST { text }` → ElevenLabs `/v1/text-to-speech/{voice_id}/stream` (pt-BR voice). Pipe the response body straight back as `audio/mpeg`.
- `agent/news/route.ts` — `GET`. Wraps the HN Algolia fetch in `unstable_cache(fn, ['agent-news'], { revalidate: 60*60*24*7, tags: ['agent-news'] })`. Returns top 10 stories. Headers expose cache state for the UI.
- `agent/research/route.ts` — `POST { topic }` → `generateObject` with Zod schema `{ queries, findings, brief }` (replaces the prototype's hand-rolled JSON parser).
- `lead/route.ts` — `POST { email, name, context }`. Returns SSE. Pipeline:
  1. Validate (Zod): email format, name length, context ≤ 2k chars.
  2. **Send safe ack to visitor** via AgentMail using `templates/ack.ts` (templated, no LLM): "obrigado pelo contato — o Lucca foi avisado e retorna em breve." Emit SSE `step` `ack.sent`. Awaited so failures surface but pipeline continues even if it fails (see error handling).
  3. Compute `companyHint`: domain part of email (skip generic providers like gmail/outlook/hotmail/yahoo/icloud → use `context` instead).
  4. `tavily.search({ query: hint, search_depth: 'advanced', max_results: 6 })`.
  5. Claude `generateObject` against schema:
     ```ts
     z.object({
       companyName: z.string(),
       briefing: z.object({
         subject: z.string(),    // e.g. "lead: João da Silva (acme.com)"
         body: z.string()        // pt-BR, written for Lucca, third-person about the company,
                                 // ends with 1-2 suggested opening questions
       })
     })
     ```
  6. AgentMail send: TO `OWNER_EMAIL`, CC `email` (visitor), subject = `briefing.subject`, body = `briefing.body`.
  7. Stream `done` event back to the visitor with summary to render in the UI: "ack enviado · empresa pesquisada · briefing enviado para o Lucca (você em cópia)".

### Library code (`app/lib/`)

- `lib/ai.ts` — exports a configured AI SDK model and shared system prompts as constants (`VOICE_SYSTEM_PT_BR`, `CHAT_SYSTEM_PT_BR`, `AGENT_NEWS_SYSTEM_PT_BR`, `LEAD_DRAFTER_SYSTEM_PT_BR`).
- `lib/tavily.ts` — thin wrapper around `tavily.search`.
- `lib/agentmail.ts` — `sendAck({ to, name })` and `sendBriefing({ to, cc, subject, body })`. Calls AgentMail's REST API; one place to swap if the SDK shape differs.
- `lib/templates/ack.ts` — pure-string template for the visitor acknowledgement email. **No LLM input.** Just `name` interpolation. Tested in unit tests.
- `lib/elevenlabs.ts` — `tts(text, opts)` returning a `ReadableStream`. pt-BR voice id selected via env: `ELEVENLABS_VOICE_ID`.
- `lib/sse.ts` — small helper for emitting SSE events from a route handler.

## Data shapes

```ts
// /api/lead request
{ email: string, name: string, context: string }

// /api/lead SSE events
{ type: 'step', kind: 'ack.sent'|'tavily.search'|'tavily.results'|'claude.draft.briefing'|'agentmail.briefing.sent', body: string, done?: boolean }
{ type: 'done', summary: string }
{ type: 'error', message: string }
```

## Visual design (no changes from prototype)

- Colors: `--ink #0c0805`, `--paper #f0e6d2`, `--ember #f4b860`, `--terra #c8553d`, `--moss #8a9a5b`. Full variable list ported from `styles.css`.
- Type scale: Instrument Serif for display + italics, Space Grotesk for body, IBM Plex Mono for labels/eyebrows/tool calls.
- Flow-field canvas behind everything, vignette mask, 180 particles, 7-degree warm hue band, subtle ink wash on each frame.
- 3-demo grid stays 3 cols ≥1100px, collapses to 1 col below.
- Contact card uses the same gold-tinted gradient + ink panel; agent inbox view appears in place of the form on submit, animated with the existing `fade-in` keyframes and `caret` blinker.

## Error handling (boundary-only)

- `/api/lead` errors return SSE `error` events; UI keeps the form data intact and shows a one-line error in `--terra`.
- Tavily 0 results → still draft the email, but flag in briefing: "Pouca informação pública — vale perguntar diretamente."
- **Ack email send failure** → emit SSE `step` with `done: false` and proceed with the rest of the pipeline anyway. Visitor still gets the in-page confirmation; the templated email simply didn't land. Surface a softened error event so the UI shows "ack falhou — confirme o email" without aborting.
- AgentMail briefing send failure → surface to UI as `error`; the lead is lost (no DB). Acceptable for v1; user re-submits.
- Approval click after the visitor's first ack but before approval → no impact; both emails are independent. Approval triggers the second AgentMail send.
- Voice TTS failure → fall back to `speechSynthesis.speak` (browser TTS) so the demo still works.
- Web Speech API unavailable → render the same "abra no Chrome" fallback as the prototype.
- Token expired or invalid signature → render the appropriate page with a "link expirado, peça pro visitante reenviar" message (link only Lucca sees, so framing is from his POV).

## Environment variables

```
ANTHROPIC_API_KEY            # used by AI Gateway under the hood, or directly if gateway not enabled
AI_GATEWAY_API_KEY           # if running on Vercel with gateway enabled
AGENTMAIL_API_KEY
AGENTMAIL_FROM               # inbox / sender identity, e.g. agent@<your-domain>
TAVILY_API_KEY
ELEVENLABS_API_KEY
ELEVENLABS_VOICE_ID          # pt-BR voice id
OWNER_EMAIL=luccaparadedaprofessional@gmail.com
OWNER_NAME=Lucca
```

## Testing strategy

- Unit: `lib/templates/ack.ts` (interpolation safe against XSS chars in name); `lib/agentmail.ts` payload shape against AgentMail's docs.
- Integration: `/api/agent/news` returns cached on second hit; `/api/lead` happy path with mocked Tavily/Claude/AgentMail asserting (a) ack sent first to visitor only, (b) briefing sent TO Lucca with visitor in CC.
- Manual: voice end-to-end in Chrome with mic, chat streaming, agent both modes, lead form pipeline pointing at AgentMail sandbox — verify visitor inbox receives ack within seconds and the CC'd briefing arrives shortly after.

## Out-of-scope tweaks intentionally **not** ported

- `tweaks-panel.jsx` (host protocol — no purpose in production).
- localStorage agent cache (replaced by server `unstable_cache`).
- `window.claude.complete` everywhere (replaced with `/api/*`).
- Generic email-form mock email animation (`email-form.jsx`'s hardcoded `seq`) — replaced with real SSE-driven inbox view tied to actual pipeline events.

## Open risks

- **AgentMail SDK shape uncertainty** — I'll hit their docs on first implementation; if the API is unexpectedly different (e.g., webhook-based for replies, no synchronous send), the only impact is `lib/agentmail.ts`.
- **Tavily quality on small companies** — domain-only signal might return generic results. Mitigation: include the `context` field text in the search query when present.
- **TTS streaming on Vercel Functions** — verify ElevenLabs streaming holds up; if not, buffer the full mp3 and return.
- **Briefing visible to visitor** — since visitor is CC'd, the briefing's tone matters. Prompt instructs Claude to write something visitor wouldn't be uncomfortable seeing (no salesy assumptions, no fabricated numbers). Reviewed in spot-checks during manual testing.
