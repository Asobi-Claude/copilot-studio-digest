import { describe, expect, it } from "vitest";
import {
  applyRetention,
  computeItemId,
  deduplicateRawItems,
  normalizeUrl,
} from "../../collector/normalize.js";
import { loadPreviousFeed } from "../../collector/cache.js";
import type { RawItem } from "../../collector/types.js";
import type { FeedItem } from "../../src/types/feed.js";

describe("normalizeUrl and computeItemId", () => {
  it("strips tracking query params, hash fragments, and trailing slashes while keeping meaningful params", () => {
    const a =
      "https://example.com/posts/copilot-studio/?utm_source=twitter&utm_medium=social&id=42&fbclid=abc#section-1";
    const b = "https://example.com/posts/copilot-studio?id=42";

    expect(normalizeUrl(a)).toBe(b);
    expect(computeItemId(normalizeUrl(a))).toBe(computeItemId(normalizeUrl(b)));
    expect(computeItemId(normalizeUrl(a))).toMatch(/^[0-9a-f]{16}$/);
  });

  it("deduplicates raw items whose normalized URLs match", () => {
    const items: RawItem[] = [
      {
        title: "First",
        url: "https://zenn.dev/user/articles/abc/?utm_source=rss",
        sourceId: "zenn",
        sourceName: "Zenn",
        defaultCategory: "usecase",
        publishedAt: "2026-12-01T00:00:00Z",
        contentSnippet: "First snippet",
      },
      {
        title: "Duplicate",
        url: "https://zenn.dev/user/articles/abc",
        sourceId: "gnews",
        sourceName: "Google News",
        defaultCategory: "news",
        publishedAt: "2026-12-01T01:00:00Z",
        contentSnippet: "Second snippet",
      },
    ];

    const deduped = deduplicateRawItems(items);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].title).toBe("First");
  });
});

describe("applyRetention", () => {
  const makeItem = (overrides: Partial<FeedItem>): FeedItem => ({
    id: "0000000000000001",
    title: "Test",
    titleJa: "テスト",
    url: "https://example.com/1",
    sourceId: "test",
    sourceName: "Test",
    category: "news",
    publishedAt: "2026-12-01T00:00:00Z",
    highlightLabel: "ポイント",
    summaryBullets: ["bullet"],
    tags: [],
    summarized: true,
    event: null,
    ...overrides,
  });

  it("drops items older than 90 days except upcoming events, sorts newest first, and caps at 200", () => {
    const now = new Date("2026-12-01T00:00:00Z");
    const oldNews = makeItem({
      id: "old-news",
      publishedAt: "2026-08-01T00:00:00Z",
    });
    const oldPublishedUpcomingEvent = makeItem({
      id: "upcoming-event",
      category: "event",
      publishedAt: "2026-07-01T00:00:00Z",
      event: { startAt: "2026-12-20T10:00:00Z", endAt: null, location: "Online" },
    });
    const recentItems = Array.from({ length: 205 }, (_, i) =>
      makeItem({
        id: `recent-${i}`,
        publishedAt: new Date(now.getTime() - i * 3600_000).toISOString(),
      }),
    );

    const retained = applyRetention(
      [oldNews, oldPublishedUpcomingEvent, ...recentItems],
      now,
      90,
      200,
    );

    expect(retained).toHaveLength(200);
    expect(retained.some((item) => item.id === "old-news")).toBe(false);
    expect(retained[0].id).toBe("recent-0");
  });
});

describe("loadPreviousFeed", () => {
  it("returns an empty Map safely when both cache URL and fallback file are unavailable", async () => {
    const map = await loadPreviousFeed(undefined, "non-existent-feed-file.json");
    expect(map.size).toBe(0);
  });
});
