import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { FeedCategory, FeedData } from "../../src/types/feed.js";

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
    expect(data.items.length).toBeGreaterThanOrEqual(4);

    const seenCategories = new Set<FeedCategory>();
    for (const item of data.items) {
      expect(item.id).toBeTruthy();
      expect(item.titleJa).toBeTruthy();
      expect(item.url).toMatch(/^https?:\/\//);
      expect(VALID_CATEGORIES.has(item.category)).toBe(true);
      expect(Array.isArray(item.summaryBullets)).toBe(true);
      expect(item.summaryBullets.length).toBeGreaterThan(0);
      seenCategories.add(item.category);
    }

    expect(seenCategories.size).toBe(4);
  });
});
