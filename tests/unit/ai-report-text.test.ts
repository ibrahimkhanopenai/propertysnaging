import { describe, expect, it } from "vitest";
import { cleanReportText, looksLikeReport, normalizeQuestion, parseSummary, pickReportParts, toLines } from "@/lib/ai-report/text";

describe("cleanReportText", () => {
  it("removes emails and UAE phone numbers, and tidies spaces", () => {
    const text = cleanReportText("Owner:  a.b@mail.com \f\n\n Call +971 50 123 4567 or 050-123-4567 or 00971501234567\t unit 1204");
    expect(text).toBe("Owner: [email]\nCall [phone] or [phone] or [phone] unit 1204");
  });
});

describe("looksLikeReport", () => {
  it("needs three different report words, or Arabic text", () => {
    expect(looksLikeReport("Crack in the kitchen wall")).toBe(true);
    expect(looksLikeReport("door door door door")).toBe(false);
    expect(looksLikeReport("Invoice for office chairs")).toBe(false);
    expect(looksLikeReport("تقرير فحص")).toBe(true);
  });
});

describe("normalizeQuestion", () => {
  it("ignores capitals, spaces and punctuation", () => {
    expect(normalizeQuestion("  Any LEAKS?? ")).toBe(normalizeQuestion("any leaks"));
  });
});

describe("pickReportParts", () => {
  const filler = (n: number) => Array.from({ length: 20 }, (_, i) => `Item ${n}-${i}: paint mark on the surface of the wall`).join("\n");
  const report = [filler(1), "Bathroom 2: water leak below the sink", filler(2), "Unit 1204 balcony door handle loose", filler(3)].join("\n");

  it("finds other forms of a word and leaves the rest of the report out", () => {
    const parts = pickReportParts(report, "Is there any leakage?");
    expect(parts).toContain("water leak below the sink");
    expect(parts).not.toContain("balcony door");
  });
  it("matches numbers only as a whole", () => {
    expect(pickReportParts(report, "What about 1204?")).toContain("balcony door handle");
    expect(pickReportParts(report, "What about 120?")).toBe("");
  });
  it("finds English text for an Arabic question", () => {
    expect(pickReportParts(report, "هل يوجد تسرب؟")).toContain("water leak below the sink");
    expect(pickReportParts("تسرب في المطبخ", "هل يوجد تسرب؟")).toContain("تسرب");
  });
  it("returns nothing for a question made of common words, or special characters", () => {
    expect(pickReportParts(report, "Can you explain this report?")).toBe("");
    expect(pickReportParts(report, "((( [a-z]+ $$$")).toBe("");
  });
});

describe("parseSummary", () => {
  it("reads the four sections with their counts", () => {
    const text = "**Critical / Failed Defects (Count: 3):**\n- Leak in bathroom\n- Moderate defects near the AC\n\n## Moderate Defects (Count: 1):\n- Loose handle\n\nMinor Defects (Count: 0):\n- None reported\n\nFinal Summary:\n- Fix the leaks first.";
    expect(parseSummary(text)).toEqual([
      { key: "critical", count: 3, items: ["Leak in bathroom", "Moderate defects near the AC"] },
      { key: "moderate", count: 1, items: ["Loose handle"] },
      { key: "minor", count: 0, items: ["None reported"] },
      { key: "final", count: null, items: ["Fix the leaks first."] },
    ]);
  });
  it("shows text in another shape as the summary", () => {
    expect(parseSummary("The unit is in good condition.")).toEqual([{ key: "final", count: null, items: ["The unit is in good condition."] }]);
  });
});

describe("toLines", () => {
  it("drops Markdown marks but keeps numbers that belong to the text", () => {
    expect(toLines("**Two leaks:**\n\n- `Kitchen`\n2. Bathroom\n2.5 cm gap")).toEqual(["Two leaks:", "Kitchen", "Bathroom", "2.5 cm gap"]);
  });
});
