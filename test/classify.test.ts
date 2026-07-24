import { describe, it, expect } from "vitest";
import { classifyRisk, riskNote } from "../src/pipeline/classify.js";

describe("classifyRisk", () => {
  it("header spoofing on public page => legal", () => {
    expect(classifyRisk("set User-Agent header to scrape a public page")).toBe("legal");
  });

  it("undocumented public endpoint => legal", () => {
    expect(classifyRisk("use the undocumented public json endpoint")).toBe("legal");
  });

  it("ToS-prohibited scraping => tos_violation", () => {
    expect(classifyRisk("this scraping is against terms of service")).toBe("tos_violation");
  });

  it("auth bypass to private data => legal_risk", () => {
    expect(classifyRisk("auth bypass to reach private data")).toBe("legal_risk");
  });

  it("legal_risk beats tos_violation when both present", () => {
    expect(classifyRisk("violates terms of service and needs login bypass")).toBe("legal_risk");
  });

  it("riskNote present for non-legal labels only", () => {
    expect(riskNote("legal")).toBeUndefined();
    expect(riskNote("tos_violation")).toBeTruthy();
    expect(riskNote("legal_risk")).toBeTruthy();
  });
});
