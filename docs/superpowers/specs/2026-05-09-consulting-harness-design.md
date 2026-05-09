# Consulting Harness — Next.js port + AgentMail demo

> Author: Lucca Paradeda · Date: 2026-05-09
> Source design: Anthropic claude.ai/design handoff `consulting-harness/` (HTML/CSS/JSX prototype, pt-BR)

## Goal

Port the prototype `consulting-harness` site to a production Next.js 16 (App Router) app, with three live AI demos wired to real APIs and a fourth experience — the Contact form — that **is** an autonomous AgentMail demo: visitor fills the form expecting a human reply, watches the agent enrich + draft live, immediately receives a safe templated acknowledgement email, and then (after Lucca approves) receives a personalized AI-drafted email with Lucca in CC.

## Email flow (two-touch)

```
t=0:00  visitor submits form
t=0:00  UI: live SSE inbox view (tavily.search → claude.draft → ...)
t=0:01  AgentMail → visitor: SAFE ACK (templated, no AI claims about their company)
t=0:02  AgentMail → Lucca:    briefing + draft + [approve] [reject] buttons
   ...  Lucca clicks approve via signed link
t=+δ    AgentMail → visitor:  AI-drafted personalized email, cc: Lucca
t=+δ    UI on /lead/aprovado: "Email enviado para o visitante. Você está em CC."
```

The visitor only ever sees AI-generated content about their company **after** Lucca has read and approved the draft. The first acknowledgement is plain templated copy (`templates/ack.ts`) with no LLM in the loop.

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
- `app/lead/aprovado/page.tsx` — pretty success page after approval click ("Email enviado para o visitante. Você está em CC.").
- `app/lead/rejeitado/page.tsx` — pretty rejection ack page ("Lead descartado. Nenhum email foi enviado.").
- `app/lead/expirado/page.tsx` — shown when a token's HMAC fails or it's past `exp`.
- `app/globals.css` — port the prototype's `styles.css` verbatim (variables, type, layout, components). Add nothing new unless the spec calls for it.

### Client components (`app/components/`)

- `FlowField.tsx` — port of `flow-field.js` as a `useEffect` canvas component; mounts `<canvas id="bg-canvas">`.
- `Nav.tsx`, `Hero.tsx`, `Services.tsx`, `About.tsx`, `Footer.tsx` — pure presentational, pt-BR copy from `app.jsx`.
- `VoiceDemo.tsx` — Web Speech API (`webkitSpeechRecognition`, `lang='pt-BR'`); on submit hits `/api/voice/reply` for text, then `/api/voice/tts` for an audio stream and plays it via `<audio>`. Status pill: GRAVANDO / FALANDO / PRESSIONE PARA FALAR. Mic button + animated waveform from `analyser.getByteFrequencyData`.
- `ChatDemo.tsx` — uses AI SDK `useChat` against `/api/chat`. System prompt + suggestion chips; preserves prototype's bubble UI.
- `AgentDemo.tsx` — two modes (novidades semanais / pesquisa por tópico). News mode hits `/api/agent/news` (server cache exposed via response headers `x-cache: hit|miss`, `x-cache-age: 32h`). Custom mode hits `/api/agent/research`. Reuses the prototype's typewriter `tool-line` rendering and `renderMarkdown` helper.
- `LeadAgentDemo.tsx` — replaces `EmailForm`. Two phases:
  - **idle**: copy reframed to set the magic up — "preencha o formulário como se quisesse falar comigo. Você vai ver por que esta página é, ela mesma, um harness." Form fields: nome, email, "o que você está construindo?".
  - **submitted**: posts to `/api/lead` with `Accept: text/event-stream`. Renders an "INBOX" surface showing live SSE events in this order: `ack.sent` ("email de confirmação enviado para você"), `tavily.search(domain)`, `tavily.results(N)`, `claude.draft.briefing`, `claude.draft.outbound`, `agentmail.briefing.sent` ("Lucca notificado · aguardando aprovação"). Final state: a calm "confira sua caixa de entrada — você já recebeu uma confirmação. Quando o Lucca aprovar o briefing, chega o email personalizado, ele em CC." line.

