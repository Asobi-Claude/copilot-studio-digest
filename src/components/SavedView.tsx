import { useMemo, useState } from "react";
import { filterAndSortFeed } from "../lib/filterFeed";
import { getItemTopic, type FeedItem, type FeedTopic } from "../types/feed";
import { CategoryTabs, type CategoryFilter } from "./CategoryTabs";
import { FeedList } from "./FeedList";

type SavedTopicFilter = "all" | FeedTopic;

interface SavedViewProps {
  items: FeedItem[];
  readSet: Set<string>;
  bookmarkedSet: Set<string>;
  onToggleRead: (id: string) => void;
  onMarkRead: (id: string) => void;
  onToggleBookmark: (id: string) => void;
}

const TOPIC_FILTERS: { id: SavedTopicFilter; label: string }[] = [
  { id: "all", label: "すべて" },
  { id: "copilot", label: "Copilot Studio" },
  { id: "ai", label: "AI動向" },
];

export function SavedView({
  items,
  readSet,
  bookmarkedSet,
  onToggleRead,
  onMarkRead,
  onToggleBookmark,
}: SavedViewProps) {
  const [topicFilter, setTopicFilter] = useState<SavedTopicFilter>("all");
  const [category, setCategory] = useState<CategoryFilter>("all");

  const allBookmarked = useMemo(
    () => items.filter((item) => bookmarkedSet.has(item.id)),
    [items, bookmarkedSet],
  );

  const topicCounts = useMemo<Record<SavedTopicFilter, number>>(
    () => ({
      all: allBookmarked.length,
      copilot: allBookmarked.filter((i) => getItemTopic(i) === "copilot").length,
      ai: allBookmarked.filter((i) => getItemTopic(i) === "ai").length,
    }),
    [allBookmarked],
  );

  const bookmarkedItems = useMemo(
    () =>
      topicFilter === "all"
        ? allBookmarked
        : allBookmarked.filter((i) => getItemTopic(i) === topicFilter),
    [allBookmarked, topicFilter],
  );

  const counts = useMemo<Record<CategoryFilter, number>>(
    () => ({
      all: bookmarkedItems.length,
      feature: bookmarkedItems.filter((i) => i.category === "feature").length,
      usecase: bookmarkedItems.filter((i) => i.category === "usecase").length,
      event: bookmarkedItems.filter((i) => i.category === "event").length,
      news: bookmarkedItems.filter((i) => i.category === "news").length,
    }),
    [bookmarkedItems],
  );

  const { primary, pastEvents } = useMemo(
    () =>
      filterAndSortFeed(bookmarkedItems, {
        category,
        query: "",
        unreadOnly: false,
        readIds: readSet,
      }),
    [bookmarkedItems, category, readSet],
  );

  return (
    <div>
      <div className="px-4 pt-3">
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-200/70 p-1">
          {TOPIC_FILTERS.map((tab) => {
            const active = topicFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setTopicFilter(tab.id);
                  setCategory("all");
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-xl py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 active:bg-white/50"
                }`}
              >
                <span>{tab.label}</span>
                <span className="text-[10px] text-slate-400">
                  {topicCounts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <CategoryTabs
        selected={category}
        onSelect={setCategory}
        counts={counts}
        topic={topicFilter === "all" ? undefined : topicFilter}
      />
      <FeedList
        primary={primary}
        pastEvents={pastEvents}
        readSet={readSet}
        bookmarkedSet={bookmarkedSet}
        onToggleRead={onToggleRead}
        onMarkRead={onMarkRead}
        onToggleBookmark={onToggleBookmark}
        topic={topicFilter === "all" ? undefined : topicFilter}
        emptyMessage={
          allBookmarked.length === 0
            ? "保存した記事やイベントはまだありません。カードのブックマークアイコンから追加できます。"
            : "この条件に一致する保存済み記事はありません。"
        }
      />
    </div>
  );
}
