import { RefreshCw, Search, WifiOff, X } from "lucide-react";

interface HeaderProps {
  generatedAt?: string;
  isOffline: boolean;
  query: string;
  onQueryChange: (val: string) => void;
  unreadOnly: boolean;
  onToggleUnreadOnly: () => void;
  onReload: () => void;
  showSearch: boolean;
}

function formatUpdatedAt(iso?: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("ja-JP", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function Header({
  generatedAt,
  isOffline,
  query,
  onQueryChange,
  unreadOnly,
  onToggleUnreadOnly,
  onReload,
  showSearch,
}: HeaderProps) {
  const updatedLabel = formatUpdatedAt(generatedAt);

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-slate-100/95 backdrop-blur">
      <div className="mx-auto max-w-lg px-4 pt-3 pb-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <img
              src="./icons/icon-192.png"
              alt="Copilot Studio Digest"
              className="h-9 w-9 rounded-xl shadow-xs"
            />
            <div>
              <h1 className="text-lg leading-tight font-extrabold tracking-tight text-slate-900">
                今日のダイジェスト
              </h1>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] font-medium text-slate-500">
                <span>Copilot Studio</span>
                {updatedLabel && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span>{updatedLabel} 更新</span>
                  </>
                )}
                {isOffline && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                    <WifiOff className="h-3 w-3" />
                    オフライン
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onReload}
            aria-label="最新データを再読み込み"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-600 shadow-2xs active:scale-95 active:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        {showSearch && (
          <div className="mt-2.5 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder="キーワード・エージェント名で検索"
                className="w-full rounded-xl border border-slate-200/80 bg-white py-2 pr-8 pl-9 text-sm text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => onQueryChange("")}
                  aria-label="検索をクリア"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleUnreadOnly}
              className={`shrink-0 rounded-xl border px-3 py-2 text-xs font-semibold shadow-2xs transition ${
                unreadOnly
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200/80 bg-white text-slate-600"
              }`}
            >
              未読のみ
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
