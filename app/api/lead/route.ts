import { generateObject } from "ai";
import { z } from "zod";
import { CLAUDE_MODEL, LEAD_DRAFTER_SYSTEM_PT_BR } from "@/app/lib/ai";
import { sseHeaders, sseStream } from "@/app/lib/sse";
import { buildAck } from "@/app/lib/templates/ack";
import { sendAck, sendBriefing } from "@/app/lib/agentmail";
import { companyHintFromEmail, searchCompany } from "@/app/lib/tavily";
import { clientIp, rateLimit, rateLimitResponse } from "@/app/lib/rateLimit";

export const runtime = "nodejs";
export const maxDuration = 120;

const LeadSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(120),
  context: z.string().max(2000).default(""),
});

const BriefingSchema = z.object({
  companyName: z.string(),
  briefing: z.object({
    subject: z.string(),
    body: z.string(),
  }),
});

type LeadEvent =
  | { type: "step"; kind: string; body: string; done?: boolean }
  | { type: "done"; summary: string }
  | { type: "error"; message: string };

export async function POST(req: Request) {
  const rl = rateLimit(`lead:${clientIp(req)}`, 5, 60 * 60_000);
  if (!rl.ok) return rateLimitResponse(rl);

  let payload;
  try {
    payload = LeadSchema.parse(await req.json());
  } catch (err) {
    const message = err instanceof Error ? err.message : "invalid request";
    return Response.json({ error: message }, { status: 400 });
  }

  const ownerEmail = process.env.OWNER_EMAIL || "luccaparadedaprofessional@gmail.com";
  const ownerName = process.env.OWNER_NAME || "Lucca";
  const { email, name, context } = payload;

  const stream = sseStream<LeadEvent>(async (send) => {
    // 1) Safe ack to visitor (no LLM)
    try {
      const ack = buildAck({ name, ownerName });
      await sendAck({ to: email, subject: ack.subject, text: ack.text, html: ack.html });
      await send({
        type: "step",
        kind: "ack.sent",
        body: `email de confirmação enviado para ${email}`,
        done: true,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "ack send failed";
      await send({ type: "step", kind: "ack.sent", body: `falha no ack: ${msg}` });
      // continue — pipeline can still produce the briefing
    }

    // 2) Tavily search
    const hint = companyHintFromEmail(email);
    const query = hint
      ? `${hint} — empresa, o que faz, notícias recentes${context ? `; contexto: ${context.slice(0, 200)}` : ""}`
      : context
      ? `empresa do contato: ${context.slice(0, 400)}`
      : `${name} ${email}`;

    await send({ type: "step", kind: "tavily.search", body: query.slice(0, 160) });

    let searchSummary = "";
    let resultCount = 0;
    try {
      const { answer, hits } = await searchCompany(query);
      resultCount = hits.length;
      searchSummary =
        (answer ? `Resumo da busca: ${answer}\n\n` : "") +
        hits
          .map((h, i) => `${i + 1}. ${h.title} — ${h.url}\n   ${h.content}`)
          .join("\n\n");
      await send({
        type: "step",
        kind: "tavily.results",
        body: `${hits.length} resultados${hint ? ` para domínio ${hint}` : ""}`,
        done: true,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "tavily failure";
      await send({ type: "step", kind: "tavily.results", body: `falha: ${msg}` });
      searchSummary = "(busca falhou — sem informação pública disponível)";
    }

    // 3) Claude drafts the briefing
    await send({ type: "step", kind: "claude.draft.briefing", body: "redigindo briefing…" });

    let briefing;
    try {
      const { object } = await generateObject({
        model: CLAUDE_MODEL,
        schema: BriefingSchema,
        system: LEAD_DRAFTER_SYSTEM_PT_BR,
        prompt:
          `Lead recebido pelo site de ${ownerName}.\n\n` +
          `Nome: ${name}\n` +
          `Email: ${email}\n` +
          `Domínio sugerido: ${hint || "(genérico — usar contexto)"}\n` +
          `Contexto fornecido pela pessoa: ${context || "(vazio)"}\n\n` +
          `Resultado da busca web sobre a empresa (${resultCount} fontes):\n${searchSummary || "(nenhum)"}\n\n` +
          `Tarefa: gere companyName (string curta com a empresa identificada, ou "—" se não dá pra inferir) ` +
          `e briefing { subject, body }. O subject deve seguir o padrão: "lead: {Nome} ({empresa})". ` +
          `O body é o briefing em texto puro pt-BR, terceira pessoa, mencionando só fatos da busca, ` +
          `terminando com 1-2 perguntas que o ${ownerName} pode usar para abrir a conversa. ` +
          `Lembre: a pessoa do lead vai estar em CC, então o tom deve ser respeitoso e neutro, sem linguagem comercial agressiva.`,
      });
      briefing = object;
      await send({
        type: "step",
        kind: "claude.draft.briefing",
        body: `briefing pronto · ${briefing.companyName || "empresa não identificada"}`,
        done: true,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "falha na redação";
      await send({ type: "error", message: `redação: ${msg}` });
      return;
    }

    // 4) Send briefing TO owner with visitor in CC
    await send({ type: "step", kind: "agentmail.briefing.sent", body: "enviando para Lucca · você em CC" });
    try {
      await sendBriefing({
        to: ownerEmail,
        cc: email,
        subject: briefing.briefing.subject,
        text: briefing.briefing.body,
      });
      await send({
        type: "step",
        kind: "agentmail.briefing.sent",
        body: `enviado para ${ownerEmail} · ${email} em CC`,
        done: true,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "falha na entrega";
      await send({ type: "error", message: `entrega: ${msg}` });
      return;
    }

    await send({
      type: "done",
      summary: "ack enviado · empresa pesquisada · briefing enviado para o Lucca (você em cópia)",
    });
  });

  return new Response(stream, { headers: sseHeaders });
}
