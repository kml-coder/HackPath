import { ExtractedQuery } from "../types.js";

const STOP = new Set([
  "i", "want", "to", "the", "a", "an", "with", "for", "how", "can", "do",
  "my", "is", "it", "possible", "would", "like", "using", "use", "in", "on",
  "and", "or", "of", "that", "this", "be", "able", "build", "make", "get",
]);

/**
 * Cheap heuristic extraction for v1. Good enough to feed search.
 * P3 can swap this for an LLM pass.
 */
export function extract(raw: string): ExtractedQuery {
  const words = raw
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  const keywords = words.filter((w) => !STOP.has(w) && w.length > 2);

  // Consecutive Capitalized words in the ORIGINAL string = entity candidates.
  const entities = [
    ...raw.matchAll(/\b([A-Z][a-zA-Z0-9]+(?:\s[A-Z][a-zA-Z0-9]+)*)\b/g),
  ].map((m) => m[1].trim());

  const capability = keywords.slice(-4).join(" ");

  return {
    raw,
    keywords: [...new Set(keywords)],
    entities: [...new Set(entities)],
    capability,
  };
}
