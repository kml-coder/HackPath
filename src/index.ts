import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import { config } from "./config.js";
import { FeasibilityResult, Workaround } from "./types.js";
import { heuristicExtract, llmExtract } from "./pipeline/extract.js";
import { collect } from "./pipeline/collect.js";
import { decideVerdict } from "./pipeline/verdict.js";
import { llmVerdict } from "./pipeline/llm.js";
import { classifyRisk, riskNote } from "./pipeline/classify.js";
import { getCache, setCache, cacheKey, countCache } from "./cache/db.js";

const server = new McpServer({ name: "feasibility-checker", version: "0.1.0" });

const WORKAROUND_RE = /workaround|unofficial|polling|poll |bypass|mirror|scrape|scraping|header|reverse|undocumented/i;

server.tool(
  "check_feasibility",
  "설계/아키텍처가 실제로 구현 가능한지 GitHub(repo·code·issues)와 웹을 뒤져 판정하고, 정석 경로가 막혔을 때 다른 repo들이 쓴 우회법(라벨 포함)을 반환한다. 코딩을 시작하기 전에 호출할 것.",
  {
    description: z
      .string()
      .min(3)
      .describe("하려는 설계를 한 문장으로. 예: 'Notion API로 블록 실시간 구독'"),
    refresh: z
      .boolean()
      .optional()
      .describe("true면 캐시 무시하고 새로 검색"),
  },
  async ({ description, refresh }) => {
    const key = cacheKey(description);

    if (!refresh) {
      const cached = getCache(key);
      if (cached) return text(render(cached));
    }

    // Only use sampling when the host actually declared the capability —
    // otherwise createMessage would hang until the 20s timeout on every call.
    const hostSampling = !!server.server.getClientCapabilities()?.sampling;
    const useLlm = !config.disableLlm && hostSampling;

    const q = useLlm
      ? await llmExtract(server.server, description)
      : heuristicExtract(description);
    const signals = await collect(q);

    // P3: LLM verdict via host sampling; falls back to rules automatically.
    const decision = useLlm
      ? await (async () => {
          const before = decideVerdict(signals);
          const d = await llmVerdict(server.server, description, signals);
          const usedLlm = d.reasoning !== before.reasoning || d.verdict !== before.verdict;
          return { ...d, _llm: usedLlm };
        })()
      : { ...decideVerdict(signals), _llm: false };

    const workarounds: Workaround[] = signals
      .filter((s) => WORKAROUND_RE.test(s.title + " " + s.snippet))
      .slice(0, 8)
      .map((s) => {
        const label = classifyRisk(s.title + " " + s.snippet);
        return { summary: s.title, url: s.url, label, note: riskNote(label) };
      });

    const result: FeasibilityResult = {
      query: description,
      verdict: decision.verdict,
      confidence: decision.confidence,
      reasoning: decision.reasoning,
      signals,
      workarounds,
      usedLlm: (decision as any)._llm ?? false,
    };

    setCache(key, result);
    return text(render(result));
  }
);

// Small resource so users can see how big the dataset has grown.
server.resource("feasibility-cache-stats", "feasibility://stats", async () => {
  const { total, seeded } = countCache();
  return {
    contents: [
      {
        uri: "feasibility://stats",
        mimeType: "text/plain",
        text: `cache entries: ${total} (seeded: ${seeded}, learned: ${total - seeded})`,
      },
    ],
  };
});

function text(t: string) {
  return { content: [{ type: "text" as const, text: t }] };
}

function render(r: FeasibilityResult): string {
  const emoji = { possible: "✅", conditional: "⚠️", unlikely: "🔴", unknown: "❓" }[r.verdict];
  const labelEmoji = { legal: "✅", tos_violation: "⚠️", legal_risk: "🔴" };

  let out = `${emoji} 판정: ${r.verdict} (신뢰도 ${(r.confidence * 100).toFixed(0)}%)\n\n${r.reasoning}\n`;
  out += `\n[판정 방식: ${r.usedLlm ? "LLM(호스트 sampling)" : "규칙 기반"}]`;
  if (r.cachedAt) out += ` [캐시: ${r.cachedAt.slice(0, 10)}]`;
  out += "\n";

  if (r.workarounds.length) {
    out += `\n우회법 (판단은 사용자 몫):\n`;
    for (const w of r.workarounds) {
      out += `- ${labelEmoji[w.label]} ${w.summary}\n  ${w.url}\n`;
      if (w.note) out += `  ⚠ ${w.note}\n`;
    }
  }

  if (r.signals.length) {
    // These are POINTERS/HINTS, not full analysis — the host agent follows the
    // links to see exactly how each repo/thread did it.
    out += `\n이런 데서 이렇게 하더라 (링크 따라가서 확인, ${r.signals.length}건 중 상위 8):\n`;
    for (const s of r.signals.slice(0, 8)) {
      const stars = s.repoStars != null ? ` ⭐${s.repoStars}` : "";
      const hint = s.snippet ? ` — ${s.snippet.slice(0, 90)}` : "";
      out += `- [${s.source}]${stars} ${s.title}${hint}\n  ${s.url}\n`;
    }
    out += `\n힌트만 제공함. 실제 구현은 위 링크를 열어 확인할 것.\n`;
  } else {
    out += `\n(근거 신호를 찾지 못함 - 수동 확인 권장)\n`;
  }
  return out;
}

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("[feasibility] MCP server ready.");
