import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import type { FeedItem } from "../types/feed";
import { FeedCard } from "./FeedCard";

interface FeedListProps {
  primary: FeedItem[];
  pastEvents: FeedItem[];
  readSet: Set<string>;
  bookmarkedSet: Set<string>;
  onToggleRead: (id: string) => void;
  onMarkRead: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  emptyMessage: string;
}

export function FeedList({
  primary,
  pastEvents,
  readSet,
  bookmarkedSet,
  onToggleRead,
  onMarkRead,
  onToggleBookmark,
  emptyMessage,
}: FeedListProps) {
  const [showPast, setShowPast] = useState(false);

  if (primary.length === 0 && pastEvents.length === 0) {
    return (
      <div className="mx-4 my-10 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="space-y-3 px-4 pb-6">
      {primary.map((item) => (
        <FeedCard
          key={item.id}
          item={item}
          isRead={readSet.has(item.id)}
          isBookmarked={bookmarkedSet.has(item.id)}
          onToggleRead={onToggleRead}
          onMarkRead={onMarkRead}
          onToggleBookmark={onToggleBookmark}
        />
      ))}

      {pastEvents.length > 0 && (
        <section className="pt-2">
          <button
            type="button"
            onClick={() => setShowPast((v) => !v)}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-100/80 px-4 py-2.5 text-xs font-semibold text-slate-600"
          >
            <span>終了済みのイベント（{pastEvents.length}件）</span>
            {showPast ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>

          {showPast && (
            <div className="mt-3 space-y-3">
              {pastEvents.map((item) => (
                <FeedCard
                  key={item.id}
                  item={item}
                  isRead={readSet.has(item.id)}
                  isBookmarked={bookmarkedSet.has(item.id)}
                  onToggleRead={onToggleRead}
                  onMarkRead={onMarkRead}
                  onToggleBookmark={onToggleBookmark}
                  dimmed
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
