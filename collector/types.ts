import type { EventInfo, FeedCategory } from "../src/types/feed.js";

export type SourceType =
  | "ms-learn-whats-new"
  | "ms-learn-versioning"
  | "rss"
  | "connpass-atom";

export interface SourceConfig {
  id: string;
  name: string;
  type: SourceType;
  url: string;
  defaultCategory: FeedCategory;
  keywords?: string[];
  enabled?: boolean;
}

export interface RawItem {
  title: string;
  url: string;
  sourceId: string;
  sourceName: string;
  defaultCategory: FeedCategory;
  publishedAt: string;
  contentSnippet: string;
  event?: EventInfo | null;
  uniqueKey?: string;
}
