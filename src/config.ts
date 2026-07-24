import { config as loadEnv } from "dotenv";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync } from "node:fs";
import { getStoredToken } from "./auth.js";

// Load .env from the project root (one level up from dist/ or src/),
// NOT from process.cwd() — Claude Code spawns us with an arbitrary cwd.
const projectRoot = fileURLToPath(new URL("..", import.meta.url));
loadEnv({ path: join(projectRoot, ".env") });

const defaultDbDir = join(homedir(), ".feasibility-mcp");
mkdirSync(defaultDbDir, { recursive: true });

// Treat empty-string env vars (e.g. `CACHE_DB=` in .env) as unset.
// `new Database("")` would create a throwaway temp DB that vanishes on exit.
const envOr = (v: string | undefined, fallback: string) =>
  v && v.trim() ? v.trim() : fallback;

// The plugin's own OAuth App client id (public, like gh CLI's baked id — NOT a
// secret; device flow needs no client secret). Every user authenticates with
// just `npm run auth` + a browser "authorize" click — nobody registers anything.
// App: "feasibility-checker-mcp" (owner kml-coder), Device Flow enabled.
const DEFAULT_CLIENT_ID = "Ov23likW69Xq7L6MhfRm";

export const config = {
  // Token resolution: OAuth (device flow, `npm run auth`) > env fallback > none.
  // With no token the tool still works unauthenticated (lower GitHub rate limit).
  githubToken: getStoredToken() || envOr(process.env.GITHUB_TOKEN, ""),
  // Public OAuth App client id for device flow (NOT a secret — like gh CLI's).
  // Baked default = the plugin's own app; users never register anything, they
  // just run `npm run auth` and click "authorize". Env can override for forks.
  githubClientId: envOr(process.env.GITHUB_CLIENT_ID, DEFAULT_CLIENT_ID),
  braveKey: envOr(process.env.BRAVE_API_KEY, ""),
  dbPath: envOr(process.env.CACHE_DB, join(defaultDbDir, "cache.json")),
  disableLlm: process.env.DISABLE_LLM === "1",
  // Opt-in YouTube source (needs yt-dlp on PATH). Off by default.
  enableYoutube: process.env.ENABLE_YOUTUBE === "1",
  youtubeTimeoutMs: Number(process.env.YOUTUBE_TIMEOUT_MS) || 12_000,
};

// Log to stderr only — stdout is reserved for the MCP stdio transport.
if (!config.githubToken) {
  console.error(
    "[feasibility] no GitHub auth — running unauthenticated (10 search req/min). Run `npm run auth` to log in via browser."
  );
}
