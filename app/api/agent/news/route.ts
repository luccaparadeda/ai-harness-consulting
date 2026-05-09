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

    const brief = stories.length === 0 ? "" : await composeBrief(stories);
    return { fetchedAt: Date.now(), stories, brief };
  },
  ["agent-news-v3"],
  { revalidate: NEWS_TTL_SECONDS, tags: ["agent-news"] },
);

async function composeBrief(stories: Story[]): Promise<string> {
  const list = stories
    .map((s, i) => `${i + 1}. ${s.title}  [${s.points}pts · ${s.comments} comentários]`)
    .join("\n");

  let text = "";
  try {
    const out = await generateText({
      model: CLAUDE_MODEL,
      system: AGENT_NEWS_SYSTEM_PT_BR,
      prompt:
        "Manchetes da última semana sobre IA (cada linha é um título com pontos e número de comentários):\n\n" +
        list +
        "\n\nEscreva o briefing seguindo as regras. As três seções (## O que pegou esta semana, ## Destaques, ## Pra ficar de olho) são obrigatórias. Mínimo 3 bullets em Destaques.",
    });
    text = (out.text || "").trim();
  } catch {
    text = "";
  }

  // Sanity check — if the model returned an empty or sparse brief, fill in a
  // grounded fallback from the headlines themselves so the UI never shows
  // empty headings.
  if (!isComplete(text)) {
    return buildFallback(stories);
  }
  return text;
}

function isComplete(brief: string): boolean {
  if (!brief) return false;
  if (!/##\s*Destaques/i.test(brief)) return false;
  // Count bullet items under any section
  const bullets = (brief.match(/^\s*[-*]\s+/gm) || []).length;
  if (bullets < 2) return false;
  // Must have non-trivial body text length
  if (brief.length < 250) return false;
  return true;
}

function buildFallback(stories: Story[]): string {
  const top = stories.slice(0, 5);
  const bullets = top.map((s) => `- **${truncate(s.title, 90)}** — ${s.points} pontos · ${s.comments} comentários`).join("\n");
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
    "Os bullets acima são paráfrases dos títulos com mais tração. Para o detalhe, vale acompanhar as fontes diretamente — esta semana o briefing automático ficou enxuto.",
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
