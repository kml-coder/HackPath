# Feasibility Checker MCP — 설계 문서 (처음부터 끝까지)

이 문서만 보고 v1을 끝까지 만들 수 있게 작성. 코드 스켈레톤 포함. 채워야 할 곳은 `// TODO` 표시.

---

## 0. 목표 & 비목표

**목표**
- 설계 설명(자연어) 입력 → 실현 가능성 판정 + 근거 + 우회법 반환하는 MCP 툴 1개
- Claude Code가 코딩 시작 전에 호출

**비목표 (v1에서 안 함)**
- 완벽한 판정 AI (v1은 규칙 기반)
- 코드 자동 생성 (판정만, 구현은 Claude Code가)
- 실행/샌드박스 검증 (신호 수집만)

---

## 1. 아키텍처 개요

```
Claude Code
    │  MCP (stdio)
    ▼
┌─────────────────────────────────────────┐
│  Feasibility MCP Server (TypeScript)     │
│                                          │
│  tool: check_feasibility(description)    │
│         │                                │
│         ▼                                │
│  1. extract()   키워드·엔티티 추출        │
│         │                                │
│         ▼                                │
│  2. cache.get() 캐시 히트?  ──yes──▶ 반환 │
│         │ no                             │
│         ▼                                │
│  3. collect()   신호 병렬 수집           │
│     ├─ github.searchCode()               │
│     ├─ github.searchIssues()             │
│     └─ web.search()                      │
│         │                                │
│         ▼                                │
│  4. classify() 우회법 라벨링              │
│         │                                │
│         ▼                                │
│  5. verdict()   규칙 기반 판정            │
│         │                                │
│         ▼                                │
│  6. cache.set() 저장 후 반환             │
└─────────────────────────────────────────┘
    │              │            │
    ▼              ▼            ▼
 GitHub API    Web Search    SQLite
 (REST)        (Brave/Serper) (cache)
```

---

## 2. 기술 스택

| 부분 | 선택 | 이유 |
|---|---|---|
| 언어 | TypeScript (Node 20+) | MCP SDK 예제 최다 |
| MCP | `@modelcontextprotocol/sdk` | 표준 |
| 검색 | GitHub REST API + Brave Search API | 토큰만 있으면 무료/저가 |
| 캐시 | `better-sqlite3` | 로컬 파일 DB, 동기 API 간단 |
| 검증 | `zod` | 입력 스키마 |
| HTTP | 내장 `fetch` (Node 20+) | 의존성 최소 |
| 테스트 | `vitest` | 빠름 |
| 빌드 | `tsup` or `tsc` | 단순 |

---

## 3. 파일 구조

```
feasibility-checker-mcp/
├── package.json
├── tsconfig.json
├── .env.example
├── .gitignore
├── README.md
├── docs/
│   └── DESIGN.md            ← 이 문서
├── src/
│   ├── index.ts             ← MCP 서버 진입점, 툴 등록
│   ├── types.ts             ← 공용 타입
│   ├── config.ts            ← env 로딩
│   ├── pipeline/
│   │   ├── extract.ts       ← 1. 키워드 추출
│   │   ├── collect.ts       ← 3. 신호 수집 오케스트레이션
│   │   ├── classify.ts      ← 4. 우회법 라벨링
│   │   └── verdict.ts       ← 5. 판정 규칙
│   ├── sources/
│   │   ├── github.ts        ← GitHub 검색
│   │   └── web.ts           ← 웹 검색
│   └── cache/
│       └── db.ts            ← SQLite 캐시
└── test/
    ├── verdict.test.ts
    └── classify.test.ts
```

---

## 4. 공용 타입 (`src/types.ts`)

```ts
export type RiskLabel = "legal" | "tos_violation" | "legal_risk";

export type Verdict = "possible" | "conditional" | "unlikely" | "unknown";

export interface Signal {
  source: "github_code" | "github_issue" | "web";
  title: string;
  url: string;
  snippet: string;
  // github용
  repoStars?: number;
  updatedAt?: string;   // ISO
  // 이슈 텍스트에서 감지된 신호어
  markers?: string[];   // ["no webhook", "workaround", "deprecated"]
}

export interface Workaround {
  summary: string;      // "폴링으로 15초마다 조회"
  url: string;          // 근거 repo/글
  label: RiskLabel;     // ✅/⚠️/🔴
  note?: string;        // "이 사이트 ToS는 자동화 금지 - 밴 리스크"
}

export interface FeasibilityResult {
  query: string;
  verdict: Verdict;
  confidence: number;         // 0..1
  reasoning: string;          // 한 문단 요약
  signals: Signal[];          // 근거
  workarounds: Workaround[];  // 우회법 (라벨 포함)
  cachedAt?: string;          // 캐시에서 왔으면 갱신일
}

export interface ExtractedQuery {
  raw: string;
  keywords: string[];         // ["notion", "api", "realtime", "block"]
  entities: string[];         // ["Notion API"] - 서비스/제품명
  capability: string;         // "realtime subscribe" - 하려는 것
}
```

