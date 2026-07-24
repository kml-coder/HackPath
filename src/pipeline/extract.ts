import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { ExtractedQuery } from "../types.js";
import { sampleText, parseJsonObject } from "../sampling.js";

const STOP = new Set([
  "i", "want", "to", "the", "a", "an", "with", "for", "how", "can", "do",
  "my", "is", "it", "possible", "would", "like", "using", "use", "in", "on",
  "and", "or", "of", "that", "this", "be", "able", "build", "make", "get",
]);

/** Cheap heuristic extraction. Sync. Fallback when LLM sampling is unavailable. */
export function heuristicExtract(raw: string): ExtractedQuery {
  const words = raw
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  const keywords = words.filter((w) => !STOP.has(w) && w.length > 2);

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

const EXTRACT_PROMPT = (raw: string) =>
  [
    `Extract search-ready structure from a software design request.`,
    `Request: "${raw}"`,
    ``,
    `Return STRICT JSON only, no prose:`,
    `{`,
    `  "entities": ["exact product/service/API names, e.g. \\"Notion API\\", \\"Stripe\\""],`,
    `  "keywords": ["3-6 lowercase search terms, no stopwords"],`,
    `  "capability": "the concrete thing to do, 2-5 words, e.g. \\"realtime block subscription\\""`,
    `}`,
    `Rules: entities are proper nouns only (may be empty). keywords are what you'd type into GitHub search. capability is the action/feature, not the product.`,
  ].join("\n");

/**
 * LLM-backed extraction via host sampling. Falls back to the heuristic
 * when sampling is unavailable, times out, or returns unusable JSON.
 */
export async function llmExtract(server: Server, raw: string): Promise<ExtractedQuery> {
  const fallback = heuristicExtract(raw);

  const text = await sampleText(server, EXTRACT_PROMPT(raw), 250);
  if (!text) return fallback;

  const parsed = parseJsonObject(text);
  if (!parsed) return fallback;

  const entities = normStrArray(parsed.entities);
  const keywords = normStrArray(parsed.keywords).map((k) => k.toLowerCase());
  const capability =
    typeof parsed.capability === "string" && parsed.capability.trim()
      ? parsed.capability.trim()
      : fallback.capability;

  // Guard against an empty/garbage extraction — keep the heuristic's coverage.
  if (keywords.length === 0 && entities.length === 0) return fallback;

  return {
    raw,
    keywords: keywords.length ? [...new Set(keywords)] : fallback.keywords,
    entities: [...new Set(entities)],
    capability,
  };
}

function normStrArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim());
}
