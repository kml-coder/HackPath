import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

// OAuth token from `npm run auth` (device flow) is stored here.
export const TOKEN_PATH = join(homedir(), ".feasibility-mcp", "token.json");

/** Read the OAuth access token saved by the device-flow login, if any. */
export function getStoredToken(): string {
  try {
    const data = JSON.parse(readFileSync(TOKEN_PATH, "utf8"));
    return typeof data.access_token === "string" ? data.access_token : "";
  } catch {
    return "";
  }
}

export function saveToken(accessToken: string): void {
  writeFileSync(
    TOKEN_PATH,
    JSON.stringify({ access_token: accessToken, saved_at: new Date().toISOString() }, null, 2),
    { mode: 0o600 }
  );
}
