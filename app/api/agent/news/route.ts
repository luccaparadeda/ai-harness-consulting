import { unstable_cache } from "next/cache";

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

const fetchNews = unstable_cache(
  async (): Promise<{ fetchedAt: number; stories: Story[] }> => {
    const weekAgo = Math.floor(Date.now() / 1000) - NEWS_TTL_SECONDS;
    const url =
      "https://hn.algolia.com/api/v1/search?" +
      "query=" +
      encodeURIComponent("AI OR LLM OR GPT OR Claude OR Gemini OR agent") +
      "&tags=story" +
      "&hitsPerPage=15" +
      `&numericFilters=created_at_i>${weekAgo},points>30`;

    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`HN Algolia ${res.status}`);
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
    return { fetchedAt: Date.now(), stories };
  },
  ["agent-news-v1"],
  { revalidate: NEWS_TTL_SECONDS, tags: ["agent-news"] },
);

export async function GET() {
  try {
    const data = await fetchNews();
    return Response.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "news fetch failure";
    return Response.json({ error: message }, { status: 500 });
  }
}
