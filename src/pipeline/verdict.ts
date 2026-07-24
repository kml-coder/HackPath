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
      reasoning: `최근 유사 구현 ${recentCode.length}개 존재, 차단 신호 미미. 공식 경로로 가능해 보임.`,
    };
  }
  // Weak prior art (1-2 impls) + any blocker => needs a workaround.
  if (codeHits.length >= 1 && negativeIssues.length >= 1) {
    return {
      verdict: "conditional",
      confidence: 0.6,
      reasoning: `구현 사례는 있으나 이슈에서 제약 확인(${negativeIssues.length}건). 우회가 필요할 수 있음.`,
    };
  }
  // Some prior art, no blockers seen.
  if (codeHits.length >= 1) {
    return {
      verdict: "possible",
      confidence: 0.6,
      reasoning: `구현 사례 ${codeHits.length}건 확인, 차단 신호 없음. 가능성 높음.`,
    };
  }
  if (codeHits.length === 0 && negativeIssues.length >= 2) {
    return {
      verdict: "unlikely",
      confidence: 0.55,
      reasoning: `유사 구현이 없고 불가 신호가 다수(${negativeIssues.length}건). 정석 경로로는 어려움.`,
    };
  }
  // No GitHub code, but Stack Overflow answers discuss it — weaker prior art.
  if (answeredSO.length >= 2 && negativeIssues.length === 0) {
    return {
      verdict: "possible",
      confidence: 0.5,
      reasoning: `GitHub 구현은 못 찾았으나 Stack Overflow 답변 ${answeredSO.length}건 존재, 차단 신호 없음.`,
    };
  }
  if (answeredSO.length + hnHits.length >= 1 && negativeIssues.length >= 1) {
    return {
      verdict: "conditional",
      confidence: 0.45,
      reasoning: `커뮤니티 논의는 있으나 제약 신호(${negativeIssues.length}건) 확인. 우회 필요.`,
    };
  }
  return {
    verdict: "unknown",
    confidence: 0.3,
    reasoning: "신호가 부족함. 수동 확인 권장.",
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
