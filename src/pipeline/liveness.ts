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
  return { active: "🟢active", stale: "🟡stale", dead: "🔴dead", unknown: "⚪unknown" }[l];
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

// For a WORKAROUND, "does it still run?" depends on the TARGET, not the repo's
// code. The most honest zero-run signal is a DATED human report: someone saying
// it works / is broken, and how recently. CI can't see this (mocks the target).
const WORKS_MARKERS = [
  "still works", "works as of", "confirmed working", "works for me",
  "working again", "works fine", "tested and works", "still functional",
];

export interface UsageSignal {
  verdict: "works" | "broken";
  date?: string;
  url: string;
  title: string;
}

/** Most recent dated human "works/broken" report across all signals. */
export function recentUsageSignal(signals: Signal[]): UsageSignal | null {
  const hits: UsageSignal[] = [];
  for (const s of signals) {
    const text = (s.title + " " + s.snippet).toLowerCase();
    const broken = BROKEN_MARKERS.some((m) => text.includes(m));
    const works = WORKS_MARKERS.some((m) => text.includes(m));
    if (!broken && !works) continue;
    // "broken" wins ties — a break report is the safer thing to surface.
    hits.push({ verdict: broken ? "broken" : "works", date: s.updatedAt, url: s.url, title: s.title });
  }
  if (!hits.length) return null;
  hits.sort((a, b) => (Date.parse(b.date ?? "0") || 0) - (Date.parse(a.date ?? "0") || 0));
  return hits[0];
}
