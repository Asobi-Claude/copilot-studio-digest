import { readFile } from "node:fs/promises";
import type { FeedData, FeedItem } from "../src/types/feed.js";

function toItemMap(data: unknown): Map<string, FeedItem> {
  const map = new Map<string, FeedItem>();
  if (!data || typeof data !== "object") return map;
  const items = (data as Partial<FeedData>).items;
  if (!Array.isArray(items)) return map;

  for (const item of items) {
    if (item && typeof item === "object" && typeof item.id === "string") {
      map.set(item.id, item as FeedItem);
    }
  }
  return map;
}

export async function loadPreviousFeed(
  cacheUrl?: string,
  fallbackFilePath?: string,
  fetcher: typeof fetch = fetch,
): Promise<Map<string, FeedItem>> {
  if (cacheUrl) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      try {
        const res = await fetcher(cacheUrl, { signal: controller.signal });
        if (res.ok) {
          const json: unknown = await res.json();
          const map = toItemMap(json);
          if (map.size > 0) return map;
        }
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      // Cold-start or unreachable live cache; fall through to local fallback.
    }
  }

  if (fallbackFilePath) {
    try {
      const raw = await readFile(fallbackFilePath, "utf-8");
      const json: unknown = JSON.parse(raw);
      return toItemMap(json);
    } catch {
      return new Map();
    }
  }

  return new Map();
}
