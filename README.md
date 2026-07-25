# HackPath

**Before you build it, know if it's actually possible — and how people who hit the same wall got around it.**

Claude Code and other AI agents know the official, documented path. They don't know the unofficial API, the header trick, the polling workaround, the reverse-engineered endpoint — the stuff that isn't in the docs and lives scattered across GitHub issues, Stack Overflow answers, and Hacker News threads. HackPath finds it, tells you if it still works, and hands you the links.

**Install (Claude Code):**
```
/plugin marketplace add kml-coder/HackPath
/plugin install hackpath@hackpath
```

Zero config. Works immediately with no login (GitHub/SO/HN at 10 searches/min). One optional browser click unlocks 5000/hour — no token paste. Then:

```
/hackpath <the thing you want to build, in one sentence>
```

---

## When you'd reach for it

**Before you commit to an approach.** `/hackpath subscribe to Notion API block changes in realtime` — Notion has no official realtime. Verdict: conditional. It hands you the polling workaround everyone actually uses, plus a live GitHub issue from last month confirming it still works. You just saved a day of building against an API that can't do what you assumed.

**When the official API is paywalled or gone.** `/hackpath reddit api free access after 2023 pricing` — the official API got expensive. HackPath surfaces the public `.json` endpoints (✅ legal) and the Redlib mirror (⚠️ ToS, ban risk noted). It doesn't refuse them — it labels the risk and lets you decide.

**When you need a workaround Claude won't suggest.** `/hackpath use Google Lens reverse image search for free` — no official free API. It finds the reverse-engineered libraries other developers ship, ranks the 🟢active ones with passing CI to the top, and buries the 🔴dead ones. "Someone already solved this" — here's who, and whether their solution still runs.

**To sanity-check "is this even doable."** `/hackpath scrape a site behind Cloudflare` — verdict + the actual techniques (browser headers → legal; headless browser for hard cases), each with a risk label and links to real implementations.

---

## What you get back

```
🔎 feasibility · "subscribe to Notion API block changes in realtime"

⚠️ verdict: conditional (confidence 72%)
No official realtime; polling / webhook-bridge workarounds are common.

🕒 Latest real-world signal: 🟢 still works (2026-06)
  https://github.com/.../issues/441

Workarounds (your call to use them):
- ✅ Polling: periodically call blocks.children.list and diff
  https://developers.notion.com/reference/get-block-children

How others did it (follow the links):
- 🐙 [GitHub repo] ⭐1200 🟢active codeCI✅ someone/notion-sync — ...
- 📚 [StackOverflow] Notion realtime webhook? [answered, score 45]
- 🟡 [HackerNews] Show HN: Notion change feed via polling

Hints only. Prefer 🟢active; 🔴dead is likely to fail.

---
✅ All sources searched!
├─ 🐙 GitHub repo: 7
├─ 📚 StackOverflow: 4
└─ 🟡 HackerNews: 6
---
```

- **A verdict** — ✅ possible / ⚠️ conditional / 🔴 unlikely / ❓ unknown.
- **Workarounds** when the standard path is blocked, each labeled ✅ legal / ⚠️ ToS-violation / 🔴 legal-risk. Never refused — labeled, so you decide.
- **"Does it still work?"** — a dated human report ("still works" / "broke last week"), repo liveness (🟢active/🔴dead), CI status, and broken-warnings from issues.
- **Links, not code.** HackPath gives hints and pointers; the host Claude follows the links to see the real implementation. It never clones, installs, or runs anyone's code.

---

## Why it exists

I kept asking Claude "can I do X?" and getting "there's no official API for that" — when there obviously was a way, because I'd later find three GitHub repos doing exactly it. The agent only knows the sanctioned path. The community knows the workarounds, but that knowledge is buried in issue comments and old Stack Overflow answers, and half of it is broken by the time you find it.

So HackPath does two things an agent can't do alone: it searches where the workarounds actually live, and it checks whether they still work today — before you waste time building on a dead one.

---

## Optional: faster search

No login works fine (10 searches/min, cached). To go to 5000/hour:

```
/hackpath-auth
```

The browser opens with the code pre-filled — you just click **Authorize**. No token paste, no OAuth app to register (it works like the `gh` CLI). Or drop a `GITHUB_TOKEN` in `.env` if you prefer.

---

## How it works (for the curious)

<details>
<summary>Pipeline, sources, liveness signals, config, security</summary>

### Pipeline
```
design sentence
   ▼ extract     entities/keywords/intent via LLM (host sampling) or heuristic
   ▼ collect     parallel fanout across sources → dedupe → relevance filter
   ▼ enrich      attach CI status to top repos (run-free liveness check)
   ▼ verdict     LLM judgment (host sampling, no API key) or rules fallback
   ▼ render      verdict + real-world signal + workarounds + ranked hints + source tree
```

### Sources (parallel)
| Source | Default | What |
|---|---|---|
| 🐙 GitHub repos/issues | ON | implementations + constraint/workaround mentions |
| 📚 Stack Overflow | ON | feasibility / workaround Q&A |
| 🟡 Hacker News | ON | launches & deprecation news |
| ▶️ YouTube | OFF | tutorials (`ENABLE_YOUTUBE=1`, needs yt-dlp) |
| 🌐 Web (Brave) | if key set | blogs, docs |

### Liveness signals (all run-free)
| Signal | Strength | What |
|---|---|---|
| 🕒 Latest real-world signal | strong | dated human "works/broke" report |
| 🟢active / 🟡stale / 🔴dead | medium | repo last-push + archived flag |
| codeCI✅/❌ | weak | GitHub Actions result (code-level, not bypass-level) |
| ⚠️ broken warnings | medium | "no longer works / deprecated / all requests failing" |

Honest limitation: these are indirect proxies for "probably works," not proof. Real confirmation means opening the links.

### Config (`.env`, all optional)
```
GITHUB_CLIENT_ID=   # OAuth App client id (built-in default, not a secret)
GITHUB_TOKEN=       # PAT fallback
BRAVE_API_KEY=      # web search source
ENABLE_YOUTUBE=     # "1" = YouTube source (needs yt-dlp)
DISABLE_LLM=        # "1" = rules-only
CACHE_DB=           # cache path (default ~/.hackpath/cache.json)
```

### Security & permissions
- Read-only. Reads public data (GitHub/Stack Exchange/HN APIs, optional Brave/yt-dlp). Never writes to any platform.
- Never clones/installs/runs anyone's code — links + hints only.
- Never executes a workaround; presents them as labeled information.
- Tokens/keys never written to output, logs, or cache. OAuth token stored locally at `~/.hackpath/token.json` (mode 0600).
- Workaround boundary: `legal` as-is; `tos_violation` gets a ban-risk note; `legal_risk` (auth bypass/DRM/private data) gets a CFAA/DMCA note. Nothing refused; the decision to act is the user's.

### Manual install (dev)
```bash
git clone https://github.com/kml-coder/HackPath.git hackpath
cd hackpath
npm install    # pure JS, no native compilation
npm run build
```
Requires Node 20+.

</details>

---

## Status

Multi-source parallel search · LLM verdict + rule fallback · run-free liveness check · workaround labels · OAuth device-flow login · self-growing JSON cache.

Roadmap: direct endpoint ping (verify an unofficial API is actually alive) · npm/PyPI registry liveness · user "worked / didn't work" feedback loop.

## License

MIT
