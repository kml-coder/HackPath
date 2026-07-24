# HackPath

> Before you start coding, check whether a design is **actually buildable** — HackPath searches GitHub, Stack Overflow, and Hacker News in parallel, gives a verdict, and when the standard path is blocked, finds the **workarounds other people used** (and checks whether they still work today). A Claude Code plugin.
>
> When the official path is blocked, it finds the path others took — the hack path.

AI coding agents know the official, sanctioned routes well, but not the unofficial APIs, bypasses, and tricks developers actually use — that knowledge isn't in the docs, it's scattered across the community. HackPath fills that gap.

---

## What it does

```
/hackpath subscribe to Notion API block changes in realtime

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
├─ 🐙 GitHub issue: 3
└─ 🟡 HackerNews: 6
---
```

**Core philosophy:** it does not read the code and hand it to you. It gives **hints + links** only. The host Claude follows the links to see the actual implementation.

---

## The 4 verdicts

| Verdict | Meaning |
|---|---|
| ✅ possible | Multiple live implementations, no blocker signals |
| ⚠️ conditional | Doable, but needs a workaround (see the list) |
| 🔴 unlikely | Hard via the standard path |
| ❓ unknown | Not enough signal, manual check recommended |

---

## "Does it still work?" — verification without running anything

Workarounds break often. HackPath judges liveness from indirect signals, without cloning/installing/running:

| Signal | Strength | What |
|---|---|---|
| 🕒 Latest real-world signal | **strong** | A dated human report ("still works" / "broke last week") |
| 🟢active / 🟡stale / 🔴dead | medium | Repo's last push + archived flag |
| codeCI✅/❌ | weak | GitHub Actions result (repo's code, not whether a bypass beats the live target) |
| ⚠️ Broken warnings | medium | Issues saying "no longer works / deprecated / all requests failing" |

**Honest limitation:** these are all *indirect* evidence — proxies for "probably works," not proof from actually running it. Real confirmation means opening the links — that's the "hints only" design on purpose.

---

## Workaround labels (never refused, information only)

| Label | Example | Behavior |
|---|---|---|
| ✅ legal | header spoofing, public scraping, undocumented public endpoints | provided as-is |
| ⚠️ ToS-violation | ToS-prohibited scraping, automation bypass | provided + "ban risk (civil, not criminal)" note |
| 🔴 legal-risk | auth bypass, DRM, private data | provided + "CFAA/DMCA exposure" note |

The tool is an information provider, not a censor. The call is the user's.

---

## Search sources (parallel)

| Source | Default | What |
|---|---|---|
| 🐙 GitHub repos | ON | similar implementations (by stars + recency) |
| 🐙 GitHub issues | ON | constraints & workarounds ("no webhook", "use X instead") |
| 📚 Stack Overflow | ON | feasibility / workaround Q&A |
| 🟡 Hacker News | ON | launches & deprecation news |
| ▶️ YouTube | OFF | tutorials (opt-in, `ENABLE_YOUTUBE=1`, needs yt-dlp) |
| 🌐 Web (Brave) | if key set | blogs, docs |

---

## How it works (pipeline)

```
design sentence
   │
   ▼ extract     entities/keywords/intent via LLM (host sampling) or heuristic
   ▼ collect     6-source parallel fanout → dedupe → relevance filter
   ▼ enrich      attach CI status to top repos (run-free liveness check)
   ▼ verdict     LLM judgment or rules (requires LIVE prior art)
   ▼ render      verdict + real-world signal + workarounds + ranked hints + source tree
```

The verdict uses the **host Claude model** first (MCP sampling, no API key), and falls back to rules automatically.

---

## Install

As a Claude Code plugin:

```bash
git clone https://github.com/kml-coder/HackPath.git hackpath
cd hackpath
npm install        # no native compilation (pure JS)
npm run build
```

Register as a local marketplace:
```bash
claude plugin marketplace add /absolute/path/to/hackpath
claude plugin install hackpath@hackpath
```

Or once the repo is on GitHub, anyone can:
```bash
claude plugin marketplace add kml-coder/HackPath
claude plugin install hackpath@hackpath
```

Or wire it as a plain MCP server (`.mcp.json`):
```json
{
  "mcpServers": {
    "hackpath": { "command": "node", "args": ["/absolute/path/to/dist/index.js"] }
  }
}
```

**Requires:** Node 20+ (tested through 25). No other dependencies.

---

## Usage

```
/hackpath <your design in one sentence>
/hackpath-auth              # GitHub login (optional, faster search)
```

Pass `refresh: true` to ignore the cache and search fresh.

---

## GitHub auth (pick one, or none)

| Method | Setup | Rate limit |
|---|---|---|
| **None (default)** | nothing | 10 searches/min (cache makes this fine in practice) |
| **OAuth (recommended)** | `/hackpath-auth` → click Authorize in browser | 5000/hour |
| PAT | `GITHUB_TOKEN=` in `.env` | 5000/hour |

OAuth works like the gh CLI — command → the browser opens with the code pre-filled → **click Authorize** → done. No token paste, no OAuth App registration (a public client id is baked into the plugin). The token is stored at `~/.hackpath/token.json`.

---

## Config (`.env`, all optional)

```
GITHUB_CLIENT_ID=      # OAuth App client id (built-in default, not a secret)
GITHUB_TOKEN=          # PAT fallback
BRAVE_API_KEY=         # web search source (optional)
ENABLE_YOUTUBE=        # "1" = turn on the YouTube source (needs yt-dlp)
DISABLE_LLM=           # "1" = rules-only, no LLM judgment
CACHE_DB=              # cache file path (default ~/.hackpath/cache.json)
```

`.env` is never committed (`.gitignore`). Tokens/keys are never written to logs or output.

---

## Security & Permissions

**What it does:**
- Reads public data via GitHub REST API (repo/issue/Actions search), Stack Exchange API, Hacker News Algolia API, (optional) Brave Search, and (optional) a local `yt-dlp` invocation
- Caches verdicts in a local JSON file (`~/.hackpath/cache.json`)
- Stores the OAuth device-flow token locally (`~/.hackpath/token.json`, mode 0600)

**What it does NOT do:**
- Never writes to or modifies any platform (read-only)
- Never clones/installs/runs anyone's code (links + hints only)
- Never writes tokens/keys to output, logs, or cache
- Never "executes" a workaround — it presents them as information with a label

**Permission boundary:** `legal` workarounds are provided as-is. `tos_violation` gets a ban-risk note. `legal_risk` (auth bypass, DRM, private data) gets a CFAA/DMCA note. Nothing is refused; the decision to act rests with the user.

---

## Status

- [x] Multi-source parallel search (GitHub/SO/HN + optional YouTube/Web)
- [x] LLM verdict (host sampling) + rule fallback
- [x] Run-free liveness check (active/CI/real-world signal/broken warnings)
- [x] Workaround labels (legal/ToS/legal-risk)
- [x] OAuth device-flow login (`/hackpath-auth`)
- [x] Self-growing JSON cache (seed + learned)
- [ ] Direct endpoint ping (verify an unofficial API is actually alive)
- [ ] npm/PyPI registry liveness check
- [ ] User "worked / didn't work" feedback loop

---

## License

MIT
