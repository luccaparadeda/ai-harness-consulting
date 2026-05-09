import { generateObject } from "ai";
import { z } from "zod";
import { CLAUDE_MODEL } from "@/app/lib/ai";
import { clientIp, rateLimit, rateLimitResponse } from "@/app/lib/rateLimit";

export const runtime = "nodejs";
export const maxDuration = 60;

const ResearchSchema = z.object({
  queries: z.array(z.string()).min(3).max(5),
  findings: z.array(z.string()).min(3).max(5),
  brief: z.string(),
});

export async function POST(req: Request) {
  const rl = rateLimit(`agent-research:${clientIp(req)}`, 15, 60 * 60_000);
  if (!rl.ok) return rateLimitResponse(rl);

  const { topic } = (await req.json()) as { topic?: string };
  const t = (topic || "").trim();
  if (!t) return Response.json({ error: "topic required" }, { status: 400 });

  try {
    const { object } = await generateObject({
      model: CLAUDE_MODEL,
      schema: ResearchSchema,
      prompt:
        `Você é um agente de pesquisa autônomo. Tópico: "${t}".\n\n` +
        `Retorne em português do Brasil:\n` +
        `- queries: 4 perguntas que um pesquisador faria sobre o tópico\n` +
        `- findings: 4 achados curtos (1 frase cada) que respondem essas queries no nível geral\n` +
        `- brief: um briefing executivo em markdown com:\n` +
        `  # Título\n  ## Resumo\n  (2-3 frases)\n  ## Pontos-chave\n  - bullet\n  - bullet\n  - bullet\n  ## Recomendação\n  (1 parágrafo)\n\n` +
        `Seja conciso e útil.`,
    });

    return Response.json(object);
  } catch (err) {
    const message = err instanceof Error ? err.message : "research failure";
    return Response.json({ error: message }, { status: 500 });
  }
}
