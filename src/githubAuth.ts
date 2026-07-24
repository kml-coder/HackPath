import { spawn } from "node:child_process";

// GitHub OAuth Device Flow core — shared by the /feasibility-auth MCP tool and
// the `npm run auth` CLI. No client secret needed for device flow.

const DEVICE_CODE_URL = "https://github.com/login/device/code";
const TOKEN_URL = "https://github.com/login/oauth/access_token";

export interface DeviceCode {
  device_code: string;
  user_code: string;
  verification_uri: string;
  verification_uri_complete?: string; // URL with the code pre-filled
  interval: number;
  expires_in: number;
}

export async function requestDeviceCode(clientId: string): Promise<DeviceCode> {
  const data = await postJson(DEVICE_CODE_URL, { client_id: clientId, scope: "" });
  if (!data.device_code) throw new Error(`device code request failed: ${JSON.stringify(data)}`);
  return {
    device_code: data.device_code,
    user_code: data.user_code,
    verification_uri: data.verification_uri,
    verification_uri_complete: data.verification_uri_complete,
    interval: data.interval || 5,
    expires_in: data.expires_in || 900,
  };
}

/** Poll until the user authorizes, or maxMs elapses. Returns the token or null. */
export async function pollForToken(
  clientId: string,
  deviceCode: string,
  intervalSec: number,
  maxMs: number
): Promise<string | null> {
  let interval = intervalSec * 1000;
  const deadline = Date.now() + maxMs;
  while (Date.now() < deadline) {
    await sleep(interval);
    const tok = await postJson(TOKEN_URL, {
      client_id: clientId,
      device_code: deviceCode,
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
    });
    if (tok.access_token) return tok.access_token;
    if (tok.error === "slow_down") interval += 5000;
    else if (tok.error && tok.error !== "authorization_pending") {
      throw new Error(`${tok.error}: ${tok.error_description ?? ""}`);
    }
  }
  return null;
}

export function openBrowser(url: string): void {
  const cmd =
    process.platform === "darwin" ? "open" : process.platform === "win32" ? "start" : "xdg-open";
  try {
    spawn(cmd, [url], { stdio: "ignore", detached: true, shell: process.platform === "win32" }).unref();
  } catch {
    /* user still has the URL */
  }
}

async function postJson(url: string, body: Record<string, string>): Promise<any> {
  const res = await fetch(url, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