### API routes (`app/api/`)

- `chat/route.ts` — `POST { messages }` → `streamText` with system prompt + AI Gateway model id. Returns the SDK's standard SSE response.
- `voice/reply/route.ts` — `POST { transcript }` → `generateText` with the voice system prompt. Returns `{ reply }`.
- `voice/tts/route.ts` — `POST { text }` → ElevenLabs `/v1/text-to-speech/{voice_id}/stream` (pt-BR voice). Pipe the response body straight back as `audio/mpeg`.
- `agent/news/route.ts` — `GET`. Wraps the HN Algolia fetch in `unstable_cache(fn, ['agent-news'], { revalidate: 60*60*24*7, tags: ['agent-news'] })`. Returns top 10 stories. Headers expose cache state for the UI.
- `agent/research/route.ts` — `POST { topic }` → `generateObject` with Zod schema `{ queries, findings, brief }` (replaces the prototype's hand-rolled JSON parser).
- `lead/route.ts` — `POST { email, name, context }`. Returns SSE. Pipeline:
  1. Validate (Zod): email format, name length, context ≤ 2k chars.
  2. **Send safe ack email to visitor** via AgentMail using `templates/ack.ts` (templated, no LLM): "obrigado pelo contato — o Lucca foi avisado e retorna em breve com um briefing personalizado." Emit SSE `step` `ack.sent`. This step is fire-and-forget but awaited so failures surface.
  3. Compute `companyHint`: domain part of email (skip generic providers like gmail/outlook/hotmail/yahoo/icloud → use `context` instead).
  4. `tavily.search({ query: hint, search_depth: 'advanced', max_results: 6 })`.
  5. Claude `generateObject` against schema:
     ```ts
     z.object({
       companyBriefing: z.string(),     // pt-BR, 1 paragraph for Lucca
       outboundEmail: z.object({
         subject: z.string(),
         body: z.string()                // pt-BR, warm, references the search findings
       })
     })
     ```
  6. Sign payload `{ email, name, draft, exp: now+24h, jti }` with `LEAD_HMAC_SECRET` → base64url token.
  7. AgentMail send to `OWNER_EMAIL` (CC nobody) with: briefing, draft preview, two HTML buttons:
     - `https://<host>/api/lead/approve?t=<token>`
     - `https://<host>/api/lead/reject?t=<token>`
  8. Stream `done` event back to the visitor with the (redacted) inbox-style summary to render in the UI: "ack enviado · briefing pronto · Lucca notificado · aguardando aprovação".
- `lead/approve/route.ts` — `GET ?t=<token>`. Verify HMAC + exp. Send AgentMail TO `email` with `cc: OWNER_EMAIL`, body = `draft.body` verbatim (no transformation), subject = `draft.subject`. On success → 302 redirect to `/lead/aprovado`. On expired/invalid → 302 to `/lead/expirado`.
- `lead/reject/route.ts` — `GET ?t=<token>`. Verify, log, 302 redirect to `/lead/rejeitado`. No further AgentMail call.

### Library code (`app/lib/`)

- `lib/ai.ts` — exports a configured AI SDK model: `export const claude = gateway('anthropic/claude-sonnet-4-6')` plus shared system prompts as constants (`VOICE_SYSTEM_PT_BR`, `CHAT_SYSTEM_PT_BR`, `AGENT_NEWS_SYSTEM_PT_BR`, `LEAD_DRAFTER_SYSTEM_PT_BR`).
- `lib/tavily.ts` — thin wrapper around `tavily.search`.
- `lib/agentmail.ts` — `sendAck({ to, name })`, `sendBriefing({ to, subject, html })`, `sendApproved({ to, cc, subject, body })`. All three call AgentMail's REST API; one place to swap if the SDK shape differs.
- `lib/templates/ack.ts` — pure-string template for the visitor acknowledgement email. **No LLM input.** Just `name` interpolation. Tested in unit tests.
- `lib/elevenlabs.ts` — `tts(text, opts)` returning a `ReadableStream`. pt-BR voice id selected via env: `ELEVENLABS_VOICE_ID`.
- `lib/leadToken.ts` — `sign(payload)` / `verify(token)` using `crypto.createHmac('sha256', LEAD_HMAC_SECRET)`. Token format: `base64url(payload).base64url(sig)`. 24h expiry. JTI to make tokens single-use isn't enforced server-side in v1 (no DB) — once approved, the visitor receives the email; double-clicking the approve link sends twice. Acceptable for v1 given low traffic; documented in the README.
- `lib/sse.ts` — small helper for emitting SSE events from a route handler.

## Data shapes

```ts
// /api/lead request
{ email: string, name: string, context: string }

// /api/lead SSE events
{ type: 'step', kind: 'ack.sent'|'tavily.search'|'tavily.results'|'claude.draft.briefing'|'claude.draft.outbound'|'agentmail.briefing.sent', body: string, done?: boolean }
{ type: 'done', summary: string }   // e.g. "ack enviado · briefing pronto · aguardando aprovação"
{ type: 'error', message: string }

// signed token payload
{ email: string, name: string, draft: { subject: string, body: string }, exp: number, jti: string }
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
AGENTMAIL_FROM=agent@harness.lucca   # inbox / sender identity
TAVILY_API_KEY
ELEVENLABS_API_KEY
ELEVENLABS_VOICE_ID          # pt-BR voice (e.g. "Antoni" or whichever Lucca picks)
LEAD_HMAC_SECRET             # 32-byte random
OWNER_EMAIL=luccaparadedaprofessional@gmail.com
OWNER_NAME=Lucca
NEXT_PUBLIC_SITE_URL         # used to build approve/reject links
```

## Testing strategy

- Unit: `lib/leadToken.ts` (sign/verify roundtrip, expiry, tampering rejection); `lib/templates/ack.ts` (interpolation safe against XSS chars in name).
- Integration: `/api/agent/news` returns cached on second hit; `/api/lead` happy path with mocked Tavily/Claude/AgentMail asserting (a) ack sent first, (b) briefing sent to Lucca only, (c) draft is signed; `/api/lead/approve` valid token sends with visitor TO + Lucca CC, expired token redirects to `/lead/expirado`.
- Manual: voice end-to-end in Chrome with mic, chat streaming, agent both modes, lead form full two-touch pipeline pointing at AgentMail sandbox — verify visitor inbox receives ack within seconds and personalized email after approve.

## Out-of-scope tweaks intentionally **not** ported

- `tweaks-panel.jsx` (host protocol — no purpose in production).
- localStorage agent cache (replaced by server `unstable_cache`).
- `window.claude.complete` everywhere (replaced with `/api/*`).
- Generic email-form mock email animation (`email-form.jsx`'s hardcoded `seq`) — replaced with real SSE-driven inbox view tied to actual pipeline events.

## Open risks

- **AgentMail SDK shape uncertainty** — I'll hit their docs on first implementation; if the API is unexpectedly different (e.g., webhook-based for replies, no synchronous send), the only impact is `lib/agentmail.ts`.
- **Tavily quality on small companies** — domain-only signal might return generic results. Mitigation: include the `context` field text in the search query when present.
- **HMAC token URL length** — drafts longer than ~6KB blow past safe URL limits. Mitigation: cap draft body at 4KB in the schema; if rejected, regenerate. Move to KV if this becomes routine.
- **TTS streaming on Vercel Functions** — verify ElevenLabs streaming holds up; if not, buffer the full mp3 and return.
