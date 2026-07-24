import { Signal } from "../types.js";

// Hacker News via Algolia — free, no key. Same source last30days uses.
// Surfaces "Show HN" launches, "Ask HN" feasibility threads, and deprecation news.
const HN = "https://hn.algolia.com/api/v1";

export async function hackerNewsSearch(keywords: string[]): Promise<Signal[]> {
  const q = keywords.slice(0, 5).join(" ").trim();
  if (!q) return [];
  const url = `${HN}/search?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=6`;
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.hits ?? [])
      .filter((h: any) => h.title)
      .map((h: any): Signal => ({
        source: "hackernews",
        title: h.title,
        url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
        snippet: `[${h.points ?? 0} points, ${h.num_comments ?? 0} comments] ${h.story_text ? h.story_text.slice(0, 300) : ""}`.trim(),
        updatedAt: h.created_at,
      }));
  } catch {
    return [];
  }
}
