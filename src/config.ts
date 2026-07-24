import "dotenv/config";
import { homedir } from "node:os";
import { join } from "node:path";
import { mkdirSync } from "node:fs";

const defaultDbDir = join(homedir(), ".feasibility-mcp");
mkdirSync(defaultDbDir, { recursive: true });

// Treat empty-string env vars (e.g. `CACHE_DB=` in .env) as unset.
// `new Database("")` would create a throwaway temp DB that vanishes on exit.
const envOr = (v: string | undefined, fallback: string) =>
  v && v.trim() ? v.trim() : fallback;

export const config = {
  githubToken: envOr(process.env.GITHUB_TOKEN, ""),
  braveKey: envOr(process.env.BRAVE_API_KEY, ""),
  dbPath: envOr(process.env.CACHE_DB, join(defaultDbDir, "cache.db")),
  disableLlm: process.env.DISABLE_LLM === "1",
};

// Log to stderr only — stdout is reserved for the MCP stdio transport.
if (!config.githubToken) {
  console.error("[feasibility] warn: GITHUB_TOKEN missing — GitHub search will be rate-limited/unauthenticated.");
}
