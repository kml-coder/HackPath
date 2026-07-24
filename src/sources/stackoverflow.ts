import { Signal } from "../types.js";

// Stack Exchange API — free, anonymous (throttled but no key needed for low volume).
// This is where feasibility + workaround knowledge actually lives ("is X possible", "use Y instead").
const SE = "https://api.stackexchange.com/2.3";

export async function stackOverflowSearch(keywords: string[]): Promise<Signal[]> {
  const q = keywords.slice(0, 6).join(" ").trim();
  if (!q) return [];
  const url =
    `${SE}/search/advanced?order=desc&sort=relevance` +
    `&q=${encodeURIComponent(q)}` +
    `&site=stackoverflow&filter=withbody&pagesize=6`;
  try {
    // undici (Node fetch) auto-decompresses the gzip Stack Exchange always returns.
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.items ?? []).map((it: any): Signal => {
      const body = stripHtml(it.body ?? "").slice(0, 400);
      const status = it.is_answered ? "answered" : "unanswered";
      return {
        source: "stackoverflow",
        title: decodeHtml(it.title ?? ""),
        url: it.link ?? "",
        snippet: `[${status}, score ${it.score ?? 0}] ${body}`,
        markers: it.is_answered ? ["answered"] : [],
      };
    });
  } catch {
    return [];
  }
}

function stripHtml(s: string): string {
  return decodeHtml(s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

function decodeHtml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}
