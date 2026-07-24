import { Signal } from "../types.js";
import { currentGithubToken } from "../auth.js";

const GH = "https://api.github.com";

async function ghFetch(path: string, accept?: string): Promise<any> {
  const token = currentGithubToken();
  const headers: Record<string, string> = {
    Accept: accept ?? "application/vnd.github+json",
    "User-Agent": "feasibility-checker-mcp",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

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

function mapRepo(r: any): Signal {
  return {
    source: "github_repo",
    title: r.full_name,
    url: r.html_url,
    snippet: r.description ?? "",
    repoStars: r.stargazers_count,
    // pushed_at = last actual code push; better "still worked on?" signal than updated_at.
    updatedAt: r.pushed_at ?? r.updated_at,
    archived: r.archived === true,
    openIssues: r.open_issues_count,
  };
}

/**
 * Similar projects — the strongest "someone built this" signal.
 * Deeper: pulls BOTH the most-starred (quality/proven) and most-recently-updated
 * (still-works-today) repos, then dedupes. Shallow single-sort misses one or the other.
 */
export async function searchRepos(keywords: string[]): Promise<Signal[]> {
  const query = buildQuery(keywords);
  if (!query) return [];
  const q = encodeURIComponent(query);

  const [byStars, byUpdated] = await Promise.allSettled([
    ghFetch(`/search/repositories?q=${q}&sort=stars&order=desc&per_page=5`),
    ghFetch(`/search/repositories?q=${q}&sort=updated&order=desc&per_page=4`),
  ]);

  const items: any[] = [];
  if (byStars.status === "fulfilled") items.push(...(byStars.value.items ?? []));
  if (byUpdated.status === "fulfilled") items.push(...(byUpdated.value.items ?? []));

  const seen = new Set<string>();
  const out: Signal[] = [];
  for (const r of items) {
    if (seen.has(r.full_name)) continue;
    seen.add(r.full_name);
    out.push(mapRepo(r));
  }
  return out;
}

/**
 * Actual code hits — proves the API/pattern is really used in code.
 * /search/code REQUIRES an authenticated token.
 */
export async function searchCode(keywords: string[]): Promise<Signal[]> {
  const query = buildQuery(keywords);
  if (!query || !currentGithubToken()) return [];
  const q = encodeURIComponent(query);
  try {
    // text-match media type returns the ACTUAL matching code fragments,
    // not just the file path — this is the "deep" part: we read what the code does.
    const data = await ghFetch(
      `/search/code?q=${q}&per_page=5`,
      "application/vnd.github.text-match+json"
    );
    return (data.items ?? []).map((i: any): Signal => {
      const fragment =
        (i.text_matches ?? [])
          .map((m: any) => m.fragment)
          .join(" … ")
          .replace(/\s+/g, " ")
          .slice(0, 400) || i.path || "";
      return {
        source: "github_code",
        title: `${i.repository?.full_name ?? "?"}/${i.name}`,
        url: i.html_url,
        snippet: fragment,
        repoStars: i.repository?.stargazers_count,
      };
    });
  } catch {
    // Code search is flaky / heavily rate-limited; degrade gracefully.
    return [];
  }
}

/**
 * Zero-run liveness check: the repo's OWN latest GitHub Actions run.
 * Their tests, run by GitHub — success/failure is objective proof of "works today"
 * without us cloning or executing anything. Returns "none" if no CI configured.
 */
export async function repoCiStatus(
  fullName: string
): Promise<{ ciStatus: "success" | "failure" | "none"; ciDate?: string }> {
  try {
    const data = await ghFetch(
      `/repos/${fullName}/actions/runs?per_page=1&status=completed`
    );
    const run = data.workflow_runs?.[0];
    if (!run) return { ciStatus: "none" };
    return {
      ciStatus: run.conclusion === "success" ? "success" : "failure",
      ciDate: run.updated_at,
    };
  } catch {
    return { ciStatus: "none" };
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