---

## 5. 우회법 라벨 기준 (`src/pipeline/classify.ts`)

**규칙: 거부 안 함. 라벨만 붙임. 판단은 유저.**

| 라벨 | 트리거 (신호어) | 예 |
|---|---|---|
| `legal` ✅ | 기본값. 공개 데이터·헤더·undocumented 공개 엔드포인트 | User-Agent 스푸핑, 공개 스크래핑, Redlib 미러 |
| `tos_violation` ⚠️ | "ToS", "terms of service", "against terms", "rate limit bypass", "automation not allowed" | ToS 금지 스크래핑 |
| `legal_risk` 🔴 | "auth bypass", "login bypass", "paywall", "DRM", "private data", "credential", "session hijack" | 인증 우회, 페이월, DRM |

```ts
import { RiskLabel } from "../types";

const TOS_MARKERS = ["tos", "terms of service", "against terms",
  "rate limit bypass", "automation not allowed", "scraping prohibited"];
const RISK_MARKERS = ["auth bypass", "login bypass", "paywall", "drm",
  "private data", "credential", "session hijack", "circumvent auth"];

export function classifyRisk(text: string): RiskLabel {
  const t = text.toLowerCase();
  if (RISK_MARKERS.some(m => t.includes(m))) return "legal_risk";
  if (TOS_MARKERS.some(m => t.includes(m))) return "tos_violation";
  return "legal";
}

export function riskNote(label: RiskLabel): string | undefined {
  if (label === "tos_violation") return "대상 ToS가 이를 금지할 수 있음 - 계정 밴 리스크 (형사 아님, 민사 계약 위반)";
  if (label === "legal_risk") return "인증/DRM/비공개 데이터 접근 소지 - CFAA/DMCA 등 법적 위험. 알고 사용할 것";
  return undefined;
}
```

---

## 6. 판정 규칙 (`src/pipeline/verdict.ts`)

v1은 단순 규칙. 신호 3종(repo 수, 이슈 부정어, 웹) 조합.

```ts
import { Signal, Verdict, FeasibilityResult, Workaround } from "../types";

const NEGATIVE = ["not possible", "impossible", "no official", "no native",
  "deprecated", "removed", "not supported", "can't", "cannot", "no api"];

export function decideVerdict(signals: Signal[]): { verdict: Verdict; confidence: number; reasoning: string } {
  const codeHits = signals.filter(s => s.source === "github_code");
  const issues = signals.filter(s => s.source === "github_issue");

  const recentCode = codeHits.filter(s =>
    s.updatedAt && Date.now() - Date.parse(s.updatedAt) < 1000 * 60 * 60 * 24 * 365
  );
  const negativeIssues = issues.filter(s =>
    NEGATIVE.some(n => (s.title + s.snippet).toLowerCase().includes(n))
  );

  // 규칙
  if (recentCode.length >= 3 && negativeIssues.length === 0) {
    return { verdict: "possible", confidence: 0.8,
      reasoning: `최근 유사 구현 ${recentCode.length}개 존재, 불가 신호 없음. 공식 경로로 가능.` };
  }
  if (codeHits.length >= 1 && negativeIssues.length > 0) {
    return { verdict: "conditional", confidence: 0.6,
      reasoning: `구현은 있으나 이슈에서 제약 확인(${negativeIssues.length}건). 우회 필요.` };
  }
  if (codeHits.length === 0 && negativeIssues.length >= 2) {
    return { verdict: "unlikely", confidence: 0.55,
      reasoning: `유사 구현 없고 불가 신호 다수(${negativeIssues.length}건).` };
  }
  return { verdict: "unknown", confidence: 0.3,
    reasoning: "신호 부족. 수동 확인 권장." };
}
```

---

## 7. GitHub 소스 (`src/sources/github.ts`)

GitHub REST API. `GITHUB_TOKEN` 필요 (무료, `read:public_repo`면 충분).

