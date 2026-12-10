import { describe, expect, it } from "vitest";

import { sanitizeSearchTerm } from "../src/lib/search";

// Regression coverage for /shop crashing whenever the search text contained a
// character that is syntax inside a PostgREST or=(...) filter.
describe("sanitizeSearchTerm", () => {
  it("leaves ordinary English and Tamil search text alone", () => {
    expect(sanitizeSearchTerm("  seer fish ")).toBe("seer fish");
    expect(sanitizeSearchTerm("வஞ்சிரம்")).toBe("வஞ்சிரம்");
  });

  it("strips PostgREST filter syntax that used to break the query", () => {
    expect(sanitizeSearchTerm("prawn, crab")).toBe("prawn crab");
    expect(sanitizeSearchTerm("fish (big)")).toBe("fish big");
    expect(sanitizeSearchTerm('"tiger" prawn\\')).toBe("tiger prawn");
    expect(sanitizeSearchTerm("100% fresh*")).toBe("100 fresh");
    expect(sanitizeSearchTerm("a,name_en.eq.x")).toBe("a name_en.eq.x");
  });

  it("returns an empty string when nothing searchable remains", () => {
    expect(sanitizeSearchTerm(",,()")).toBe("");
  });

  it("caps the length", () => {
    expect(sanitizeSearchTerm("a".repeat(500))).toHaveLength(80);
  });
});
