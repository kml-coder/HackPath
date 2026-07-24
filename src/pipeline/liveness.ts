import { Signal, Liveness } from "../types.js";

const MONTH = 1000 * 60 * 60 * 24 * 30;

// "This method is broken NOW" signals — the whole point of a feasibility check on
// unofficial APIs. If these show up, the approach may no longer work.
const BROKEN_MARKERS = [
  "no longer works", "stopped working", "not working anymore", "all requests failing",
  "requests are failing", "broke", "broken", "returns 403", "returns 429", "rate limited",
  "api changed", "dead", "abandoned", "unmaintained", "no longer maintained",
];

/** Classify a repo's liveness from archived flag + last push recency. */
export function repoLiveness(s: Signal): Liveness {
  if (s.source !== "github_repo") return "unknown";
  if (s.archived) return "dead";
  if (!s.updatedAt) return "unknown";
  const age = Date.now() - Date.parse(s.updatedAt);
  if (age < 12 * MONTH) return "active";
  if (age < 30 * MONTH) return "stale";
  return "dead";
}

export function livenessBadge(l: Liveness): string {
  return { active: "🟢활성", stale: "🟡오래됨", dead: "🔴방치", unknown: "⚪미상" }[l];
}

/** Scan all signals for "this no longer works" phrases (method-level warnings). */
export function brokenWarnings(signals: Signal[]): Signal[] {
  return signals.filter((s) =>
    BROKEN_MARKERS.some((m) => (s.title + " " + s.snippet).toLowerCase().includes(m))
  );
}

/** Is there at least one live (active) implementation? */
export function hasLiveImplementation(signals: Signal[]): boolean {
  return signals.some((s) => repoLiveness(s) === "active");
}