```ts
import { Signal } from "../types";
import { config } from "../config";

const GH = "https://api.github.com";

async function ghFetch(path: string): Promise<any> {
  const res = await fetch(`${GH}${path}`, {
    headers: {
      "Authorization": `Bearer ${config.githubToken}`,
      "Accept": "application/vnd.github+json",
      "User-Agent": "feasibility-checker-mcp",
    },
  });
  if (res.status === 403) throw new Error("GitHub rate limit or auth fail");
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  return res.json();
}

export async function searchCode(keywords: string[]): Promise<Signal[]> {
  const q = encodeURIComponent(keywords.join(" "));
  // /search/code 는 repo 컨텍스트 필요 - 대안: /search/repositories 로 유사 프로젝트 탐색
  const data = await ghFetch(`/search/repositories?q=${q}&sort=updated&per_page=5`);
  return (data.items ?? []).map((r: any): Signal => ({
    source: "github_code",
    title: r.full_name,
    url: r.html_url,
    snippet: r.description ?? "",
    repoStars: r.stargazers_count,
    updatedAt: r.updated_at,
  }));
}

export async function searchIssues(keywords: string[]): Promise<Signal[]> {
  const q = encodeURIComponent(`${keywords.join(" ")} in:title,body`);
  const data = await ghFetch(`/search/issues?q=${q}&sort=updated&per_page=8`);
  return (data.items ?? []).map((i: any): Signal => ({
    source: "github_issue",
    title: i.title,
    url: i.html_url,
    snippet: (i.body ?? "").slice(0, 300),
    updatedAt: i.updated_at,
  }));
}
```

> 주의: `/search/code`는 인증+repo 스코프 제약이 큼. v1은 `/search/repositories`(유사 프로젝트) + `/search/issues`(제약·우회 언급)로 충분. code 검색은 Phase 2에서 추가.

---

## 8. 웹 소스 (`src/sources/web.ts`)

```ts
import { Signal } from "../types";
import { config } from "../config";

// Brave Search API 예시 (무료 티어 있음)
export async function webSearch(query: string): Promise<Signal[]> {
  if (!config.braveKey) return [];   // 없으면 스킵
  const res = await fetch(
    `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5`,
    { headers: { "X-Subscription-Token": config.braveKey, "Accept": "application/json" } }
  );
  if (!res.ok) return [];
  const data = await res.json();
  return (data.web?.results ?? []).map((r: any): Signal => ({
    source: "web",
    title: r.title,
    url: r.url,
    snippet: r.description ?? "",
  }));
}
```

---

## 9. 신호 수집 오케스트레이션 (`src/pipeline/collect.ts`)

```ts
import { ExtractedQuery, Signal } from "../types";
import { searchCode, searchIssues } from "../sources/github";
import { webSearch } from "../sources/web";

export async function collect(q: ExtractedQuery): Promise<Signal[]> {
  const results = await Promise.allSettled([
    searchCode(q.keywords),
    searchIssues([...q.entities, q.capability]),
    webSearch(`${q.entities.join(" ")} ${q.capability} possible`),
  ]);
  return results
    .filter((r): r is PromiseFulfilledResult<Signal[]> => r.status === "fulfilled")
    .flatMap(r => r.value);
}
```

---

## 10. 키워드 추출 (`src/pipeline/extract.ts`)

v1은 단순 휴리스틱. Phase 3에서 LLM로 교체 가능.

```ts
import { ExtractedQuery } from "../types";

const STOP = new Set(["i", "want", "to", "the", "a", "with", "for", "how", "can", "do", "my"]);

export function extract(raw: string): ExtractedQuery {
  const words = raw.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const keywords = words.filter(w => !STOP.has(w) && w.length > 2);
  // 대문자 시작 연속어 = 엔티티 후보 (원문에서)
  const entities = [...raw.matchAll(/\b([A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)*)\b/g)].map(m => m[1]);
  // capability = 동사+명사 근사. v1은 keywords 뒷부분 사용
  const capability = keywords.slice(-3).join(" ");
  return { raw, keywords, entities: [...new Set(entities)], capability };
}
```

---

## 11. 캐시 (`src/cache/db.ts`)

```ts
import Database from "better-sqlite3";
import { FeasibilityResult } from "../types";
import { config } from "../config";

const db = new Database(config.dbPath);
db.exec(`
  CREATE TABLE IF NOT EXISTS cache (
    key TEXT PRIMARY KEY,
    result TEXT NOT NULL,       -- JSON
    updated_at TEXT NOT NULL,
    risk_label TEXT             -- Phase 2: 필터용
  );
