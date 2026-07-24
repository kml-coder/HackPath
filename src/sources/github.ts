import { Signal } from "../types.js";
import { config } from "../config.js";

const GH = "https://api.github.com";

async function ghFetch(path: string): Promise<any> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "feasibility-checker-mcp",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (config.githubToken) headers.Authorization = `Bearer ${config.githubToken}`;

  const res = await fetch(`${GH}${path}`, { headers });
  if (res.status === 403 || res.status === 429) {
    const reset = res.headers.get("x-ratelimit-reset");
    throw new Error(`GitHub rate limit (reset ${reset ?? "?"})`);
  }
  if (!res.ok) throw new Error(`GitHub ${res.status} on ${path}`);
  return res.json();
}

// GitHub search allows at most 5 AND terms; 6+ terms => HTTP 422.
// Cap terms and quote multi-word phrases so entities stay intact.
const MAX_TERMS = 4;

function buildQuery(terms: string[]): string {
  const cleaned = terms
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, MAX_TERMS)
    .map((t) => (t.includes(" ") ? `"${t}"` : t));
  return cleaned.join(" ");
}

/** Similar projects — the strongest "someone built this" signal. */
export async function searchRepos(keywords: string[]): Promise<Signal[]> {
  const query = buildQuery(keywords);
  if (!query) return [];
  const q = encodeURIComponent(query);
  const data = await ghFetch(`/search/repositories?q=${q}&sort=updated&order=desc&per_page=5`);
  return (data.items ?? []).map(
    (r: any): Signal => ({
      source: "github_repo",
      title: r.full_name,
      url: r.html_url,
      snippet: r.description ?? "",
      repoStars: r.stargazers_count,
      updatedAt: r.updated_at,
    })
  );
}

/**
 * Actual code hits — proves the API/pattern is really used in code.
 * /search/code REQUIRES an authenticated token.
 */
export async function searchCode(keywords: string[]): Promise<Signal[]> {
  const query = buildQuery(keywords);
  if (!query || !config.githubToken) return [];
  const q = encodeURIComponent(query);
  try {
    const data = await ghFetch(`/search/code?q=${q}&per_page=5`);
    return (data.items ?? []).map(
      (i: any): Signal => ({
        source: "github_code",
        title: `${i.repository?.full_name ?? "?"}/${i.name}`,
        url: i.html_url,
        snippet: i.path ?? "",
        repoStars: i.repository?.stargazers_count,
      })
    );
  } catch {
    // Code search is flaky / heavily rate-limited; degrade gracefully.
    return [];
  }
}

/** Issues/PRs — where "not possible", "no webhook", "workaround" live. */
export async function searchIssues(terms: string[]): Promise<Signal[]> {
  const query = buildQuery(terms);
  if (!query) return [];
  // `type:issue` keeps results to issues; quoted phrases avoid the 5-term AND cap.
  const q = encodeURIComponent(`${query} type:issue`);
  const data = await ghFetch(`/search/issues?q=${q}&sort=updated&order=desc&per_page=8`);
  return (data.items ?? []).map(
    (i: any): Signal => ({
      source: "github_issue",
      title: i.title,
      url: i.html_url,
      snippet: (i.body ?? "").slice(0, 400),
      updatedAt: i.updated_at,
    })
  );
}
