import { Bookmark, Newspaper, Settings } from "lucide-react";

export type NavTab = "feed" | "saved" | "settings";

interface BottomNavProps {
  active: NavTab;
  onChange: (tab: NavTab) => void;
  savedCount: number;
}

export function BottomNav({ active, onChange, savedCount }: BottomNavProps) {
  const tabs: {
    id: NavTab;
    label: string;
    icon: typeof Newspaper;
    badge?: number;
  }[] = [
    { id: "feed", label: "ダイジェスト", icon: Newspaper },
    {
      id: "saved",
      label: "保存済み",
      icon: Bookmark,
      badge: savedCount > 0 ? savedCount : undefined,
    },
    { id: "settings", label: "設定", icon: Settings },
  ];

  return (
    <nav className="fixed right-0 bottom-0 left-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto grid max-w-lg grid-cols-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = active === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${
                isActive ? "text-indigo-600" : "text-slate-500"
              }`}
            >
              <div className="relative">
                <Icon className="h-5 w-5" />
                {tab.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2.5 inline-flex min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white">
                    {tab.badge}
                  </span>
                )}
              </div>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
