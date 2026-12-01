import type { FeedCategory, FeedItem } from "../types/feed.js";

export interface FeedFilterOptions {
  category: FeedCategory | "all";
  query: string;
  unreadOnly: boolean;
  readIds: Set<string>;
  now?: Date;
}

export interface FilteredFeedResult {
  primary: FeedItem[];
  pastEvents: FeedItem[];
}

function matchesQuery(item: FeedItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    item.titleJa,
    item.title,
    item.sourceName,
    ...item.summaryBullets,
    ...item.tags,
    item.event?.location ?? "",
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

function getEventTimeMs(item: FeedItem): number {
  if (item.event?.startAt) {
    const ms = Date.parse(item.event.startAt);
    if (!Number.isNaN(ms)) return ms;
  }
  return Date.parse(item.publishedAt) || 0;
}

export function filterAndSortFeed(
  items: FeedItem[],
  options: FeedFilterOptions,
): FilteredFeedResult {
  const nowMs = (options.now ?? new Date()).getTime();

  const filtered = items.filter((item) => {
    if (options.category !== "all" && item.category !== options.category) {
      return false;
    }
    if (options.unreadOnly && options.readIds.has(item.id)) {
      return false;
    }
    if (!matchesQuery(item, options.query)) {
      return false;
    }
    return true;
  });

  if (options.category === "event") {
    const upcoming: FeedItem[] = [];
    const past: FeedItem[] = [];

    for (const item of filtered) {
      const eventMs = getEventTimeMs(item);
      if (eventMs >= nowMs) {
        upcoming.push(item);
      } else {
        past.push(item);
      }
    }

    upcoming.sort((a, b) => getEventTimeMs(a) - getEventTimeMs(b));
    past.sort((a, b) => getEventTimeMs(b) - getEventTimeMs(a));

    return { primary: upcoming, pastEvents: past };
  }

  filtered.sort((a, b) => {
    const aMs = Date.parse(a.publishedAt) || 0;
    const bMs = Date.parse(b.publishedAt) || 0;
    return bMs - aMs;
  });

  return { primary: filtered, pastEvents: [] };
}
