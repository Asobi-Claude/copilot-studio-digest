import type { FeedCategory, FeedTopic } from "../types/feed";

export type CategoryFilter = FeedCategory | "all";

interface CategoryTabsProps {
  selected: CategoryFilter;
  onSelect: (category: CategoryFilter) => void;
  counts: Record<CategoryFilter, number>;
  /** 指定するとタブ名をそのダイジェスト向けにする（未指定は汎用の名前） */
  topic?: FeedTopic;
}

const COPILOT_TABS: { id: CategoryFilter; label: string }[] = [
  { id: "all", label: "すべて" },
  { id: "feature", label: "新機能" },
  { id: "usecase", label: "エージェント事例" },
  { id: "event", label: "勉強会・イベント" },
  { id: "news", label: "ニュース" },
];

const AI_TABS: { id: CategoryFilter; label: string }[] = [
  { id: "all", label: "すべて" },
  { id: "feature", label: "新モデル・発表" },
  { id: "usecase", label: "技術・研究" },
  { id: "news", label: "ニュース" },
  { id: "event", label: "イベント" },
];

const GENERIC_TABS: { id: CategoryFilter; label: string }[] = [
  { id: "all", label: "すべて" },
  { id: "feature", label: "新機能・発表" },
  { id: "usecase", label: "事例・技術" },
  { id: "event", label: "イベント" },
  { id: "news", label: "ニュース" },
];

function getTabs(topic?: FeedTopic) {
  if (topic === "copilot") return COPILOT_TABS;
  if (topic === "ai") return AI_TABS;
  return GENERIC_TABS;
}

export function CategoryTabs({
  selected,
  onSelect,
  counts,
  topic,
}: CategoryTabsProps) {
  const tabs = getTabs(topic);
  return (
    <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-2.5">
      {tabs.map((tab) => {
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
