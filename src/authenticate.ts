// CLI login (device flow) — `npm run auth`. Same flow as the /feasibility-auth
// plugin command, for people who prefer the terminal.

import { config } from "./config.js";
import { saveToken, TOKEN_PATH } from "./auth.js";
import { requestDeviceCode, pollForToken, openBrowser } from "./githubAuth.js";

async function main() {
  const clientId = config.githubClientId;
  if (!clientId) {
    console.error("GITHUB_CLIENT_ID 미설정 (기본 client id가 비어있음).");
    process.exit(1);
  }

  const dc = await requestDeviceCode(clientId);
  console.error("\n브라우저에서 Authorize 누르면 됨 (코드 자동 입력):");
  console.error(`   코드: ${dc.user_code}`);
  console.error(`   URL:  ${dc.verification_uri_complete || dc.verification_uri}\n`);
  openBrowser(dc.verification_uri_complete || dc.verification_uri);

  const token = await pollForToken(clientId, dc.device_code, dc.interval, dc.expires_in * 1000);
  if (token) {
    saveToken(token);
    console.error(`\n✅ 로그인 완료. 토큰 저장: ${TOKEN_PATH}`);
    return;
  }
  console.error("시간 초과. 다시 npm run auth 실행.");
  process.exit(1);
}

main().catch((e) => {
  console.error("auth error:", e?.message ?? e);
  process.exit(1);
});
