import { describe, it, expect } from "vitest";
import { heuristicExtract } from "../src/pipeline/extract.js";

describe("heuristicExtract", () => {
  it("pulls entities from capitalized names", () => {
    const q = heuristicExtract("I want to subscribe to Notion API block changes in realtime");
    expect(q.entities).toContain("Notion API");
  });

  it("drops stopwords from keywords", () => {
    const q = heuristicExtract("how can I use the Reddit API for free");
    expect(q.keywords).not.toContain("the");
    expect(q.keywords).not.toContain("how");
    expect(q.keywords).toContain("reddit");
  });

  it("keeps raw intact", () => {
    const raw = "Instagram private posts access";
    expect(heuristicExtract(raw).raw).toBe(raw);
  });
});
