// GitHub OAuth Device Flow — log in by clicking "authorize" in the browser.
// No PAT paste, no env token. Run: npm run auth
//
// One-time setup: register a GitHub OAuth App (Settings > Developer settings >
// OAuth Apps > New), enable "Device Flow", copy the Client ID into .env as
// GITHUB_CLIENT_ID. The client id is public (not a secret).

import { spawn } from "node:child_process";
import { config } from "./config.js";
import { saveToken, TOKEN_PATH } from "./auth.js";

const DEVICE_CODE_URL = "https://github.com/login/device/code";
const TOKEN_URL = "https://github.com/login/oauth/access_token";

async function main() {
  const clientId = config.githubClientId;
  if (!clientId) {
    console.error(
      [
        "GITHUB_CLIENT_ID 없음. 1회 설정 필요:",
        "1) https://github.com/settings/developers → OAuth Apps → New OAuth App",
        "2) 아무 이름/홈페이지 URL 입력 후 생성",
        "3) 생성된 앱에서 'Enable Device Flow' 체크",
        "4) Client ID 복사 → .env 에 GITHUB_CLIENT_ID=<복사한값>",
        "5) 다시 npm run auth",
        "",
        "(Client ID는 비밀 아님 - 커밋해도 됨. client secret은 device flow에 불필요.)",
      ].join("\n")
    );
    process.exit(1);
  }

  // 1) request a device + user code
  const dc = await postJson(DEVICE_CODE_URL, { client_id: clientId, scope: "" });
  if (!dc.device_code) {
    console.error("device code 요청 실패:", JSON.stringify(dc));
    process.exit(1);
  }

  console.error("\n브라우저에서 이 코드를 입력하고 authorize 클릭:\n");
  console.error(`   코드: ${dc.user_code}`);
  console.error(`   URL:  ${dc.verification_uri}\n`);
  openBrowser(dc.verification_uri);

  // 2) poll for the access token until the user authorizes
  const interval = (dc.interval || 5) * 1000;
  const deadline = Date.now() + (dc.expires_in || 900) * 1000;

  while (Date.now() < deadline) {
    await sleep(interval);
    const tok = await postJson(TOKEN_URL, {
      client_id: clientId,
      device_code: dc.device_code,
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
    });
    if (tok.access_token) {
      saveToken(tok.access_token);
      console.error(`\n✅ 로그인 완료. 토큰 저장: ${TOKEN_PATH}`);
      console.error("이제 GITHUB_TOKEN env 없이 인증된 검색이 됩니다 (5000 req/hr).");
      return;
    }
    if (tok.error && tok.error !== "authorization_pending" && tok.error !== "slow_down") {
      console.error("인증 실패:", tok.error, tok.error_description ?? "");
      process.exit(1);
    }
    // authorization_pending / slow_down → keep polling
  }
  console.error("시간 초과. 다시 npm run auth 실행.");
  process.exit(1);
}

async function postJson(url: string, body: Record<string, string>): Promise<any> {
  const res = await fetch(url, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

function openBrowser(url: string): void {
  const cmd =
    process.platform === "darwin" ? "open" : process.platform === "win32" ? "start" : "xdg-open";
  try {
    spawn(cmd, [url], { stdio: "ignore", detached: true, shell: process.platform === "win32" }).unref();
  } catch {
    // ignore — user has the URL printed above
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

main().catch((e) => {
  console.error("auth error:", e?.message ?? e);
  process.exit(1);
});
