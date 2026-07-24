import { ExtractedQuery, Signal } from "../types.js";
import { searchRepos, searchCode, searchIssues } from "../sources/github.js";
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

  const results = await Promise.allSettled([
    searchRepos(repoTerms),
    searchCode(q.keywords),
    searchIssues(issueTerms),
    webSearch(`${q.entities.join(" ")} ${q.capability} possible`.trim()),
  ]);

  const signals: Signal[] = [];
  for (const r of results) {
    if (r.status === "fulfilled") signals.push(...r.value);
    else console.error("[feasibility] source failed:", r.reason?.message ?? r.reason);
  }
  return dedupe(signals);
}

function dedupe(signals: Signal[]): Signal[] {
  const seen = new Set<string>();
  return signals.filter((s) => {
    if (seen.has(s.url)) return false;
    seen.add(s.url);
    return true;
  });
}
