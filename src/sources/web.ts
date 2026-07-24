import { Signal } from "../types.js";
import { config } from "../config.js";

/** Optional web source via Brave Search. Returns [] if no key configured. */
export async function webSearch(query: string): Promise<Signal[]> {
  if (!config.braveKey) return [];
  try {
    const res = await fetch(
      `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5`,
      {
        headers: {
          "X-Subscription-Token": config.braveKey,
          Accept: "application/json",
        },
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return (data.web?.results ?? []).map(
      (r: any): Signal => ({
        source: "web",
        title: r.title ?? "",
        url: r.url ?? "",
        snippet: r.description ?? "",
      })
    );
  } catch {
    return [];
  }
}
