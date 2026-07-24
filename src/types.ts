// Shared types for the feasibility pipeline.

export type RiskLabel = "legal" | "tos_violation" | "legal_risk";

export type Verdict = "possible" | "conditional" | "unlikely" | "unknown";

export interface Signal {
  source:
    | "github_repo"
    | "github_code"
    | "github_issue"
    | "stackoverflow"
    | "hackernews"
    | "youtube"
    | "web";
  title: string;
  url: string;
  snippet: string;
  repoStars?: number;
  updatedAt?: string; // ISO date — for repos this is pushed_at (last code push)
  archived?: boolean; // repo archived = effectively dead
  openIssues?: number;
  // Zero-run liveness enrichment (top repos only):
  ciStatus?: "success" | "failure" | "none"; // latest GitHub Actions run result
  ciDate?: string;
  markers?: string[]; // detected phrases e.g. ["no webhook", "workaround"]
}

export type Liveness = "active" | "stale" | "dead" | "unknown";

export interface Workaround {
  summary: string;
  url: string;
  label: RiskLabel;
  note?: string;
}

export interface FeasibilityResult {
  query: string;
  verdict: Verdict;
  confidence: number; // 0..1
  reasoning: string;
  signals: Signal[];
  workarounds: Workaround[];
  usedLlm: boolean;
  cachedAt?: string; // set when served from cache
}

export interface ExtractedQuery {
  raw: string;
  keywords: string[];
  entities: string[]; // service / product names
  capability: string; // what the user wants to do
}
