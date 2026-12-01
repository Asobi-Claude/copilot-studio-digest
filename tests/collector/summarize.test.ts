import { describe, expect, it } from "vitest";
import {
  buildFallbackSummary,
  summarizeItem,
} from "../../collector/summarize.js";
import type { RawItem } from "../../collector/types.js";

const sampleItem: RawItem = {
  title: "New autonomous triggers in Microsoft Copilot Studio",
  url: "https://learn.microsoft.com/en-us/microsoft-copilot-studio/whats-new",
  sourceId: "ms-learn-whats-new",
  sourceName: "Microsoft Learn What's New",
  defaultCategory: "feature",
  publishedAt: "2026-12-01T00:00:00Z",
  contentSnippet:
    "Copilot Studio now supports event triggers that let agents act automatically on SharePoint and Dataverse events.",
};

describe("summarizeItem", () => {
  it("parses structured JSON from Gemini caller into Japanese summary", async () => {
    const caller = async () =>
      JSON.stringify({
        titleJa: "Copilot Studioに新しい自律トリガーが登場",
        category: "feature",
        highlightLabel: "何ができるようになったか",
        summaryBullets: [
          "SharePointやDataverseのイベントで自律エージェントを自動起動できる",
          "手動操作なしで後続アクションまで実行可能",
        ],
        tags: ["自律エージェント", "SharePoint", "Dataverse", "余分タグ"],
        event: null,
      });

    const result = await summarizeItem(sampleItem, {
      apiKey: "test-key",
      caller,
    });

    expect(result.summarized).toBe(true);
    expect(result.titleJa).toBe("Copilot Studioに新しい自律トリガーが登場");
    expect(result.category).toBe("feature");
    expect(result.summaryBullets).toHaveLength(2);
    expect(result.tags).toHaveLength(3);
  });

  it("falls back cleanly when API key is missing", async () => {
    const result = await summarizeItem(sampleItem, { apiKey: "" });
    expect(result.summarized).toBe(false);
    expect(result.titleJa).toBe(sampleItem.title);
    expect(result.summaryBullets.length).toBeGreaterThan(0);
  });

  it("falls back cleanly on rate limit error (429) or malformed JSON", async () => {
    const throwingCaller = async () => {
      throw new Error("429 Too Many Requests");
    };
    const r1 = await summarizeItem(sampleItem, {
      apiKey: "test-key",
      caller: throwingCaller,
    });
    expect(r1.summarized).toBe(false);
    expect(r1).toEqual(buildFallbackSummary(sampleItem));

    const badJsonCaller = async () => "not valid json {{{";
    const r2 = await summarizeItem(sampleItem, {
      apiKey: "test-key",
      caller: badJsonCaller,
    });
    expect(r2.summarized).toBe(false);
  });
});
