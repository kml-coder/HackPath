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
      "Notion's official API has no realtime webhook/subscribe. Polling is the common workaround.",
    usedLlm: false,
    signals: [],
    workarounds: [
      {
        summary: "Polling: periodically call blocks.children.list and diff",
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
      "Reddit's official API became paid/limited. Public data is commonly accessed via .json endpoints or a Redlib mirror.",
    usedLlm: false,
    signals: [],
    workarounds: [
      {
        summary: "Public subreddit .json endpoint (e.g. /r/x/top.json)",
        url: "https://www.reddit.com/dev/api",
        label: "legal",
      },
      {
        summary: "Redlib mirror to reconstruct official-API-shaped responses",
        url: "https://github.com/redlib-org/redlib",
        label: "tos_violation",
        note: "May violate the target's ToS - account-ban risk (civil breach of contract, not criminal)",
      },
    ],
  },
  {
    query: "instagram private api unofficial access posts",
    verdict: "conditional",
    confidence: 0.6,
    reasoning:
      "The official Graph API targets business/creator accounts. Some reverse-engineer unofficial mobile endpoints, but with ban/block risk.",
    usedLlm: false,
    signals: [],
    workarounds: [
      {
        summary: "Public-profile web scraping (User-Agent header + public data)",
        url: "https://github.com/topics/instagram-scraper",
        label: "tos_violation",
        note: "May violate the target's ToS - account-ban risk (civil breach of contract, not criminal)",
      },
    ],
  },
  {
    query: "youtube transcript captions download programmatically",
    verdict: "possible",
    confidence: 0.85,
    reasoning: "Extracting captions from public videos via yt-dlp etc. is widely used. Public data.",
    usedLlm: false,
    signals: [],
    workarounds: [
      {
        summary: "Extract caption tracks with yt-dlp",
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
      "Setting normal browser headers (User-Agent, Accept, ...) to pass basic blocks is legal. Strong bot defenses need a headless browser.",
    usedLlm: false,
    signals: [],
    workarounds: [
      {
        summary: "Set browser headers + delay between requests",
        url: "https://github.com/topics/web-scraping",
        label: "legal",
      },
      {
        summary: "Real rendering via a headless browser (Playwright)",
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
