import { tavily } from "@tavily/core";

let _client: ReturnType<typeof tavily> | null = null;
function client() {
  if (!_client) {
    const apiKey = process.env.TAVILY_API_KEY;
    if (!apiKey) throw new Error("TAVILY_API_KEY is not set");
    _client = tavily({ apiKey });
  }
  return _client;
}

export type SearchHit = { title: string; url: string; content: string; publishedDate?: string };

export async function searchCompany(query: string): Promise<{ answer?: string; hits: SearchHit[] }> {
  const res = await client().search(query, {
    searchDepth: "advanced",
    maxResults: 6,
    includeAnswer: "advanced",
  });
  const hits: SearchHit[] = (res.results || []).map((r) => ({
    title: r.title || "",
    url: r.url || "",
    content: (r.content || "").slice(0, 600),
  }));
  return { answer: res.answer, hits };
}

export async function searchAINews(): Promise<{ answer?: string; hits: SearchHit[] }> {
  const res = await client().search(
    "latest AI news this week — model launches, agent tools, research, releases",
    {
      topic: "news",
      timeRange: "week",
      searchDepth: "advanced",
      maxResults: 10,
      includeAnswer: "advanced",
    },
  );
  const hits: SearchHit[] = (res.results || []).map((r) => ({
    title: r.title || "",
    url: r.url || "",
    content: (r.content || "").slice(0, 500),
    publishedDate: (r as { publishedDate?: string; published_date?: string }).publishedDate
      ?? (r as { publishedDate?: string; published_date?: string }).published_date,
  }));
  return { answer: res.answer, hits };
}

const GENERIC_DOMAINS = new Set([
  "gmail.com",
  "outlook.com",
  "hotmail.com",
  "yahoo.com",
  "icloud.com",
  "protonmail.com",
  "proton.me",
  "live.com",
  "msn.com",
  "aol.com",
  "me.com",
  "mac.com",
]);

export function companyHintFromEmail(email: string): string | null {
  const at = email.lastIndexOf("@");
  if (at < 0) return null;
  const domain = email.slice(at + 1).toLowerCase().trim();
  if (!domain || GENERIC_DOMAINS.has(domain)) return null;
  return domain;
}
