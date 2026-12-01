import { describe, expect, it } from "vitest";
import {
  exportBookmarksJson,
  loadUserState,
  parseImportedBookmarksJson,
  saveUserState,
} from "../../src/lib/storage.js";

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => {
      store.set(key, val);
    },
  };
}

describe("user local storage", () => {
  it("saves and loads readIds and bookmarkedIds", () => {
    const mem = createMemoryStorage();
    saveUserState({ readIds: ["a"], bookmarkedIds: ["b", "c"] }, mem);
    expect(loadUserState(mem)).toEqual({
      readIds: ["a"],
      bookmarkedIds: ["b", "c"],
    });
  });

  it("recovers safely with empty arrays when storage holds corrupted JSON", () => {
    const mem = createMemoryStorage();
    mem.setItem("copilot-studio-digest:user-state:v1", "{corrupted");
    expect(loadUserState(mem)).toEqual({ readIds: [], bookmarkedIds: [] });
  });

  it("round-trips bookmark export/import and rejects malformed imports with null", () => {
    const exported = exportBookmarksJson(["id1", "id2"]);
    expect(parseImportedBookmarksJson(exported)).toEqual(["id1", "id2"]);
    expect(parseImportedBookmarksJson("not-json")).toBeNull();
    expect(parseImportedBookmarksJson(JSON.stringify({ wrong: true }))).toBeNull();
  });
});
