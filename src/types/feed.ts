export type FeedCategory = "feature" | "usecase" | "event" | "news";

/** どのダイジェストに属する記事か。未設定（旧データ）は "copilot" として扱う */
export type FeedTopic = "copilot" | "ai";

export const DEFAULT_TOPIC: FeedTopic = "copilot";

export function getItemTopic(item: { topic?: FeedTopic }): FeedTopic {
  return item.topic === "ai" ? "ai" : DEFAULT_TOPIC;
}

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
  topic?: FeedTopic;
  publishedAt: string;
  highlightLabel: string;
  summaryBullets: string[];
  tags: string[];
  summarized: boolean;
  /** 要約上限超過の英語記事を軽量バッチ翻訳した場合に true */
  translated?: boolean;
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