`);

const TTL_DAYS = 30;

export function getCache(key: string): FeasibilityResult | null {
  const row = db.prepare("SELECT result, updated_at FROM cache WHERE key = ?").get(key) as any;
  if (!row) return null;
  const age = Date.now() - Date.parse(row.updated_at);
  if (age > TTL_DAYS * 864e5) return null;      // 만료
  const r = JSON.parse(row.result) as FeasibilityResult;
  r.cachedAt = row.updated_at;
  return r;
}

export function setCache(key: string, result: FeasibilityResult): void {
  db.prepare(`INSERT OR REPLACE INTO cache (key, result, updated_at) VALUES (?, ?, ?)`)
    .run(key, JSON.stringify(result), new Date().toISOString());
}

export function cacheKey(raw: string): string {
  return raw.toLowerCase().replace(/\s+/g, " ").trim();
}
```

> Node 환경에 `Date.now()` 사용 OK (여긴 일반 Node 앱, last30days 스크립트 제약과 무관).

---

## 12. 설정 (`src/config.ts`)

```ts
import "dotenv/config";
import { homedir } from "os";
import { join } from "path";

export const config = {
  githubToken: process.env.GITHUB_TOKEN ?? "",
  braveKey: process.env.BRAVE_API_KEY ?? "",
  dbPath: process.env.CACHE_DB ?? join(homedir(), ".feasibility-mcp", "cache.db"),
};

if (!config.githubToken) console.error("[warn] GITHUB_TOKEN 없음 - GitHub 검색 제한됨");
```

`.env.example`:
```
GITHUB_TOKEN=ghp_xxx
BRAVE_API_KEY=            # 선택
CACHE_DB=                 # 선택, 기본 ~/.feasibility-mcp/cache.db
```

---

## 13. MCP 서버 진입점 (`src/index.ts`)

```ts
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import { extract } from "./pipeline/extract";
import { collect } from "./pipeline/collect";
import { decideVerdict } from "./pipeline/verdict";
import { classifyRisk, riskNote } from "./pipeline/classify";
import { getCache, setCache, cacheKey } from "./cache/db";
import { FeasibilityResult, Workaround } from "./types";

const server = new McpServer({ name: "feasibility-checker", version: "0.1.0" });

server.tool(
  "check_feasibility",
  "설계/아키텍처가 실제로 구현 가능한지 GitHub·이슈·웹을 뒤져 판정하고 우회법을 반환한다. 코딩 시작 전에 호출.",
  { description: z.string().describe("하려는 설계를 한 문장으로. 예: 'Notion API로 블록 실시간 구독'") },
  async ({ description }) => {
    const key = cacheKey(description);

    // 캐시
    const cached = getCache(key);
    if (cached) return { content: [{ type: "text", text: render(cached) }] };

    // 파이프라인
    const q = extract(description);
    const signals = await collect(q);
    const { verdict, confidence, reasoning } = decideVerdict(signals);

    // 우회법 = 이슈/웹 신호에서 라벨링
    const workarounds: Workaround[] = signals
      .filter(s => /workaround|unofficial|polling|bypass|mirror|scrape|header/i.test(s.title + s.snippet))
      .map(s => {
        const label = classifyRisk(s.title + " " + s.snippet);
        return { summary: s.title, url: s.url, label, note: riskNote(label) };
      });

    const result: FeasibilityResult = { query: description, verdict, confidence, reasoning, signals, workarounds };
    setCache(key, result);
    return { content: [{ type: "text", text: render(result) }] };
  }
);

function render(r: FeasibilityResult): string {
  const emoji = { possible: "✅", conditional: "⚠️", unlikely: "🔴", unknown: "❓" }[r.verdict];
  const labelEmoji = { legal: "✅", tos_violation: "⚠️", legal_risk: "🔴" };
  let out = `${emoji} 판정: ${r.verdict} (신뢰도 ${(r.confidence * 100).toFixed(0)}%)\n\n${r.reasoning}\n`;
  if (r.cachedAt) out += `\n(캐시: ${r.cachedAt.slice(0, 10)})\n`;
  if (r.workarounds.length) {
    out += `\n우회법:\n`;
    for (const w of r.workarounds) {
      out += `- ${labelEmoji[w.label]} ${w.summary}\n  ${w.url}\n`;
      if (w.note) out += `  ⚠ ${w.note}\n`;
    }
  }
  if (r.signals.length) {
    out += `\n근거 (${r.signals.length}건):\n`;
    for (const s of r.signals.slice(0, 6)) out += `- [${s.source}] ${s.title} — ${s.url}\n`;
  }
  return out;
}

const transport = new StdioServerTransport();
await server.connect(transport);
```

