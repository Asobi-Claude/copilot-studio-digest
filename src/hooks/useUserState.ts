import { useCallback, useMemo, useState } from "react";
import {
  exportBookmarksJson,
  loadUserState,
  parseImportedBookmarksJson,
  saveUserState,
  type UserLocalState,
} from "../lib/storage";

export function useUserState() {
  const [state, setState] = useState<UserLocalState>(() => loadUserState());

  const update = useCallback(
    (updater: (prev: UserLocalState) => UserLocalState) => {
      setState((prev) => {
        const next = updater(prev);
        saveUserState(next);
        return next;
      });
    },
    [],
  );

  const readSet = useMemo(() => new Set(state.readIds), [state.readIds]);
  const bookmarkedSet = useMemo(
    () => new Set(state.bookmarkedIds),
    [state.bookmarkedIds],
  );

  const toggleRead = useCallback(
    (id: string) => {
      update((prev) => {
        const exists = prev.readIds.includes(id);
        return {
          ...prev,
          readIds: exists
            ? prev.readIds.filter((item) => item !== id)
            : [...prev.readIds, id],
        };
      });
    },
    [update],
  );

  const markRead = useCallback(
    (id: string) => {
      update((prev) =>
        prev.readIds.includes(id)
          ? prev
          : { ...prev, readIds: [...prev.readIds, id] },
      );
    },
    [update],
  );

  const toggleBookmark = useCallback(
    (id: string) => {
      update((prev) => {
        const exists = prev.bookmarkedIds.includes(id);
        return {
          ...prev,
          bookmarkedIds: exists
            ? prev.bookmarkedIds.filter((item) => item !== id)
            : [id, ...prev.bookmarkedIds],
        };
      });
    },
    [update],
  );

  const clearRead = useCallback(() => {
    update((prev) => ({ ...prev, readIds: [] }));
  }, [update]);

  const exportBookmarks = useCallback(() => {
    return exportBookmarksJson(state.bookmarkedIds);
  }, [state.bookmarkedIds]);

  const importBookmarks = useCallback(
    (json: string): { ok: boolean; count: number } => {
      const parsed = parseImportedBookmarksJson(json);
      if (!parsed) return { ok: false, count: 0 };
      update((prev) => ({
        ...prev,
        bookmarkedIds: Array.from(new Set([...parsed, ...prev.bookmarkedIds])),
      }));
      return { ok: true, count: parsed.length };
    },
    [update],
  );

  return {
    readSet,
    bookmarkedSet,
    readCount: state.readIds.length,
    bookmarkedCount: state.bookmarkedIds.length,
    toggleRead,
    markRead,
    toggleBookmark,
    clearRead,
    exportBookmarks,
    importBookmarks,
  };
}
