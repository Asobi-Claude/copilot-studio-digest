export type FeedCategory = "feature" | "usecase" | "event" | "news";

export interface EventInfo {
  startAt: string;
  endAt?: string | null;
  location?: string | null;
}

export interface FeedItem {
  id: string;
  title: string;
  titleJa: string;
  url: string;
  sourceId: string;
  sourceName: string;
  category: FeedCategory;
  publishedAt: string;
  highlightLabel: string;
  summaryBullets: string[];
  tags: string[];
  summarized: boolean;
  event: EventInfo | null;
}

export interface SourceStatus {
  id: string;
  name: string;
  ok: boolean;
  count: number;
  error?: string;
}

export interface FeedData {
  generatedAt: string;
  sourceStatus: SourceStatus[];
  items: FeedItem[];
}