---

## 14. package.json

```json
{
  "name": "feasibility-checker-mcp",
  "version": "0.1.0",
  "type": "module",
  "bin": { "feasibility-mcp": "dist/index.js" },
  "scripts": {
    "build": "tsc",
    "dev": "npx @modelcontextprotocol/inspector tsx src/index.ts",
    "test": "vitest run"
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.0.0",
    "better-sqlite3": "^11.0.0",
    "dotenv": "^16.0.0",
    "zod": "^3.23.0"
  },
  "devDependencies": {
    "@types/better-sqlite3": "^7.6.0",
    "@types/node": "^20.0.0",
    "tsx": "^4.0.0",
    "typescript": "^5.5.0",
    "vitest": "^2.0.0"
  }
}
```

`tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022", "module": "ES2022", "moduleResolution": "bundler",
    "outDir": "dist", "rootDir": "src", "strict": true, "esModuleInterop": true,
    "skipLibCheck": true, "declaration": false
  },
  "include": ["src"]
}
```

---

## 15. 테스트 (`test/verdict.test.ts`)

```ts
import { describe, it, expect } from "vitest";
import { decideVerdict } from "../src/pipeline/verdict";
import { Signal } from "../src/types";

const now = new Date().toISOString();

describe("decideVerdict", () => {
  it("최근 구현 3개 + 부정 없음 → possible", () => {
    const s: Signal[] = Array(3).fill(0).map((_, i) => ({
      source: "github_code", title: `repo${i}`, url: "x", snippet: "", updatedAt: now,
    }));
    expect(decideVerdict(s).verdict).toBe("possible");
  });

  it("구현 있고 이슈에 impossible → conditional", () => {
    const s: Signal[] = [
      { source: "github_code", title: "r", url: "x", snippet: "", updatedAt: now },
      { source: "github_issue", title: "no native webhook", url: "x", snippet: "not possible" },
    ];
    expect(decideVerdict(s).verdict).toBe("conditional");
  });

  it("신호 없음 → unknown", () => {
    expect(decideVerdict([]).verdict).toBe("unknown");
  });
});
```

`test/classify.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { classifyRisk } from "../src/pipeline/classify";

describe("classifyRisk", () => {
  it("헤더 스푸핑 → legal", () => expect(classifyRisk("set User-Agent header to scrape public page")).toBe("legal"));
  it("ToS 금지 → tos_violation", () => expect(classifyRisk("this violates terms of service")).toBe("tos_violation"));
  it("인증 우회 → legal_risk", () => expect(classifyRisk("auth bypass to get private data")).toBe("legal_risk"));
});
```

---

## 16. 빌드 순서 (이 순서대로 하면 끝까지 됨)

1. `npm init -y` → package.json/tsconfig 위 내용으로 교체, `npm install`
2. `src/types.ts` 붙여넣기 (§4)
3. `src/config.ts` + `.env.example` (§12) → `.env`에 GITHUB_TOKEN 발급해 넣기
4. `src/sources/github.ts` (§7) → 단독 실행해 `searchIssues(["notion","webhook"])` 응답 확인
5. `src/pipeline/{extract,classify,verdict,collect}.ts` (§10,5,6,9)
6. `src/cache/db.ts` (§11)
7. `src/index.ts` (§13)
8. `npm run test` → verdict/classify 통과 확인
9. `npm run dev` → MCP Inspector에서 `check_feasibility("Notion API로 블록 실시간 구독")` 호출
10. `npm run build` → Claude Code `.mcp.json`에 붙여 실사용

**v1 완료 기준**: Claude Code에서 툴 호출 → 판정+근거+라벨 반환. 정확도 미완이어도 여기까지가 v1.

---

## 17. 이후 (Phase 2/3, v1 후로 미룸)

- **Phase 2**: 캐시에 자주 묻는 API 시드 프리로드 + `/search/code` 추가 + 라벨 필터. self-growing 데이터셋.
- **Phase 3**: `extract`/`verdict`를 LLM로 교체(신호를 Claude에 넘겨 요약 판정). 유저 "됐다/안 됐다" 피드백 → 정확도 루프. Claude Code 훅으로 자동 호출.

---

## 18. 스코프 원칙 (재확인)

- 툴은 **정보 제공자**. 우회법을 거부하지 않고 라벨만 붙임.
- `legal` 기본. `tos_violation`은 밴 리스크 고지(형사 아님). `legal_risk`(인증·DRM·비공개)만 법적 위험 고지.
- 판단은 유저. 검열 안 함.
