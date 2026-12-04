import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import type { FeedCategory, FeedItem, FeedTopic } from "../types/feed";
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
  /** "ai" のときはAI動向向けのセクション名で表示する */
  topic?: FeedTopic;
}

type SectionConfig = {
  category: FeedCategory;
  title: string;
  subtitle: string;
  titleClass: string;
};

const AI_SECTION_CONFIG: SectionConfig[] = [
  {
    category: "feature",
    title: "新モデル・公式発表",
    subtitle: "何が発表されたか",
    titleClass: "text-indigo-700",
  },
  {
    category: "usecase",
    title: "技術ブログ・研究",
    subtitle: "手法・知見・活用のヒント",
    titleClass: "text-emerald-700",
  },
  {
    category: "event",
    title: "イベント・カンファレンス",
    subtitle: "開催日時が近い順",
    titleClass: "text-amber-700",
  },
  {
    category: "news",
    title: "業界ニュース",
    subtitle: "提携・資金調達・政策・まとめ",
    titleClass: "text-slate-700",
  },
];

const SECTION_CONFIG: SectionConfig[] = [
  {
    category: "feature",
    title: "新機能・リリース",
    subtitle: "何ができるようになったか",
    titleClass: "text-indigo-700",
  },
  {
    category: "usecase",
    title: "作ったエージェント事例",
    subtitle: "実践ユースケース・構築例",
    titleClass: "text-emerald-700",
  },
  {
    category: "event",
    title: "直近の勉強会・イベント",
    subtitle: "開催日時が近い順",
    titleClass: "text-amber-700",
  },
  {
    category: "news",
    title: "ニュース・まとめ",
    subtitle: "最新トピック・note記事",
    titleClass: "text-slate-700",
  },
];

export function FeedList({
  primary,
  pastEvents,
  readSet,
  bookmarkedSet,
  onToggleRead,
  onMarkRead,
  onToggleBookmark,
  emptyMessage,
  topic,
}: FeedListProps) {
  const [showPast, setShowPast] = useState(false);

  if (primary.length === 0 && pastEvents.length === 0) {
    return (
      <div className="mx-4 my-10 rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
        {emptyMessage}
      </div>
    );
  }

  const nowMs = Date.now();
  const sections = topic === "ai" ? AI_SECTION_CONFIG : SECTION_CONFIG;
  const groupedSections = sections.map((section) => {
    const sectionItems = primary.filter(
      (item) => item.category === section.category,
    );
    if (section.category === "event") {
      sectionItems.sort((a, b) => {
        const aMs = a.event?.startAt ? Date.parse(a.event.startAt) : Infinity;
        const bMs = b.event?.startAt ? Date.parse(b.event.startAt) : Infinity;
        const aUpcoming = aMs >= nowMs ? 0 : 1;
        const bUpcoming = bMs >= nowMs ? 0 : 1;
        if (aUpcoming !== bUpcoming) return aUpcoming - bUpcoming;
        return aMs - bMs;
      });
    }
    return { ...section, items: sectionItems };
  }).filter((section) => section.items.length > 0);

  return (
    <div className="space-y-4 px-4 pb-6">
      {groupedSections.map((section) => (
        <section
          key={section.category}
          className="rounded-[22px] bg-white px-4 pt-4 pb-3 shadow-xs ring-1 ring-slate-200/70"
        >
          <div className="mb-2 flex items-baseline justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <h2
                className={`text-[15px] font-extrabold tracking-tight ${section.titleClass}`}
              >
                {section.title}
              </h2>
              <p className="text-[11px] text-slate-400">{section.subtitle}</p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500">
              {section.items.length}件
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {section.items.map((item) => (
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
          </div>
        </section>
      ))}

      {pastEvents.length > 0 && (
        <section className="pt-1">
          <button
            type="button"
            onClick={() => setShowPast((v) => !v)}
            className="flex w-full items-center justify-between rounded-2xl bg-white px-4 py-3 text-xs font-semibold text-slate-600 shadow-2xs ring-1 ring-slate-200/70"
          >
            <span>終了済みのイベント（{pastEvents.length}件）</span>
            {showPast ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>

          {showPast && (
            <div className="mt-3 rounded-[22px] bg-white px-4 py-3 shadow-xs ring-1 ring-slate-200/70">
              <div className="divide-y divide-slate-100">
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
            </div>
          )}
        </section>
      )}
    </div>
  );
}
