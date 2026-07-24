// CLI login (device flow) — `npm run auth`. Same flow as the /hackpath-auth
// plugin command, for people who prefer the terminal.

import { config } from "./config.js";
import { saveToken, TOKEN_PATH } from "./auth.js";
import { requestDeviceCode, pollForToken, openBrowser } from "./githubAuth.js";

async function main() {
  const clientId = config.githubClientId;
  if (!clientId) {
    console.error("GITHUB_CLIENT_ID not set (built-in client id is empty).");
    process.exit(1);
  }

  const dc = await requestDeviceCode(clientId);
  console.error("\nClick Authorize in the browser (code pre-filled):");
  console.error(`   code: ${dc.user_code}`);
  console.error(`   URL:  ${dc.verification_uri_complete || dc.verification_uri}\n`);
  openBrowser(dc.verification_uri_complete || dc.verification_uri);

  const token = await pollForToken(clientId, dc.device_code, dc.interval, dc.expires_in * 1000);
  if (token) {
    saveToken(token);
    console.error(`\n✅ Login complete. Token saved: ${TOKEN_PATH}`);
    return;
  }
  console.error("Timed out. Run npm run auth again.");
  process.exit(1);
}

main().catch((e) => {
  console.error("auth error:", e?.message ?? e);
  process.exit(1);
});
