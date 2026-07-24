import { ExtractedQuery, Signal } from "../types.js";
import { searchRepos, searchIssues } from "../sources/github.js";
import { stackOverflowSearch } from "../sources/stackoverflow.js";
import { hackerNewsSearch } from "../sources/hackernews.js";
import { youtubeSearch } from "../sources/youtube.js";
import { webSearch } from "../sources/web.js";

/** Fan out to all sources in parallel; failed sources drop to []. */
export async function collect(q: ExtractedQuery): Promise<Signal[]> {
  // Issues: entity + a couple intent keywords (kept short to respect GitHub's term cap).
  const intentKeywords = q.keywords.filter(
    (k) => !q.entities.join(" ").toLowerCase().includes(k)
  );
  const issueTerms = [...q.entities, ...intentKeywords.slice(0, 2)].filter(Boolean);

  // Repos: broader (fewer AND terms) so obvious prior art surfaces.
  const repoTerms = q.entities.length
    ? [...q.entities, ...intentKeywords.slice(0, 1)]
    : q.keywords.slice(0, 3);

  // Fan out to every source in parallel (last30days-style multi-source sweep).
  // Goal is HINTS + LINKS, not deep code analysis — the host Claude follows the
  // links itself. So we skip GitHub code-content search (slow + rate-limited) and
  // collect lightweight pointers: repos, issues, Stack Overflow, Hacker News.
  const soTerms = [...q.entities, ...intentKeywords.slice(0, 3)].filter(Boolean);

  const results = await Promise.allSettled([
    searchRepos(repoTerms),
    searchIssues(issueTerms),
    stackOverflowSearch(soTerms.length ? soTerms : q.keywords),
    hackerNewsSearch(q.entities.length ? q.entities : q.keywords),
    youtubeSearch([...q.entities, q.capability].filter(Boolean).length ? [...q.entities, q.capability] : q.keywords),
    webSearch(`${q.entities.join(" ")} ${q.capability} possible`.trim()),
  ]);

  const signals: Signal[] = [];
  for (const r of results) {
    if (r.status === "fulfilled") signals.push(...r.value);
    else console.error("[feasibility] source failed:", r.reason?.message ?? r.reason);
  }
  return relevanceFilter(dedupe(signals), q);
}

// last30days-style relevance gate: drop signals that share no vocabulary with the
// query. Cuts the "Notion API" -> random Japanese issue noise. Web/YouTube are
// already query-shaped by their own search, so they bypass the gate.
function relevanceFilter(signals: Signal[], q: ExtractedQuery): Signal[] {
  const terms = new Set(
    [...q.keywords, ...q.entities.flatMap((e) => e.toLowerCase().split(/\s+/))].filter(
      (t) => t.length > 2
    )
  );
  if (terms.size === 0) return signals;

  return signals.filter((s) => {
    if (s.source === "web" || s.source === "youtube") return true;
    const hay = (s.title + " " + s.snippet).toLowerCase();
    let hits = 0;
    for (const t of terms) if (hay.includes(t)) hits++;
    // repos/SO: 1 term ok (title is short). issues: require 2 (noisy long bodies).
    const need = s.source === "github_issue" ? 2 : 1;
    return hits >= need;
  });
}

function dedupe(signals: Signal[]): Signal[] {
  const seen = new Set<string>();
  return signals.filter((s) => {
    if (seen.has(s.url)) return false;
    seen.add(s.url);
    return true;
  });
}
