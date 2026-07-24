import { Signal, Verdict } from "../types.js";
import { repoLiveness } from "./liveness.js";

const NEGATIVE = [
  "not possible", "impossible", "no official", "no native", "deprecated",
  "removed", "not supported", "can't", "cannot", "no api", "no webhook",
  "no way to", "not available", "unsupported",
];

const YEAR_MS = 1000 * 60 * 60 * 24 * 365;

export interface VerdictDecision {
  verdict: Verdict;
  confidence: number;
  reasoning: string;
}

/** Rule-based verdict for v1 / fallback for P3. */
export function decideVerdict(signals: Signal[]): VerdictDecision {
  const codeHits = signals.filter(
    (s) => s.source === "github_repo" || s.source === "github_code"
  );
  const issues = signals.filter((s) => s.source === "github_issue");

  // Discussion sources (Stack Overflow answers, HN threads) = independent prior art.
  const answeredSO = signals.filter(
    (s) => s.source === "stackoverflow" && (s.markers ?? []).includes("answered")
  );
  const hnHits = signals.filter((s) => s.source === "hackernews");

  // "possible" should rest on LIVE prior art — exclude archived/dead repos so a
  // pile of abandoned projects doesn't read as "this works today".
  const recentCode = codeHits.filter(
    (s) =>
      s.updatedAt &&
      Date.now() - Date.parse(s.updatedAt) < YEAR_MS &&
      repoLiveness(s) !== "dead"
  );
  // Scan blockers across ALL sources, not just GitHub issues (SO answers say "not possible" too).
  const negativeIssues = signals.filter((s) =>
    NEGATIVE.some((n) => (s.title + " " + s.snippet).toLowerCase().includes(n))
  );

  // Strong prior art (3+ recent impls) tolerates one noisy negative marker.
  if (recentCode.length >= 3 && negativeIssues.length <= 1) {
    return {
      verdict: "possible",
      confidence: negativeIssues.length === 0 ? 0.85 : 0.75,
      reasoning: `${recentCode.length} recent implementations, few/no blocker signals. Looks doable via the standard path.`,
    };
  }
  // Weak prior art (1-2 impls) + any blocker => needs a workaround.
  if (codeHits.length >= 1 && negativeIssues.length >= 1) {
    return {
      verdict: "conditional",
      confidence: 0.6,
      reasoning: `Implementations exist, but issues note constraints (${negativeIssues.length}). A workaround may be needed.`,
    };
  }
  // Some prior art, no blockers seen.
  if (codeHits.length >= 1) {
    return {
      verdict: "possible",
      confidence: 0.6,
      reasoning: `${codeHits.length} implementation(s) found, no blocker signals. Likely doable.`,
    };
  }
  if (codeHits.length === 0 && negativeIssues.length >= 2) {
    return {
      verdict: "unlikely",
      confidence: 0.55,
      reasoning: `No implementations found and multiple blocker signals (${negativeIssues.length}). Hard via the standard path.`,
    };
  }
  // No GitHub code, but Stack Overflow answers discuss it — weaker prior art.
  if (answeredSO.length >= 2 && negativeIssues.length === 0) {
    return {
      verdict: "possible",
      confidence: 0.5,
      reasoning: `No GitHub implementation, but ${answeredSO.length} answered Stack Overflow questions exist, no blocker signals.`,
    };
  }
  if (answeredSO.length + hnHits.length >= 1 && negativeIssues.length >= 1) {
    return {
      verdict: "conditional",
      confidence: 0.45,
      reasoning: `Community discussion exists but with constraint signals (${negativeIssues.length}). Workaround needed.`,
    };
  }
  return {
    verdict: "unknown",
    confidence: 0.3,
    reasoning: "Not enough signal. Manual check recommended.",
  };
}

/** Collect negative markers for display / LLM context. */
export function negativeMarkers(signals: Signal[]): string[] {
  const found = new Set<string>();
  for (const s of signals) {
    const text = (s.title + " " + s.snippet).toLowerCase();
    for (const n of NEGATIVE) if (text.includes(n)) found.add(n);
  }
  return [...found];
}
