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
    return "May violate the target's ToS - account-ban risk (civil breach of contract, not criminal)";
  if (label === "legal_risk")
    return "May involve auth bypass / DRM / private data - legal risk (CFAA/DMCA). Use with awareness";
  return undefined;
}
