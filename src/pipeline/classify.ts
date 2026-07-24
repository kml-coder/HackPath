import { RiskLabel } from "../types.js";

// The tool does NOT refuse workarounds. It labels them and leaves judgment to the user.

const TOS_MARKERS = [
  "tos", "terms of service", "against terms", "violates terms",
  "rate limit bypass", "automation not allowed", "scraping prohibited",
  "not allowed by", "ban risk", "account ban",
];

const RISK_MARKERS = [
  "auth bypass", "login bypass", "bypass auth", "circumvent auth",
  "paywall", "drm", "private data", "credential", "session hijack",
  "steal token", "unauthorized access", "crack",
];

export function classifyRisk(text: string): RiskLabel {
  const t = text.toLowerCase();
  if (RISK_MARKERS.some((m) => t.includes(m))) return "legal_risk";
  if (TOS_MARKERS.some((m) => t.includes(m))) return "tos_violation";
  return "legal";
}

export function riskNote(label: RiskLabel): string | undefined {
  if (label === "tos_violation")
    return "대상 ToS가 금지할 수 있음 - 계정 밴 리스크 (민사 계약 위반, 형사 아님)";
  if (label === "legal_risk")
    return "인증/DRM/비공개 데이터 접근 소지 - CFAA/DMCA 등 법적 위험. 알고 사용할 것";
  return undefined;
}
