import type { FeedTopic } from "../types/feed.js";

export interface UserLocalState {
  readIds: string[];
  bookmarkedIds: string[];
}

const STORAGE_KEY = "copilot-studio-digest:user-state:v1";

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(value.filter((item): item is string => typeof item === "string" && item.length > 0)),
  );
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | undefined {
  try {
    const g = globalThis as { localStorage?: StorageLike };
    return g.localStorage;
  } catch {
    return undefined;
  }
}

export function loadUserState(
  storage: Pick<StorageLike, "getItem"> | undefined = getDefaultStorage(),
): UserLocalState {
  if (!storage) return { readIds: [], bookmarkedIds: [] };
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { readIds: [], bookmarkedIds: [] };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") {
      return { readIds: [], bookmarkedIds: [] };
    }
    return {
      readIds: toStringArray(parsed.readIds),
      bookmarkedIds: toStringArray(parsed.bookmarkedIds),
    };
  } catch {
    return { readIds: [], bookmarkedIds: [] };
  }
}

export function saveUserState(
  state: UserLocalState,
  storage: Pick<StorageLike, "setItem"> | undefined = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        readIds: toStringArray(state.readIds),
        bookmarkedIds: toStringArray(state.bookmarkedIds),
      }),
    );
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

export function exportBookmarksJson(bookmarkedIds: string[]): string {
  return JSON.stringify(
    {
      app: "copilot-studio-digest",
      version: 1,
      exportedAt: new Date().toISOString(),
      bookmarkedIds: toStringArray(bookmarkedIds),
    },
    null,
    2,
  );
}

export function parseImportedBookmarksJson(json: string): string[] | null {
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.bookmarkedIds)) {
      return null;
    }
    return toStringArray(parsed.bookmarkedIds);
  } catch {
    return null;
  }
}

const TOPIC_STORAGE_KEY = "copilot-studio-digest:selected-topic:v1";

/** 最後に開いていたダイジェスト（Copilot Studio / AI動向）を読み込む */
export function loadSelectedTopic(
  storage: Pick<StorageLike, "getItem"> | undefined = getDefaultStorage(),
): FeedTopic {
  try {
    return storage?.getItem(TOPIC_STORAGE_KEY) === "ai" ? "ai" : "copilot";
  } catch {
    return "copilot";
  }
}

export function saveSelectedTopic(
  topic: FeedTopic,
  storage: Pick<StorageLike, "setItem"> | undefined = getDefaultStorage(),
): void {
  try {
    storage?.setItem(TOPIC_STORAGE_KEY, topic);
  } catch {
    // ストレージが使えない環境では保存しない
  }
}
