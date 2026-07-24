// P2 dataset seed: preload known feasibility facts + workarounds.
// Run with: npm run seed
// These are common, well-known cases so the tool answers instantly without a live search.

import { FeasibilityResult } from "../types.js";
import { setCache, cacheKey, countCache } from "./db.js";

type Seed = Omit<FeasibilityResult, "cachedAt">;

const SEEDS: Seed[] = [
  {
    query: "notion api realtime subscribe to block changes",
    verdict: "conditional",
    confidence: 0.75,
    reasoning:
      "Notion 공식 API에는 실시간 webhook/subscribe가 없음. 폴링으로 우회하는 사례가 다수.",
    usedLlm: false,
    signals: [],
    workarounds: [
      {
        summary: "폴링: 주기적으로 blocks.children.list 조회 후 diff",
        url: "https://developers.notion.com/reference/get-block-children",
        label: "legal",
      },
    ],
  },
  {
    query: "reddit api free access after 2023 pricing indie",
    verdict: "conditional",
    confidence: 0.7,
    reasoning:
      "Reddit 공식 API가 유료화/제한됨. 공개 데이터는 .json 엔드포인트나 Redlib 미러로 접근하는 우회가 흔함.",
    usedLlm: false,
    signals: [],
    workarounds: [
      {
        summary: "공개 서브레딧 .json 엔드포인트 (예: /r/x/top.json)",
        url: "https://www.reddit.com/dev/api",
        label: "legal",
      },
      {
        summary: "Redlib 미러로 공식 API 형태 응답 재구성",
        url: "https://github.com/redlib-org/redlib",
        label: "tos_violation",
        note: "대상 ToS가 금지할 수 있음 - 계정 밴 리스크 (민사 계약 위반, 형사 아님)",
      },
    ],
  },
  {
    query: "instagram private api unofficial access posts",
    verdict: "conditional",
    confidence: 0.6,
    reasoning:
      "공식 Graph API는 비즈니스/크리에이터 계정 위주. 비공식 모바일 엔드포인트를 리버싱해 쓰는 사례가 있으나 밴/차단 리스크.",
    usedLlm: false,
    signals: [],
    workarounds: [
      {
        summary: "공개 프로필 웹 스크래핑 (User-Agent 헤더 + 공개 데이터)",
        url: "https://github.com/topics/instagram-scraper",
        label: "tos_violation",
        note: "대상 ToS가 금지할 수 있음 - 계정 밴 리스크 (민사 계약 위반, 형사 아님)",
      },
    ],
  },
  {
    query: "youtube transcript captions download programmatically",
    verdict: "possible",
    confidence: 0.85,
    reasoning: "yt-dlp 등으로 공개 영상 자막 추출이 널리 사용됨. 공개 데이터.",
    usedLlm: false,
    signals: [],
    workarounds: [
      {
        summary: "yt-dlp로 자막 트랙 추출",
        url: "https://github.com/yt-dlp/yt-dlp",
        label: "legal",
      },
    ],
  },
  {
    query: "bypass website scraping block cloudflare headers",
    verdict: "conditional",
    confidence: 0.6,
    reasoning:
      "정상 브라우저 헤더(User-Agent, Accept 등) 세팅으로 기본 차단을 넘는 것은 합법. 강한 봇 방어는 헤드리스 브라우저 필요.",
    usedLlm: false,
    signals: [],
    workarounds: [
      {
        summary: "브라우저 헤더 세팅 + 요청 간 딜레이",
        url: "https://github.com/topics/web-scraping",
        label: "legal",
      },
      {
        summary: "헤드리스 브라우저(Playwright)로 실제 렌더링",
        url: "https://github.com/microsoft/playwright",
        label: "legal",
      },
    ],
  },
];

let n = 0;
for (const s of SEEDS) {
  setCache(cacheKey(s.query), { ...s }, true);
  n++;
}
const { total, seeded } = countCache();
console.error(`[seed] wrote ${n} seeds. cache now: ${total} total, ${seeded} seeded.`);
