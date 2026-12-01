import { describe, expect, it } from "vitest";
import { filterAndSortFeed } from "../../src/lib/filterFeed.js";
import type { FeedItem } from "../../src/types/feed.js";

const makeItem = (overrides: Partial<FeedItem>): FeedItem => ({
  id: "1",
  title: "Item",
  titleJa: "記事",
  url: "https://example.com",
  sourceId: "src",
  sourceName: "Source",
  category: "feature",
  publishedAt: "2026-12-01T00:00:00Z",
  highlightLabel: "何ができるようになったか",
  summaryBullets: ["MCPに対応した"],
  tags: ["MCP"],
  summarized: true,
  event: null,
  ...overrides,
});

describe("filterAndSortFeed", () => {
  it("filters by category, search query, and unreadOnly", () => {
    const items = [
      makeItem({ id: "f1", category: "feature", titleJa: "MCP機能追加" }),
      makeItem({ id: "u1", category: "usecase", titleJa: "ヘルプデスク事例", summaryBullets: ["Teamsで動作"], tags: ["Teams"] }),
    ];

    const res = filterAndSortFeed(items, {
      category: "usecase",
      query: "teams",
      unreadOnly: true,
      readIds: new Set(["f1"]),
      now: new Date("2026-12-01T12:00:00Z"),
    });

    expect(res.primary.map((i) => i.id)).toEqual(["u1"]);
    expect(res.pastEvents).toEqual([]);
  });

  it("splits upcoming events (soonest first) and past events (newest first) in event category", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const items = [
      makeItem({
        id: "ev-far",
        category: "event",
        event: { startAt: "2026-12-20T10:00:00Z" },
      }),
      makeItem({
        id: "ev-soon",
        category: "event",
        event: { startAt: "2026-12-05T10:00:00Z" },
      }),
      makeItem({
        id: "ev-past-old",
        category: "event",
        event: { startAt: "2026-11-10T10:00:00Z" },
      }),
      makeItem({
        id: "ev-past-recent",
        category: "event",
        event: { startAt: "2026-11-28T10:00:00Z" },
      }),
    ];

    const res = filterAndSortFeed(items, {
      category: "event",
      query: "",
      unreadOnly: false,
      readIds: new Set(),
      now,
    });

    expect(res.primary.map((i) => i.id)).toEqual(["ev-soon", "ev-far"]);
    expect(res.pastEvents.map((i) => i.id)).toEqual(["ev-past-recent", "ev-past-old"]);
  });
});
