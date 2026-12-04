import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  getItemTopic,
  type FeedCategory,
  type FeedData,
} from "../../src/types/feed.js";

const VALID_CATEGORIES = new Set<FeedCategory>([
  "feature",
  "usecase",
  "event",
  "news",
]);

describe("seed public/data/feed.json schema", () => {
  it("contains valid metadata and items across all 4 categories", () => {
    const raw = readFileSync(
      resolve(process.cwd(), "public/data/feed.json"),
      "utf-8",
    );
    const data = JSON.parse(raw) as FeedData;

    expect(Date.parse(data.generatedAt)).not.toBeNaN();
    expect(data.sourceStatus.length).toBeGreaterThan(0);
    expect(data.items.length).toBeGreaterThan(0);

    for (const item of data.items) {
      expect(item.id).toBeTruthy();
      expect(item.titleJa).toBeTruthy();
      expect(item.url).toMatch(/^https?:\/\//);
      expect(VALID_CATEGORIES.has(item.category)).toBe(true);
      expect(Array.isArray(item.summaryBullets)).toBe(true);
      expect(item.summaryBullets.length).toBeGreaterThan(0);
    }
  });
});

describe("seed feed topics", () => {
  it("contains items for both the Copilot Studio and AI trend tabs", () => {
    const raw = readFileSync(
      resolve(process.cwd(), "public/data/feed.json"),
      "utf-8",
    );
    const data = JSON.parse(raw) as FeedData;
    const topics = new Set(data.items.map((i) => getItemTopic(i)));
    expect(topics).toEqual(new Set(["copilot", "ai"]));
  });

  it("treats items without a topic as Copilot Studio items", () => {
    expect(getItemTopic({})).toBe("copilot");
    expect(getItemTopic({ topic: "ai" })).toBe("ai");
  });
});
