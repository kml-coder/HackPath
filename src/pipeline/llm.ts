// P3: LLM verdict via MCP sampling.
// Falls back to the rule-based verdict if the host does not support sampling.

import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { Signal, Verdict } from "../types.js";
import { VerdictDecision, decideVerdict, negativeMarkers } from "./verdict.js";
import { sampleText, parseJsonObject } from "../sampling.js";

const VALID: Verdict[] = ["possible", "conditional", "unlikely", "unknown"];

function buildPrompt(query: string, signals: Signal[]): string {
  const lines = signals
    .slice(0, 12)
    .map((s) => `- [${s.source}] ${s.title} :: ${s.snippet.slice(0, 160)}`);
  const negs = negativeMarkers(signals);
  return [
    `You judge whether a software design is implementable, based ONLY on the evidence below.`,
    `Design: "${query}"`,
    ``,
    `Evidence (GitHub repos/issues + web):`,
    lines.length ? lines.join("\n") : "(no evidence found)",
    ``,
    negs.length ? `Negative markers seen: ${negs.join(", ")}` : `No explicit negative markers.`,
    ``,
    `Reply with STRICT JSON only, no prose:`,
    `{"verdict":"possible|conditional|unlikely|unknown","confidence":0.0-1.0,"reasoning":"one sentence in Korean"}`,
    `Rules: many recent implementations + no blockers => possible. Implementations exist but blockers/workarounds noted => conditional. No implementations + multiple blockers => unlikely. Thin evidence => unknown.`,
  ].join("\n");
}

export async function llmVerdict(
  server: Server,
  query: string,
  signals: Signal[]
): Promise<VerdictDecision> {
  const fallback = decideVerdict(signals);

  const text = await sampleText(server, buildPrompt(query, signals), 300);
  if (!text) return fallback;

  const parsed = parseJsonObject(text);
  if (!parsed) return fallback;

  const verdict = VALID.includes(parsed.verdict) ? parsed.verdict : fallback.verdict;
  const confidence =
    typeof parsed.confidence === "number"
      ? Math.max(0, Math.min(1, parsed.confidence))
      : fallback.confidence;
  const reasoning =
    typeof parsed.reasoning === "string" && parsed.reasoning.trim()
      ? parsed.reasoning.trim()
      : fallback.reasoning;

  return { verdict, confidence, reasoning };
}
