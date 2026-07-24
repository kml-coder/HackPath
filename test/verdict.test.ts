import { describe, it, expect } from "vitest";
import { decideVerdict, negativeMarkers } from "../src/pipeline/verdict.js";
import { Signal } from "../src/types.js";

const now = new Date().toISOString();

describe("decideVerdict", () => {
  it("recent 3 implementations + no negatives => possible", () => {
    const s: Signal[] = Array.from({ length: 3 }, (_, i) => ({
      source: "github_repo",
      title: `repo${i}`,
      url: `https://x/${i}`,
      snippet: "",
      updatedAt: now,
    }));
    expect(decideVerdict(s).verdict).toBe("possible");
  });

  it("implementation + issue says impossible => conditional", () => {
    const s: Signal[] = [
      { source: "github_repo", title: "r", url: "https://x/1", snippet: "", updatedAt: now },
      { source: "github_issue", title: "no native webhook", url: "https://x/2", snippet: "not possible" },
    ];
    expect(decideVerdict(s).verdict).toBe("conditional");
  });

  it("no code + two negative issues => unlikely", () => {
    const s: Signal[] = [
      { source: "github_issue", title: "deprecated", url: "https://x/1", snippet: "removed" },
      { source: "github_issue", title: "no api", url: "https://x/2", snippet: "not supported" },
    ];
    expect(decideVerdict(s).verdict).toBe("unlikely");
  });

  it("no signals => unknown", () => {
    expect(decideVerdict([]).verdict).toBe("unknown");
  });

  it("negativeMarkers detects phrases", () => {
    const s: Signal[] = [
      { source: "github_issue", title: "No webhook available", url: "x", snippet: "it's deprecated" },
    ];
    const m = negativeMarkers(s);
    expect(m).toContain("no webhook");
    expect(m).toContain("deprecated");
  });
});
