import { Bot, Sparkles } from "lucide-react";
import type { FeedTopic } from "../types/feed";

interface TopicTabsProps {
  selected: FeedTopic;
  onSelect: (topic: FeedTopic) => void;
  counts: Record<FeedTopic, number>;
}

const TOPICS: { id: FeedTopic; label: string; icon: typeof Bot }[] = [
  { id: "copilot", label: "Copilot Studio", icon: Bot },
  { id: "ai", label: "AI動向", icon: Sparkles },
];

export function TopicTabs({ selected, onSelect, counts }: TopicTabsProps) {
  return (
    <div className="px-4 pt-3">
      <div
        role="tablist"
        aria-label="ダイジェストの切り替え"
        className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-200/70 p-1"
      >
        {TOPICS.map((topic) => {
          const Icon = topic.icon;
          const active = selected === topic.id;
          return (
            <button
              key={topic.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(topic.id)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-bold transition ${
                active
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 active:bg-white/50"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{topic.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  active ? "bg-indigo-50 text-indigo-600" : "bg-white/60 text-slate-500"
                }`}
              >
                {counts[topic.id]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
