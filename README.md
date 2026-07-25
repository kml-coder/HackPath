# HackPath

**Before you build it, know if it's actually possible — and how people who hit the same wall got around it.**

AI agents know the official, documented path. They don't know the unofficial API, the header trick, the polling workaround — the stuff buried in GitHub issues and old Stack Overflow answers. HackPath finds it, checks if it still works, and hands you the links.

```
/plugin marketplace add kml-coder/HackPath
/plugin install hackpath@hackpath
```

Zero config. No login needed. Then:

```
/hackpath <the thing you want to build, in one sentence>
```

---

## When you'd use it

| You ask | HackPath tells you |
|---|---|
| `/hackpath Notion API realtime block subscribe` | No official realtime → here's the polling workaround, still confirmed working last month |
| `/hackpath reddit api free access after 2023` | Official API went paid → public `.json` endpoints (✅ legal) or a Redlib mirror (⚠️ ban risk) |
| `/hackpath google lens reverse image search free` | No free API → the reverse-engineered libraries others ship, 🟢live ones ranked first |
| `/hackpath scrape a site behind Cloudflare` | Doable → browser-header trick, or headless browser for the hard cases |

---

## What you get

- **A verdict** — ✅ possible / ⚠️ conditional / 🔴 unlikely / ❓ unknown
- **Workarounds** when the standard path is blocked, each labeled ✅ legal / ⚠️ ToS / 🔴 legal-risk. Never refused — labeled, so you decide.
- **"Does it still work?"** — a dated "still works / broke last week" report, plus repo liveness (🟢active / 🔴dead) and CI status
- **Links, not code** — HackPath points; the host Claude follows the links. It never clones, installs, or runs anyone's code.

```
🔎 "subscribe to Notion API block changes in realtime"

⚠️ conditional (72%) — no official realtime; polling is the common workaround
🕒 still works (2026-06)

✅ Polling: call blocks.children.list and diff
🐙 ⭐1200 🟢active someone/notion-sync
📚 [answered, score 45] Notion realtime webhook?
```

---

## Why it exists

I kept asking Claude "can I do X?" and hearing "there's no official API" — then finding three GitHub repos doing exactly it. The agent only knows the sanctioned path; the community knows the workarounds, but they're scattered and half-broken by the time you find them. HackPath searches where they live and checks which ones still work.

---

## Faster search (optional)

No login = 10 searches/min (fine, it caches). For 5000/hour:

```
/hackpath-auth
```

Browser opens with the code pre-filled — just click **Authorize**. No token paste, no app to register (works like the `gh` CLI).

---

<details>
<summary><b>How it works</b> — pipeline, sources, liveness, config, security</summary>

### Pipeline
```
design → extract (LLM or heuristic) → collect (parallel fanout + dedupe + relevance)
       → enrich (CI on top repos) → verdict (LLM or rules) → render
```

### Sources (parallel)
🐙 GitHub repos/issues · 📚 Stack Overflow · 🟡 Hacker News · ▶️ YouTube (opt-in, `ENABLE_YOUTUBE=1`) · 🌐 Web/Brave (if key set)

### Liveness (all run-free)
| Signal | Strength |
|---|---|
| 🕒 dated "works/broke" report | strong |
| 🟢active / 🟡stale / 🔴dead (last push + archived) | medium |
| ⚠️ broken warnings ("no longer works", "deprecated") | medium |
| codeCI ✅/❌ (code-level, not bypass-level) | weak |

These are indirect proxies for "probably works," not proof — open the links to be sure.

### Config (`.env`, all optional)
```
GITHUB_CLIENT_ID=   # OAuth client id (built-in default, not a secret)
GITHUB_TOKEN=       # PAT fallback
BRAVE_API_KEY=      # web search source
ENABLE_YOUTUBE=     # "1" = YouTube source (needs yt-dlp)
DISABLE_LLM=        # "1" = rules-only
CACHE_DB=           # cache path (default ~/.hackpath/cache.json)
```

### Security
Read-only. Reads public data only, never writes to any platform. Never clones/installs/runs code. Never executes a workaround — presents them as labeled information. Tokens never written to output/logs/cache; OAuth token stored at `~/.hackpath/token.json` (mode 0600). `legal` workarounds as-is; `tos_violation` and `legal_risk` get risk notes. Nothing refused — the call is the user's.

### Manual install (dev)
```bash
git clone https://github.com/kml-coder/HackPath.git hackpath
cd hackpath && npm install && npm run build   # pure JS, Node 20+
```

</details>

## License

MIT
