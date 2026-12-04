import type { EventInfo, FeedCategory, FeedTopic } from "../src/types/feed.js";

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
  /** "copilot"（既定）または "ai"（AI動向タブ） */
  topic?: FeedTopic;
  /** 1回の収集でこのソースから取り込む最大件数（新しい順） */
  maxItems?: number;
}

export interface RawItem {
  title: string;
  url: string;
  sourceId: string;
  sourceName: string;
  defaultCategory: FeedCategory;
  topic?: FeedTopic;
  publishedAt: string;
  contentSnippet: string;
  event?: EventInfo | null;
  uniqueKey?: string;
}
