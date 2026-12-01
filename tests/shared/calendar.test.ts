import { describe, expect, it } from "vitest";
import { buildGoogleCalendarUrl } from "../../src/lib/calendar.js";
import type { FeedItem } from "../../src/types/feed.js";

const baseEventItem: FeedItem = {
  id: "ev1",
  title: "Copilot Studio Meetup",
  titleJa: "Copilot Studio 実践勉強会",
  url: "https://example.connpass.com/event/123/",
  sourceId: "connpass",
  sourceName: "connpass",
  category: "event",
  publishedAt: "2026-12-01T00:00:00Z",
  highlightLabel: "イベント概要",
  summaryBullets: ["自律エージェントの事例紹介", "デモとQ&A"],
  tags: ["勉強会"],
  summarized: true,
  event: {
    startAt: "2026-12-15T19:00:00+09:00",
    endAt: "2026-12-15T21:00:00+09:00",
    location: "オンライン (Teams)",
  },
};

describe("buildGoogleCalendarUrl", () => {
  it("returns null for non-event items or events without startAt", () => {
    expect(buildGoogleCalendarUrl({ ...baseEventItem, category: "news", event: null })).toBeNull();
    expect(buildGoogleCalendarUrl({ ...baseEventItem, event: null })).toBeNull();
  });

  it("formats timed events into UTC YYYYMMDDTHHMMSSZ range with encoded details and location", () => {
    const urlStr = buildGoogleCalendarUrl(baseEventItem);
    expect(urlStr).not.toBeNull();
    const parsed = new URL(urlStr!);

    expect(parsed.origin + parsed.pathname).toBe(
      "https://calendar.google.com/calendar/render",
    );
    expect(parsed.searchParams.get("action")).toBe("TEMPLATE");
    expect(parsed.searchParams.get("text")).toBe("Copilot Studio 実践勉強会");
    expect(parsed.searchParams.get("dates")).toBe("20261215T100000Z/20261215T120000Z");
    expect(parsed.searchParams.get("location")).toBe("オンライン (Teams)");
    expect(parsed.searchParams.get("details")).toContain(baseEventItem.url);
    expect(parsed.searchParams.get("details")).toContain("自律エージェントの事例紹介");
  });

  it("defaults endAt to startAt + 1 hour when endAt is missing", () => {
    const urlStr = buildGoogleCalendarUrl({
      ...baseEventItem,
      event: { startAt: "2026-12-15T19:00:00+09:00", endAt: null, location: null },
    });
    const parsed = new URL(urlStr!);
    expect(parsed.searchParams.get("dates")).toBe("20261215T100000Z/20261215T110000Z");
  });

  it("formats date-only startAt as an all-day event without NaN", () => {
    const urlStr = buildGoogleCalendarUrl({
      ...baseEventItem,
      event: { startAt: "2026-12-10", endAt: null, location: "東京" },
    });
    const parsed = new URL(urlStr!);
    expect(parsed.searchParams.get("dates")).toBe("20261210/20261211");
  });
});
