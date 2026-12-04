import { useEffect, useMemo, useState } from "react";
import { BottomNav, type NavTab } from "./components/BottomNav";
import { CategoryTabs, type CategoryFilter } from "./components/CategoryTabs";
import { FeedList } from "./components/FeedList";
import { Header } from "./components/Header";
import { SavedView } from "./components/SavedView";
import { SettingsView } from "./components/SettingsView";
import { TopicTabs } from "./components/TopicTabs";
import { useFeed } from "./hooks/useFeed";
import { useUserState } from "./hooks/useUserState";
import { filterAndSortFeed } from "./lib/filterFeed";
import { loadSelectedTopic, saveSelectedTopic } from "./lib/storage";
import { getItemTopic, type FeedTopic } from "./types/feed";

export function App() {
  const { data, loading, error, isOffline, reload } = useFeed();
  const userState = useUserState();

  const [activeTab, setActiveTab] = useState<NavTab>("feed");
  const [topic, setTopic] = useState<FeedTopic>(() => loadSelectedTopic());
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [query, setQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);

  const items = useMemo(() => data?.items ?? [], [data]);

  useEffect(() => {
    saveSelectedTopic(topic);
  }, [topic]);

  const topicItems = useMemo(
    () => items.filter((i) => getItemTopic(i) === topic),
    [items, topic],
  );

  const topicCounts = useMemo<Record<FeedTopic, number>>(
    () => ({
      copilot: items.filter((i) => getItemTopic(i) === "copilot").length,
      ai: items.filter((i) => getItemTopic(i) === "ai").length,
    }),
    [items],
  );

  const categoryCounts = useMemo<Record<CategoryFilter, number>>(
    () => ({
      all: topicItems.length,
      feature: topicItems.filter((i) => i.category === "feature").length,
      usecase: topicItems.filter((i) => i.category === "usecase").length,
      event: topicItems.filter((i) => i.category === "event").length,
      news: topicItems.filter((i) => i.category === "news").length,
    }),
    [topicItems],
  );

  const handleTopicChange = (next: FeedTopic) => {
    setTopic(next);
    setCategory("all");
    window.scrollTo({ top: 0 });
  };

  const filtered = useMemo(
    () =>
      filterAndSortFeed(topicItems, {
        category,
        query,
        unreadOnly,
        readIds: userState.readSet,
      }),
    [topicItems, category, query, unreadOnly, userState.readSet],
  );

  return (
    <div className="min-h-screen bg-slate-100 pb-20">
      <Header
        generatedAt={data?.generatedAt}
        isOffline={isOffline}
        query={query}
        onQueryChange={setQuery}
        unreadOnly={unreadOnly}
        onToggleUnreadOnly={() => setUnreadOnly((v) => !v)}
        onReload={reload}
        showSearch={activeTab === "feed"}
      />

      <main className="mx-auto max-w-lg">
        {loading && !data && (
          <div className="space-y-3 px-4 py-6">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white"
              />
            ))}
          </div>
        )}

        {error && !data && (
          <div className="mx-4 my-8 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center text-sm text-rose-800">
            <p className="font-semibold">フィードを読み込めませんでした</p>
            <p className="mt-1 text-xs text-rose-600">{error}</p>
            <button
              type="button"
              onClick={reload}
              className="mt-3 rounded-xl bg-rose-700 px-4 py-2 text-xs font-semibold text-white"
            >
              再試行
            </button>
          </div>
        )}

        {data && activeTab === "feed" && (
          <>
            <TopicTabs
              selected={topic}
              onSelect={handleTopicChange}
              counts={topicCounts}
            />
            <CategoryTabs
              selected={category}
              onSelect={setCategory}
              counts={categoryCounts}
              topic={topic}
            />
            <FeedList
              primary={filtered.primary}
              pastEvents={filtered.pastEvents}
              readSet={userState.readSet}
              bookmarkedSet={userState.bookmarkedSet}
              onToggleRead={userState.toggleRead}
              onMarkRead={userState.markRead}
              onToggleBookmark={userState.toggleBookmark}
              topic={topic}
              emptyMessage={
                query || unreadOnly
                  ? "条件に一致する記事が見つかりませんでした。"
                  : "まだ記事がありません。"
              }
            />
          </>
        )}

        {data && activeTab === "saved" && (
          <SavedView
            items={items}
            readSet={userState.readSet}
            bookmarkedSet={userState.bookmarkedSet}
            onToggleRead={userState.toggleRead}
            onMarkRead={userState.markRead}
            onToggleBookmark={userState.toggleBookmark}
          />
        )}

        {data && activeTab === "settings" && (
          <SettingsView
            generatedAt={data.generatedAt}
            sourceStatus={data.sourceStatus}
            readCount={userState.readCount}
            bookmarkedCount={userState.bookmarkedCount}
            onClearRead={userState.clearRead}
            onExportBookmarks={userState.exportBookmarks}
            onImportBookmarks={userState.importBookmarks}
          />
        )}
      </main>

      <BottomNav
        active={activeTab}
        onChange={setActiveTab}
        savedCount={userState.bookmarkedCount}
      />
    </div>
  );
}

export default App;
