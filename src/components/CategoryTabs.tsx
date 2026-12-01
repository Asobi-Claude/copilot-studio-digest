import type { FeedCategory } from "../types/feed";

export type CategoryFilter = FeedCategory | "all";

interface CategoryTabsProps {
  selected: CategoryFilter;
  onSelect: (category: CategoryFilter) => void;
  counts: Record<CategoryFilter, number>;
}

const TABS: { id: CategoryFilter; label: string }[] = [
  { id: "all", label: "すべて" },
  { id: "feature", label: "新機能" },
  { id: "usecase", label: "エージェント事例" },
  { id: "event", label: "勉強会・イベント" },
  { id: "news", label: "ニュース" },
];

export function CategoryTabs({
  selected,
  onSelect,
  counts,
}: CategoryTabsProps) {
  return (
    <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-2.5">
      {TABS.map((tab) => {
        const active = selected === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelect(tab.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              active
                ? "bg-slate-900 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-600 active:bg-slate-100"
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                active
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              {counts[tab.id]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
