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
import { repoCiStatus } from "./sources/github.js";
import { requestDeviceCode, pollForToken, openBrowser } from "./githubAuth.js";
import { saveToken } from "./auth.js";
import { repoLiveness, livenessBadge, brokenWarnings, hasLiveImplementation, recentUsageSignal } from "./pipeline/liveness.js";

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

    // Zero-run liveness enrichment: check GitHub Actions CI on the top repos.
    await enrichCi(signals);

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

// GitHub login via device flow — browser opens with the code pre-filled,
// user just clicks "Authorize". No terminal, no token paste, no registration.
server.tool(
  "github_login",
  "GitHub OAuth 로그인(device flow). 브라우저가 코드 미리 채워진 채로 열리고 사용자가 Authorize만 누르면 됨. 검색 rate limit이 10/분 → 5000/시간으로 올라간다. /feasibility-auth 로 호출.",
  {},
  async () => {
    const clientId = config.githubClientId;
    if (!clientId) {
      return text("OAuth App client id 미설정. GITHUB_CLIENT_ID 필요.");
    }
    try {
      const dc = await requestDeviceCode(clientId);
      const authUrl = dc.verification_uri_complete || dc.verification_uri;
      openBrowser(authUrl);
      const token = await pollForToken(clientId, dc.device_code, dc.interval, 100_000);
      if (token) {
        saveToken(token);
        return text(
          `✅ GitHub 로그인 완료. 이제 인증된 검색 (5000/시간).\n` +
            `다음 check_feasibility 부터 바로 적용됨.`
        );
      }
      return text(
        `⏳ 아직 승인 안 됨. 브라우저에서 코드 ${dc.user_code} 로 Authorize 누른 뒤 /feasibility-auth 다시 실행.\n` +
          `URL: ${dc.verification_uri}`
      );
    } catch (e: any) {
      return text(`로그인 실패: ${e?.message ?? e}`);
    }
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

// Enrich the top few live repos with their latest CI result — objective
// "works today?" proof without cloning/running. Bounded to 3 to spare rate limit.
async function enrichCi(signals: FeasibilityResult["signals"]): Promise<void> {
  const top = signals
    .filter((s) => s.source === "github_repo" && repoLiveness(s) !== "dead")
    .sort((a, b) => (b.repoStars ?? 0) - (a.repoStars ?? 0))
    .slice(0, 3);
  await Promise.allSettled(
    top.map(async (s) => {
      const { ciStatus, ciDate } = await repoCiStatus(s.title);
      s.ciStatus = ciStatus;
      s.ciDate = ciDate;
    })
  );
}

// Source display metadata (last30days-style: emoji + label per source).
const SOURCE_META: Record<string, { emoji: string; label: string; rank: number }> = {
  github_repo: { emoji: "🐙", label: "GitHub repo", rank: 0 },
  github_issue: { emoji: "🐙", label: "GitHub issue", rank: 2 },
  stackoverflow: { emoji: "📚", label: "StackOverflow", rank: 1 },
  hackernews: { emoji: "🟡", label: "HackerNews", rank: 3 },
  youtube: { emoji: "▶️", label: "YouTube", rank: 4 },
  web: { emoji: "🌐", label: "Web", rank: 5 },
};

// rerank: LIVE proven prior art first — active repos, high stars, answered SO.
// Dead/archived repos sink so a working alternative rises to the top.
function rerank(signals: FeasibilityResult["signals"]): FeasibilityResult["signals"] {
  return [...signals].sort((a, b) => {
    const score = (s: (typeof signals)[number]) => {
      let v = 100 - (SOURCE_META[s.source]?.rank ?? 9) * 10;
      const live = repoLiveness(s);
      if (live === "active") v += 40;
      else if (live === "dead") v -= 40;
      else if (live === "stale") v -= 10;
      if (s.repoStars) v += Math.min(50, Math.log10(s.repoStars + 1) * 15);
      if ((s.markers ?? []).includes("answered")) v += 12;
      return v;
    };
    return score(b) - score(a);
  });
}

function render(r: FeasibilityResult): string {
  const emoji = { possible: "✅", conditional: "⚠️", unlikely: "🔴", unknown: "❓" }[r.verdict];
  const labelEmoji = { legal: "✅", tos_violation: "⚠️", legal_risk: "🔴" };

  // ── INPUT/PROCESS header (mirrors last30days: topic + how it was judged) ──
  let out = `🔎 feasibility · "${r.query}"\n\n`;
  out += `${emoji} 판정: ${r.verdict} (신뢰도 ${(r.confidence * 100).toFixed(0)}%)\n\n${r.reasoning}\n`;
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

  // The honest "does the workaround still run?" signal: most recent DATED human
  // report. For bypasses this beats CI — CI mocks the target and can't see a block.
  const usage = recentUsageSignal(r.signals);
  if (usage) {
    const when = usage.date ? usage.date.slice(0, 7) : "날짜미상";
    const verd = usage.verdict === "works" ? "🟢 아직 작동" : "🔴 깨짐 보고";
    out += `\n🕒 최근 실사용 신호: ${verd} (${when})\n  ${usage.url}\n`;
  }

  // Method-level broken signals (all dated reports, not just the latest).
  const broken = brokenWarnings(r.signals);
  if (broken.length) {
    out += `\n⚠️ 작동 경고 (이 방법이 지금은 안 될 수 있음):\n`;
    for (const s of broken.slice(0, 3)) {
      out += `- ${s.title}\n  ${s.url}\n`;
    }
  }

  const ranked = rerank(r.signals);
  const repoRanked = ranked.filter((s) => s.source === "github_repo");
  const topLive = repoRanked.length ? repoLiveness(repoRanked[0]) : "unknown";
  if (repoRanked.length && topLive !== "active" && hasLiveImplementation(r.signals)) {
    out += `\n⚠️ 최상위 방법이 최근 활동 없음(${livenessBadge(topLive)}) - 아래 🟢활성 대안을 우선 확인.\n`;
  }

  if (ranked.length) {
    // POINTERS/HINTS, not full analysis — the host agent follows the links.
    out += `\n이런 데서 이렇게 하더라 (링크 따라가서 확인, ${ranked.length}건 중 상위 8):\n`;
    for (const s of ranked.slice(0, 8)) {
      const meta = SOURCE_META[s.source] ?? { emoji: "•", label: s.source };
      const stars = s.repoStars != null ? ` ⭐${s.repoStars}` : "";
      const live = s.source === "github_repo" ? ` ${livenessBadge(repoLiveness(s))}` : "";
      // CI reflects the repo's CODE, not whether a bypass beats its live target.
      const ci =
        s.ciStatus === "success" ? " 코드CI✅" : s.ciStatus === "failure" ? " 코드CI❌" : "";
      const hint = s.snippet ? ` — ${s.snippet.slice(0, 80)}` : "";
      out += `- ${meta.emoji} [${meta.label}]${stars}${live}${ci} ${s.title}${hint}\n  ${s.url}\n`;
    }
    out += `\n힌트만 제공함. 🟢활성 우선, 실제 구현은 링크 열어 확인. 🔴방치는 안 될 확률 높음.\n`;
  } else {
    out += `\n(근거 신호를 찾지 못함 - 수동 확인 권장)\n`;
  }

  // ── OUTPUT footer (last30days emoji-tree: per-source counts) ──
  out += "\n" + emojiFooter(r.signals);
  return out;
}

function emojiFooter(signals: FeasibilityResult["signals"]): string {
  const counts = new Map<string, number>();
  for (const s of signals) counts.set(s.source, (counts.get(s.source) ?? 0) + 1);
  const rows = [...counts.entries()]
    .filter(([, n]) => n > 0)
    .sort((a, b) => (SOURCE_META[a[0]]?.rank ?? 9) - (SOURCE_META[b[0]]?.rank ?? 9))
    .map(([src, n]) => {
      const m = SOURCE_META[src] ?? { emoji: "•", label: src };
      return `${m.emoji} ${m.label}: ${n}`;
    });
  if (!rows.length) return "";
  const tree = rows.map((line, i) => `${i === rows.length - 1 ? "└─" : "├─"} ${line}`);
  return ["---", "✅ 모든 소스 검색 완료!", ...tree, "---"].join("\n");
}

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("[feasibility] MCP server ready.");
