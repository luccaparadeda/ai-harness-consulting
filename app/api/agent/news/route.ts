import { unstable_cache } from "next/cache";
import { generateText } from "ai";
import { AGENT_NEWS_SYSTEM_PT_BR, CLAUDE_MODEL } from "@/app/lib/ai";

export const runtime = "nodejs";
export const maxDuration = 60;

const NEWS_TTL_SECONDS = 60 * 60 * 24 * 7;

type Story = {
  title: string;
  url: string;
  points: number;
  comments: number;
  author: string;
};

type NewsPayload = {
  fetchedAt: number;
  stories: Story[];
  brief: string;
};

const fetchNewsAndBrief = unstable_cache(
  async (): Promise<NewsPayload> => {
    const weekAgo = Math.floor(Date.now() / 1000) - NEWS_TTL_SECONDS;
    const url =
      "https://hn.algolia.com/api/v1/search?" +
      "query=" +
      encodeURIComponent("AI OR LLM OR GPT OR Claude OR Gemini OR agent") +
      "&tags=story" +
      "&hitsPerPage=15" +
      `&numericFilters=created_at_i>${weekAgo},points>30`;

    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`upstream ${res.status}`);
    const data = (await res.json()) as { hits?: Array<Record<string, unknown>> };
    const stories: Story[] = (data.hits || [])
      .filter((h) => typeof h.title === "string" && typeof h.url === "string")
      .slice(0, 10)
      .map((h) => ({
        title: String(h.title),
        url: String(h.url),
        points: Number(h.points || 0),
        comments: Number(h.num_comments || 0),
        author: String(h.author || ""),
      }));

    let brief = "";
    if (stories.length > 0) {
      const list = stories
        .map((s, i) => `${i + 1}. ${s.title}  [${s.points}pts · ${s.comments} comentários]`)
        .join("\n");
      try {
        const { text } = await generateText({
          model: CLAUDE_MODEL,
          system: AGENT_NEWS_SYSTEM_PT_BR,
          prompt:
            "Lista de discussões da última semana sobre IA — use APENAS estas:\n\n" +
            list +
            "\n\nLembre: nenhuma informação fora desta lista. Se algo não está aqui, não está no briefing.",
        });
        brief = text.trim();
      } catch {
        brief =
          "# Briefing semanal de IA\n\n## Destaques\n" +
          stories.slice(0, 5).map((s) => `- **${s.title}** — ${s.points} pontos`).join("\n");
      }
    }

    return { fetchedAt: Date.now(), stories, brief };
  },
  ["agent-news-v2"],
  { revalidate: NEWS_TTL_SECONDS, tags: ["agent-news"] },
);

export async function GET() {
  try {
    const data = await fetchNewsAndBrief();
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const message = err instanceof Error ? err.message : "news fetch failure";
    return Response.json({ error: message }, { status: 500 });
  }
}
