import { useMemo, useState } from "react";
import { filterAndSortFeed } from "../lib/filterFeed";
import type { FeedItem } from "../types/feed";
import { CategoryTabs, type CategoryFilter } from "./CategoryTabs";
import { FeedList } from "./FeedList";

interface SavedViewProps {
  items: FeedItem[];
  readSet: Set<string>;
  bookmarkedSet: Set<string>;
  onToggleRead: (id: string) => void;
  onMarkRead: (id: string) => void;
  onToggleBookmark: (id: string) => void;
}

export function SavedView({
  items,
  readSet,
  bookmarkedSet,
  onToggleRead,
  onMarkRead,
  onToggleBookmark,
}: SavedViewProps) {
  const [category, setCategory] = useState<CategoryFilter>("all");

  const bookmarkedItems = useMemo(
    () => items.filter((item) => bookmarkedSet.has(item.id)),
    [items, bookmarkedSet],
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
      <CategoryTabs
        selected={category}
        onSelect={setCategory}
        counts={counts}
      />
      <FeedList
        primary={primary}
        pastEvents={pastEvents}
        readSet={readSet}
        bookmarkedSet={bookmarkedSet}
        onToggleRead={onToggleRead}
        onMarkRead={onMarkRead}
        onToggleBookmark={onToggleBookmark}
        emptyMessage="保存した記事やイベントはまだありません。カードのブックマークアイコンから追加できます。"
      />
    </div>
  );
}
