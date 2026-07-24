import { describe, it, expect } from "vitest";
import { extract } from "../src/pipeline/extract.js";

describe("extract", () => {
  it("pulls entities from capitalized names", () => {
    const q = extract("I want to subscribe to Notion API block changes in realtime");
    expect(q.entities).toContain("Notion API");
  });

  it("drops stopwords from keywords", () => {
    const q = extract("how can I use the Reddit API for free");
    expect(q.keywords).not.toContain("the");
    expect(q.keywords).not.toContain("how");
    expect(q.keywords).toContain("reddit");
  });

  it("keeps raw intact", () => {
    const raw = "Instagram private posts access";
    expect(extract(raw).raw).toBe(raw);
  });
});
