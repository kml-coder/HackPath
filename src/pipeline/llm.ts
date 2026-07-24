// P3: LLM verdict via MCP sampling.
// The MCP server asks the HOST (Claude Code) to run a completion — no API key needed.
// Falls back to the rule-based verdict if the host does not support sampling.

import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { Signal, Verdict } from "../types.js";
import { VerdictDecision, decideVerdict, negativeMarkers } from "./verdict.js";

const VALID: Verdict[] = ["possible", "conditional", "unlikely", "unknown"];

function buildPrompt(query: string, signals: Signal[]): string {
  const lines = signals.slice(0, 12).map((s) => `- [${s.source}] ${s.title} :: ${s.snippet.slice(0, 160)}`);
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
  try {
    // Hosts that don't support sampling may never reply — cap the wait and fall back.
    const timeout = new Promise<never>((_, rej) =>
      setTimeout(() => rej(new Error("sampling timeout")), 20_000)
    );
    const resp = await Promise.race([
      server.createMessage({
        messages: [
          { role: "user", content: { type: "text", text: buildPrompt(query, signals) } },
        ],
        maxTokens: 300,
        // Hint the host we want cheap/fast judgment.
        modelPreferences: { intelligencePriority: 0.4, speedPriority: 0.8 },
      }),
      timeout,
    ]);

    const text =
      resp.content?.type === "text" ? resp.content.text : "";
    const parsed = parseJson(text);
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
  } catch (e: any) {
    // Host doesn't support sampling, or user declined — degrade to rules.
    console.error("[feasibility] sampling unavailable, using rules:", e?.message ?? e);
    return fallback;
  }
}

function parseJson(text: string): any | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}
