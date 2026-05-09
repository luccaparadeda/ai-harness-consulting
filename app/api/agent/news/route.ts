import { unstable_cache } from "next/cache";
import { generateText } from "ai";
import { AGENT_NEWS_SYSTEM_PT_BR, CLAUDE_MODEL } from "@/app/lib/ai";
import { searchAINews } from "@/app/lib/tavily";

export const runtime = "nodejs";
export const maxDuration = 60;

const NEWS_TTL_SECONDS = 60 * 60 * 24 * 7;

type Story = {
  title: string;
  url: string;
  snippet: string;
  publishedDate?: string;
};

type NewsPayload = {
  fetchedAt: number;
  stories: Story[];
  brief: string;
};

const fetchNewsAndBrief = unstable_cache(
  async (): Promise<NewsPayload> => {
    let stories: Story[] = [];
    try {
      const { hits } = await searchAINews();
      stories = hits
        .filter((h) => h.title && h.url)
        .slice(0, 10)
        .map((h) => ({
          title: h.title,
          url: h.url,
          snippet: h.content,
          publishedDate: h.publishedDate,
        }));
    } catch {
      stories = [];
    }

    const brief = stories.length === 0 ? "" : await composeBrief(stories);
    return { fetchedAt: Date.now(), stories, brief };
  },
  ["agent-news-v4"],
  { revalidate: NEWS_TTL_SECONDS, tags: ["agent-news"] },
);

async function composeBrief(stories: Story[]): Promise<string> {
  const list = stories
    .map((s, i) => `${i + 1}. ${s.title}${s.publishedDate ? ` (${s.publishedDate})` : ""}\n   ${s.snippet}`)
    .join("\n\n");

  let text = "";
  try {
    const out = await generateText({
      model: CLAUDE_MODEL,
      system: AGENT_NEWS_SYSTEM_PT_BR,
      prompt:
        "Manchetes da última semana sobre IA. Cada item tem um título e um trecho curto:\n\n" +
        list +
        "\n\nEscreva o briefing em português do Brasil seguindo as regras. As três seções (## O que pegou esta semana, ## Destaques, ## Pra ficar de olho) são obrigatórias. Mínimo 3 bullets em Destaques.",
    });
    text = (out.text || "").trim();
  } catch {
    text = "";
  }

  if (!isComplete(text)) {
    return buildFallback(stories);
  }
  return text;
}

function isComplete(brief: string): boolean {
  if (!brief) return false;
  if (!/##\s*Destaques/i.test(brief)) return false;
  const bullets = (brief.match(/^\s*[-*]\s+/gm) || []).length;
  if (bullets < 2) return false;
  if (brief.length < 250) return false;
  return true;
}

function buildFallback(stories: Story[]): string {
  const top = stories.slice(0, 5);
  const bullets = top.map((s) => `- **${truncate(s.title, 90)}** — ${truncate(s.snippet || "veja a manchete original", 120)}`).join("\n");
  return [
    "# Briefing semanal de IA",
    "",
    "## O que pegou esta semana",
    `As discussões da semana se concentraram em ${top.length} histórias com tração, lideradas por temas de modelos, agentes e ferramentas práticas para desenvolvedores.`,
    "",
    "## Destaques",
    bullets,
    "",
    "## Pra ficar de olho",
    "Os bullets acima são paráfrases das manchetes com mais tração. Para o detalhe, vale acompanhar as fontes diretamente — esta semana o briefing automático ficou enxuto.",
  ].join("\n");
}

function truncate(s: string, n: number) {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

export async function GET() {
  try {
    const data = await fetchNewsAndBrief();
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const message = err instanceof Error ? err.message : "news fetch failure";
    return Response.json({ error: message }, { status: 500 });
  }
}
