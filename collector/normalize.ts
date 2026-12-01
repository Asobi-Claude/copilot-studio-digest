import { createHash } from "node:crypto";
import type { FeedItem } from "../src/types/feed.js";
import type { RawItem } from "./types.js";

const TRACKING_PARAM_PREFIXES = ["utm_"];
const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "mc_cid",
  "mc_eid",
  "ref",
  "ref_src",
  "ocid",
]);

export function normalizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(trimmed);
    parsed.hash = "";

    const keptParams = new URLSearchParams();
    for (const [key, value] of parsed.searchParams.entries()) {
      const lower = key.toLowerCase();
      const isTracking =
        TRACKING_PARAMS.has(lower) ||
        TRACKING_PARAM_PREFIXES.some((prefix) => lower.startsWith(prefix));
      if (!isTracking) {
        keptParams.append(key, value);
      }
    }
    keptParams.sort();
    parsed.search = keptParams.toString();

    if (parsed.pathname.length > 1 && parsed.pathname.endsWith("/")) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, "");
    }

    return parsed.toString();
  } catch {
    return trimmed;
  }
}

export function computeItemId(normalizedUrl: string): string {
  return createHash("sha256").update(normalizedUrl).digest("hex").slice(0, 16);
}

export function deduplicateRawItems(items: RawItem[]): RawItem[] {
  const seen = new Set<string>();
  const result: RawItem[] = [];

  for (const item of items) {
    const normalized = normalizeUrl(item.url);
    const id = computeItemId(item.uniqueKey ?? normalized);
    if (seen.has(id)) continue;
    seen.add(id);
    result.push({ ...item, url: normalized });
  }

  return result;
}

export function applyRetention(
  items: FeedItem[],
  now: Date = new Date(),
  maxDays = 90,
  maxItems = 200,
): FeedItem[] {
  const cutoffMs = now.getTime() - maxDays * 24 * 60 * 60 * 1000;
  const nowMs = now.getTime();

  const filtered = items.filter((item) => {
    if (item.category === "event" && item.event?.startAt) {
      const startMs = Date.parse(item.event.startAt);
      if (!Number.isNaN(startMs) && startMs >= nowMs) {
        return true;
      }
    }
    const publishedMs = Date.parse(item.publishedAt);
    if (Number.isNaN(publishedMs)) return true;
    return publishedMs >= cutoffMs;
  });

  filtered.sort((a, b) => {
    const aMs = Date.parse(a.publishedAt) || 0;
    const bMs = Date.parse(b.publishedAt) || 0;
    return bMs - aMs;
  });

  return filtered.slice(0, maxItems);
}
