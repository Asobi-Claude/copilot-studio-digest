# Copilot Studio Digest Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a personal mobile-first PWA that daily collects Microsoft Copilot Studio updates (Microsoft Learn, official blog, Zenn, Qiita, note, connpass, Google News), summarizes them into Japanese via Gemini API, caches them offline, and exports events to Google Calendar in one tap.

**Architecture:** A TypeScript Node.js collector runs daily on GitHub Actions, reads the previously deployed `feed.json` for incremental caching, fetches and normalizes items across configurable sources in `collector/sources.json`, summarizes new items with Gemini API (with graceful fallback), and writes `public/data/feed.json`. A Vite + React + TypeScript PWA (`vite-plugin-pwa`) serves the mobile UI on GitHub Pages via `actions/deploy-pages` (keeping `main` free of bot commits), stores read/bookmark state in `localStorage`, and opens Google Calendar template URLs with zero OAuth.

**Tech Stack:** Vite, React 19, TypeScript, Tailwind CSS v4, `vite-plugin-pwa`, Vitest, Node.js 22 (`tsx`), `cheerio`, `fast-xml-parser`, `@google/genai`, GitHub Actions + GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-01-copilot-studio-digest-design.md`

## Global Constraints

- Personal use only; ¥0 running cost on public GitHub repository + public GitHub Pages + GitHub Actions + Gemini API free tier.
- Microsoft Learn (`whats-new` and `publication/versioning`) is a mandatory source; `note` is included via Google News `site:note.com "Copilot Studio"` RSS plus optional creator/magazine RSS in `sources.json`.
- Categories are fixed to `"feature" | "usecase" | "event" | "news"`.
- Google Calendar integration uses `https://calendar.google.com/calendar/render?action=TEMPLATE&...` with zero OAuth.
- Secrets (`GEMINI_API_KEY`, optional `CONNPASS_API_KEY`) live only in `.env` / GitHub Actions Secrets and never enter the frontend bundle.
- Never render untrusted external HTML via `innerHTML` / `dangerouslySetInnerHTML`, never store/republish full scraped article text, and validate outbound URLs (`http:`/`https:` only, no private/loopback IPs) before transient fetches.

## Review Focus

1. **Duplicate articles with tracking params (`utm_*`, trailing slash)** -> `normalizeUrl()` must canonicalize URLs before ID hashing so duplicates are merged and not re-summarized (`Task 2`).
2. **Single failing source (HTTP 500, timeout, malformed HTML)** -> Collector must catch per-source errors, mark `ok: false` in `sourceStatus`, and continue publishing remaining sources (`Task 4`).
3. **Gemini API failure (missing key, HTTP 429, malformed JSON)** -> Summarizer must fall back to original title + excerpt with `summarized: false` without failing the build (`Task 4`).
4. **Partial or date-only event timestamps (`endAt` missing or `YYYY-MM-DD`)** -> Google Calendar URL builder must default `endAt` to `startAt + 1h` or use all-day `YYYYMMDD/YYYYMMDD` format without `NaN` (`Task 5`).
5. **Corrupted `localStorage` or malformed bookmark import JSON** -> Storage helpers must recover safely and reject invalid imports without overwriting existing bookmarks (`Task 5`).

---

## File Structure

- `package.json`, `tsconfig.json`, `tsconfig.collector.json`, `vite.config.ts`, `index.html`, `.env.example`, `.gitignore` — build, PWA Workbox config, Vitest config.
- `src/types/feed.ts` — shared TypeScript types for `FeedData`, `FeedItem`, `FeedCategory`, `EventInfo`, `SourceStatus`.
- `collector/sources.json` — editable source list (MS Learn x2, MS Blog, Zenn, Qiita, note, connpass, Google News).
- `collector/types.ts`, `collector/normalize.ts`, `collector/cache.ts` — raw item types, URL canonicalization, ID hashing, dedupe, retention, previous `feed.json` fetch.
- `collector/parsers/msLearn.ts`, `collector/parsers/rss.ts`, `collector/parsers/leadText.ts` — HTML parser, RSS/Atom parser, safe transient lead-text fetcher.
- `collector/summarize.ts`, `collector/index.ts` — Gemini structured JSON summarizer and fault-isolated pipeline runner.
- `src/lib/calendar.ts`, `src/lib/storage.ts`, `src/lib/filterFeed.ts` — pure frontend logic.
- `src/hooks/useFeed.ts`, `src/hooks/useUserState.ts` — data & local state hooks.
- `src/components/{Header,CategoryTabs,FeedCard,FeedList,SavedView,SettingsView,BottomNav}.tsx`, `src/App.tsx`, `src/main.tsx`, `src/index.css` — mobile-first PWA UI.
- `.github/workflows/deploy.yml`, `README.md` — daily CI/CD + setup docs.

---

### Task 1: Project Scaffolding, Shared Types & PWA Config

**Files:**
- Create: `package.json`, `tsconfig.json`, `tsconfig.collector.json`, `vite.config.ts`, `index.html`, `.env.example`, `.gitignore`
- Create: `src/types/feed.ts`
- Create: `public/icons/icon-192.svg`, `public/icons/icon-512.svg`, `public/data/feed.json`
- Test: `tests/shared/types.test.ts`

**Interfaces:**
- Produces in `src/types/feed.ts`:
  - `export type FeedCategory = "feature" | "usecase" | "event" | "news";`
  - `export interface EventInfo { startAt: string; endAt?: string | null; location?: string | null; }`
  - `export interface FeedItem { id: string; title: string; titleJa: string; url: string; sourceId: string; sourceName: string; category: FeedCategory; publishedAt: string; highlightLabel: string; summaryBullets: string[]; tags: string[]; summarized: boolean; event: EventInfo | null; }`
  - `export interface SourceStatus { id: string; name: string; ok: boolean; count: number; error?: string; }`
  - `export interface FeedData { generatedAt: string; sourceStatus: SourceStatus[]; items: FeedItem[]; }`

- [ ] **Step 1: Initialize project files and install dependencies**
  Create `package.json` with scripts (`dev`, `build`, `preview`, `test`, `typecheck`, `collect`) and dependencies (`react`, `react-dom`, `lucide-react`, `cheerio`, `fast-xml-parser`, `@google/genai`; devDeps: `vite`, `@vitejs/plugin-react`, `vite-plugin-pwa`, `tailwindcss`, `@tailwindcss/vite`, `typescript`, `tsx`, `vitest`, `@types/react`, `@types/react-dom`, `@types/node`). Configure `vite.config.ts` with `base: "./"`, React, Tailwind, and `VitePWA` (`registerType: "autoUpdate"`, manifest name `"Copilot Studio Digest"`, `display: "standalone"`, Workbox `runtimeCaching` with `NetworkFirst` for `/data\/feed\.json$/`). Add `.gitignore` and `.env.example`. Run `npm install`.

- [ ] **Step 2: Create `src/types/feed.ts`, PWA icons, and seed `public/data/feed.json`**
  Define the exact interfaces listed in **Interfaces** above. Add a valid seed `public/data/feed.json` containing 4 representative sample items (one per category: MS Learn feature, Zenn usecase, connpass event with `startAt`/`endAt`, and note news) so local dev renders immediately.

- [ ] **Step 3: Write and run a smoke test for the seed feed schema**
  In `tests/shared/types.test.ts`, load `public/data/feed.json` and assert `generatedAt` is ISO-like, `sourceStatus` is non-empty, and every item has valid `category` and required fields.
  Run: `npm test` -> Expected: PASS.

- [ ] **Step 4: Initialize git repo and commit**
  Run `git init` (if not already a repo), `git add .`, and `git commit -m "chore: scaffold PWA project and shared feed types"`.

---

### Task 2: Collector Core — URL Normalization, Deduplication, Retention & Cache

**Files:**
- Create: `collector/types.ts`, `collector/normalize.ts`, `collector/cache.ts`
- Test: `tests/collector/normalize.test.ts`

**Interfaces:**
- Consumes: `FeedData`, `FeedItem`, `FeedCategory`, `EventInfo` from `../src/types/feed.js`
- Produces in `collector/types.ts`:
  - `export type SourceType = "ms-learn-whats-new" | "ms-learn-versioning" | "rss" | "connpass-atom";`
  - `export interface SourceConfig { id: string; name: string; type: SourceType; url: string; defaultCategory: FeedCategory; keywords?: string[]; enabled?: boolean; }`
  - `export interface RawItem { title: string; url: string; sourceId: string; sourceName: string; defaultCategory: FeedCategory; publishedAt: string; contentSnippet: string; event?: EventInfo | null; }`
- Produces in `collector/normalize.ts`:
  - `export function normalizeUrl(rawUrl: string): string`
  - `export function computeItemId(normalizedUrl: string): string` (16-char lowercase hex SHA-256 prefix)
  - `export function deduplicateRawItems(items: RawItem[]): RawItem[]`
  - `export function applyRetention(items: FeedItem[], now: Date, maxDays?: number, maxItems?: number): FeedItem[]` (defaults: `maxDays = 90`, `maxItems = 200`)
- Produces in `collector/cache.ts`:
  - `export async function loadPreviousFeed(cacheUrl?: string, fallbackFilePath?: string): Promise<Map<string, FeedItem>>`

- [ ] **Step 1: Write failing tests in `tests/collector/normalize.test.ts`**
  Cover:
  1. `normalizeUrl` strips `utm_source`, `utm_medium`, `utm_campaign`, `fbclid`, hash fragments, and trailing slashes while preserving meaningful query params (`?id=123`).
  2. `computeItemId` returns identical 16-char hex IDs for URLs that differ only by `utm_*` or trailing slash.
  3. `deduplicateRawItems` keeps the first item when two raw items normalize to the same URL.
  4. `applyRetention` drops items older than 90 days (except upcoming events where `event.startAt >= now`), sorts newest first, and caps total length at 200.
  5. `loadPreviousFeed` returns an empty `Map` on HTTP 404 or missing file (cold-start safety).

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/collector/normalize.test.ts` -> Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `collector/types.ts`, `collector/normalize.ts`, and `collector/cache.ts`**
  Use Node's `node:crypto` `createHash("sha256")` and `URL` class. In `loadPreviousFeed`, try `fetch(cacheUrl)` with a 10s timeout; on non-OK or network error, fall back to reading `fallbackFilePath` if present, else return `new Map()`.

- [ ] **Step 4: Run tests to verify they pass**
  Run: `npx vitest run tests/collector/normalize.test.ts` -> Expected: PASS.

- [ ] **Step 5: Commit**
  `git add collector/types.ts collector/normalize.ts collector/cache.ts tests/collector/normalize.test.ts && git commit -m "feat(collector): add URL normalization, retention, and cache loader"`

---

### Task 3: Source Parsers — Microsoft Learn, RSS/Atom, note & connpass

**Files:**
- Create: `collector/sources.json`
- Create: `collector/parsers/msLearn.ts`, `collector/parsers/rss.ts`, `collector/parsers/leadText.ts`
- Test: `tests/collector/msLearn.test.ts`, `tests/collector/rss.test.ts`

**Interfaces:**
- Consumes: `SourceConfig`, `RawItem` from `../types.js`
- Produces:
  - `export function parseMsLearnWhatsNew(html: string, source: SourceConfig): RawItem[]`
  - `export function parseMsLearnVersioning(html: string, source: SourceConfig): RawItem[]`
  - `export function parseRssOrAtom(xml: string, source: SourceConfig): RawItem[]`
  - `export function isSafePublicUrl(rawUrl: string): boolean`
  - `export async function fetchLeadTextIfShort(url: string, currentSnippet: string, minLength?: number): Promise<string>`

- [ ] **Step 1: Write failing tests in `tests/collector/msLearn.test.ts` and `tests/collector/rss.test.ts`**
  - `msLearn.test.ts`:
    - Parses sample Microsoft Learn What's New HTML (`<h2>` month headings + `<h3>` or `<ul><li>` feature entries with relative links) into `RawItem[]` with absolute `https://learn.microsoft.com/...` URLs and `defaultCategory: "feature"`.
    - Parses sample Versioning HTML table/list rows into `RawItem[]` with version title and release date.
  - `rss.test.ts`:
    - Parses RSS 2.0 (Microsoft Tech Community / Zenn / Google News) and Atom 1.0 (Qiita / connpass).
    - Applies case-insensitive `source.keywords` filtering when configured (drops non-matching connpass events).
    - Extracts `event: { startAt, endAt, location }` from connpass Atom summary text (`開催日時: YYYY/MM/DD HH:MM ～ HH:MM`, `開催場所: ...`).
    - `isSafePublicUrl` rejects `file://`, `http://127.0.0.1`, `http://localhost`, `http://169.254.169.254`, and `http://10.0.0.1`, while accepting `https://learn.microsoft.com/...`.

- [ ] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run tests/collector/msLearn.test.ts tests/collector/rss.test.ts` -> Expected: FAIL.

- [ ] **Step 3: Create `collector/sources.json` and implement parsers**
  - `collector/sources.json`: Include all 8 configured sources from the spec:
    1. `ms-learn-whats-new` (`https://learn.microsoft.com/en-us/microsoft-copilot-studio/whats-new`)
    2. `ms-learn-versioning` (`https://learn.microsoft.com/en-us/microsoft-copilot-studio/publication/versioning`)
    3. `ms-copilot-studio-blog` (`https://techcommunity.microsoft.com/t5/s/gxcuf89792/plugins/custom/microsoft/o365/custom-blog-rss?board=CopilotStudioBlog`)
    4. `zenn-copilot-studio` (`https://zenn.dev/topics/copilotstudio/feed`)
    5. `qiita-copilot-studio` (`https://qiita.com/tags/copilotstudio/feed.atom`)
    6. `note-copilot-studio` (`https://news.google.com/rss/search?q=site:note.com+%22Copilot+Studio%22&hl=ja&gl=JP&ceid=JP:ja`)
    7. `connpass-explore` (`https://connpass.com/explore/ja.atom`, `keywords: ["Copilot Studio", "CopilotStudio", "Power Platform", "Microsoft Copilot"]`) and `connpass-jppug` (`https://jppug.connpass.com/ja.atom`, `keywords: ["Copilot"]`)
    8. `google-news-ja` and `google-news-en` for `"Copilot Studio"`
  - Implement `msLearn.ts` with `cheerio`, `rss.ts` with `fast-xml-parser`, and `leadText.ts` with `isSafePublicUrl` check + 5s timeout + stripping HTML tags to max 600 chars in memory only.

- [ ] **Step 4: Run tests to verify they pass**
  Run: `npx vitest run tests/collector/msLearn.test.ts tests/collector/rss.test.ts` -> Expected: PASS.

- [ ] **Step 5: Commit**
  `git add collector/sources.json collector/parsers tests/collector/msLearn.test.ts tests/collector/rss.test.ts && git commit -m "feat(collector): add MS Learn, RSS/Atom, note, and connpass parsers"`

---

### Task 4: Gemini Japanese Summarizer & Collector Pipeline Orchestrator

**Files:**
- Create: `collector/summarize.ts`, `collector/index.ts`
- Test: `tests/collector/summarize.test.ts`, `tests/collector/pipeline.test.ts`

**Interfaces:**
- Consumes: `RawItem`, `SourceConfig` (`collector/types.ts`), `normalizeUrl`, `computeItemId`, `deduplicateRawItems`, `applyRetention` (`collector/normalize.ts`), `loadPreviousFeed` (`collector/cache.ts`), parsers (`collector/parsers/*`).
- Produces in `collector/summarize.ts`:
  - `export interface SummaryResult { titleJa: string; category: FeedCategory; highlightLabel: string; summaryBullets: string[]; tags: string[]; event: EventInfo | null; summarized: boolean; }`
  - `export type GeminiCaller = (prompt: string) => Promise<string>;`
  - `export async function summarizeItem(item: RawItem, options?: { apiKey?: string; caller?: GeminiCaller }): Promise<SummaryResult>`
  - `export function buildFallbackSummary(item: RawItem): SummaryResult`
- Produces in `collector/index.ts`:
  - `export async function runCollector(options?: { sourcesPath?: string; outputPath?: string; cacheUrl?: string; apiKey?: string; fetcher?: typeof fetch; caller?: GeminiCaller }): Promise<FeedData>`

- [ ] **Step 1: Write failing tests in `tests/collector/summarize.test.ts` and `tests/collector/pipeline.test.ts`**
  - `summarize.test.ts`:
    - When `caller` returns valid structured JSON, `summarizeItem` returns `summarized: true`, Japanese `titleJa`, validated `category`, 2–3 `summaryBullets`, max 3 `tags`.
    - When `apiKey` is empty/undefined, returns `buildFallbackSummary(item)` with `summarized: false`.
    - When `caller` throws (e.g., HTTP 429) or returns malformed/non-JSON text, returns `buildFallbackSummary(item)` with `summarized: false` without throwing.
  - `pipeline.test.ts`:
    - Given 2 sources where Source 1 succeeds and Source 2 fails (HTTP 500), `runCollector` resolves with `sourceStatus` showing `ok: true` for Source 1 and `ok: false` for Source 2, and still outputs Source 1's items.
    - When an item's ID exists in the previous cached feed with `summarized: true`, `caller` is NOT invoked for that item (incremental cache reuse).

- [ ] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run tests/collector/summarize.test.ts tests/collector/pipeline.test.ts` -> Expected: FAIL.

- [ ] **Step 3: Implement `collector/summarize.ts` and `collector/index.ts`**
  - In `summarize.ts`: Use `@google/genai` (`gemini-2.5-flash` with `responseMimeType: "application/json"`), instructing it to output Japanese summary focusing on `"何ができるようになったか"` for `feature`, `"作ったエージェント"` for `usecase`, `"イベント概要"` for `event`, and `"ポイント"` for `news`. Validate parsed JSON fields before returning; any error falls back to `buildFallbackSummary`.
  - In `index.ts`: Load `sources.json`, fetch enabled sources with `Promise.allSettled`, dedupe, reuse cached `summarized: true` items, summarize new items with gentle concurrency/rate-limit spacing (e.g., max 15 new AI summaries per run to stay well within free-tier RPM/RPD, rest fall back cleanly and get picked up next run), apply retention, and write `public/data/feed.json`. Also execute `runCollector()` when invoked directly via `npm run collect`.

- [ ] **Step 4: Run tests to verify they pass**
  Run: `npx vitest run tests/collector/summarize.test.ts tests/collector/pipeline.test.ts` -> Expected: PASS.

- [ ] **Step 5: Commit**
  `git add collector/summarize.ts collector/index.ts tests/collector/summarize.test.ts tests/collector/pipeline.test.ts && git commit -m "feat(collector): add Gemini summarizer with fallback and fault-isolated pipeline"`

---

### Task 5: Frontend Pure Logic — Google Calendar URL, Storage & Feed Filtering

**Files:**
- Create: `src/lib/calendar.ts`, `src/lib/storage.ts`, `src/lib/filterFeed.ts`
- Test: `tests/shared/calendar.test.ts`, `tests/shared/storage.test.ts`, `tests/shared/filterFeed.test.ts`

**Interfaces:**
- Consumes: `FeedItem`, `FeedCategory` from `../types/feed`
- Produces in `src/lib/calendar.ts`:
  - `export function buildGoogleCalendarUrl(item: FeedItem): string | null`
- Produces in `src/lib/storage.ts`:
  - `export interface UserLocalState { readIds: string[]; bookmarkedIds: string[]; }`
  - `export function loadUserState(storage?: Pick<Storage, "getItem">): UserLocalState`
  - `export function saveUserState(state: UserLocalState, storage?: Pick<Storage, "setItem">): void`
  - `export function exportBookmarksJson(bookmarkedIds: string[]): string`
  - `export function parseImportedBookmarksJson(json: string): string[] | null`
- Produces in `src/lib/filterFeed.ts`:
  - `export interface FeedFilterOptions { category: FeedCategory | "all"; query: string; unreadOnly: boolean; readIds: Set<string>; now?: Date; }`
  - `export interface FilteredFeedResult { primary: FeedItem[]; pastEvents: FeedItem[]; }`
  - `export function filterAndSortFeed(items: FeedItem[], options: FeedFilterOptions): FilteredFeedResult`

- [ ] **Step 1: Write failing tests in `tests/shared/calendar.test.ts`, `storage.test.ts`, `filterFeed.test.ts`**
  - `calendar.test.ts`:
    - Returns `null` for non-event items or items without `event.startAt`.
    - Formats timed event with `startAt` + `endAt` into `https://calendar.google.com/calendar/render?action=TEMPLATE&...` with UTC `YYYYMMDDTHHMMSSZ/YYYYMMDDTHHMMSSZ`, title, summary+URL in `details`, and `location`.
    - When `endAt` is missing on a timed event, defaults `endAt` to `startAt + 1 hour`.
    - When `startAt` is date-only (`"2026-12-10"`), formats all-day `20261210/20261211` without `NaN`.
  - `storage.test.ts`:
    - Recovers with empty arrays when `localStorage` contains invalid JSON or wrong shape.
    - Round-trips `exportBookmarksJson` -> `parseImportedBookmarksJson`.
    - Returns `null` for malformed JSON or non-array payloads on import (so caller never wipes existing bookmarks).
  - `filterFeed.test.ts`:
    - Filters by category, case-insensitive query (matches `titleJa`, `title`, `summaryBullets`, `tags`, `sourceName`), and `unreadOnly`.
    - When `category === "event"`, puts upcoming events (`startAt >= now`) in `primary` sorted ascending by `startAt` (soonest first), and ended events (`startAt < now`) in `pastEvents` sorted descending.

- [ ] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run tests/shared/calendar.test.ts tests/shared/storage.test.ts tests/shared/filterFeed.test.ts` -> Expected: FAIL.

- [ ] **Step 3: Implement `src/lib/calendar.ts`, `src/lib/storage.ts`, `src/lib/filterFeed.ts`**
  Use `URLSearchParams` in `calendar.ts` so Japanese titles, newlines, and URLs are cleanly encoded. Guard `localStorage` access against `SyntaxError` / quota errors.

- [ ] **Step 4: Run tests to verify they pass**
  Run: `npx vitest run tests/shared/` -> Expected: PASS.

- [ ] **Step 5: Commit**
  `git add src/lib tests/shared && git commit -m "feat(app): add Google Calendar URL builder, storage, and feed filtering"`

---

### Task 6: Mobile-First PWA UI & Offline Support

**Files:**
- Create: `src/hooks/useFeed.ts`, `src/hooks/useUserState.ts`
- Create: `src/components/Header.tsx`, `src/components/CategoryTabs.tsx`, `src/components/FeedCard.tsx`, `src/components/FeedList.tsx`, `src/components/SavedView.tsx`, `src/components/SettingsView.tsx`, `src/components/BottomNav.tsx`
- Create: `src/App.tsx`, `src/main.tsx`, `src/index.css`

**Interfaces:**
- Consumes: `FeedData`, `FeedItem`, `FeedCategory` (`src/types/feed.ts`), `buildGoogleCalendarUrl` (`src/lib/calendar.ts`), `loadUserState`, `saveUserState`, `exportBookmarksJson`, `parseImportedBookmarksJson` (`src/lib/storage.ts`), `filterAndSortFeed` (`src/lib/filterFeed.ts`).

- [ ] **Step 1: Implement `src/hooks/useFeed.ts` and `src/hooks/useUserState.ts`**
  - `useFeed`: Fetches `./data/feed.json` (served from Workbox `NetworkFirst` cache when offline), exposes `{ data, loading, error, isOffline, reload }`, and listens to `online`/`offline` window events.
  - `useUserState`: Manages `readIds` and `bookmarkedIds` via `storage.ts`, exposing `toggleRead`, `toggleBookmark`, `clearRead`, `importBookmarks`, `exportBookmarks`.

- [ ] **Step 2: Build mobile-first components and styling (`src/index.css`, `src/components/*`, `src/App.tsx`, `src/main.tsx`)**
  - Visual polish: Clean, high-contrast Japanese mobile reader aesthetic (crisp typography, `max-w-lg mx-auto`, safe-area bottom padding `pb-20`, distinct subtle category color pills: 新機能=indigo, エージェント事例=emerald, イベント=amber, ニュース=slate).
  - `Header`: Title, relative/formatted `generatedAt` timestamp, offline pill badge when offline, search input with clear button, and "未読のみ" toggle.
  - `CategoryTabs`: Horizontally scrollable chip bar (`すべて` / `新機能` / `エージェント事例` / `イベント` / `ニュース`) with item counts.
  - `FeedCard`: Category badge, source name, published/event date, Japanese `titleJa`, highlighted callout box showing `highlightLabel` + `summaryBullets`, tags, bookmark toggle (☆/★), read toggle, "元記事を開く" (`target="_blank" rel="noopener noreferrer"`), and for events: prominent **"Googleカレンダーに追加"** button using `buildGoogleCalendarUrl(item)`.
  - `FeedList`: Renders `primary` items; when `pastEvents.length > 0`, renders a collapsible "終了済みのイベント (N件)" disclosure at the bottom.
  - `SavedView`: Lists bookmarked items with category filter and empty-state prompt.
  - `SettingsView`: Shows `generatedAt`, per-source status list (`sourceStatus` with ok/error badge and item count), "既読をすべてリセット" button, bookmark JSON export (download) & import (file picker with feedback message), and concise iPhone (Safari) / Android (Chrome) "ホーム画面に追加" steps.
  - `BottomNav`: Fixed bottom tab bar (`フィード` / `保存済み` / `設定`) with saved count badge.
  - `main.tsx`: Registers PWA service worker (`virtual:pwa-register`).

- [ ] **Step 3: Verify typecheck, unit tests, and production PWA build**
  Run: `npm run typecheck && npm test && npm run build`
  Expected: Zero TypeScript errors, all tests PASS, and `dist/sw.js` + `dist/manifest.webmanifest` generated.

- [ ] **Step 4: Commit**
  `git add src index.html && git commit -m "feat(ui): build mobile-first PWA reader with Google Calendar export and offline support"`

---

### Task 7: GitHub Actions Daily Pipeline, Live Smoke Test & Setup README

**Files:**
- Create: `.github/workflows/deploy.yml`
- Create: `README.md`

- [ ] **Step 1: Create `.github/workflows/deploy.yml`**
  - Triggers: `schedule` (`cron: "0 22 * * *"` = 07:00 JST daily), `workflow_dispatch`, and `push` to `main`.
  - Permissions: `contents: read`, `pages: write`, `id-token: write`.
  - Concurrency group `"pages"` with `cancel-in-progress: false`.
  - Steps: checkout -> setup Node 22 with npm cache -> `npm ci` -> run `npm run collect` with `GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}`, `CONNPASS_API_KEY: ${{ secrets.CONNPASS_API_KEY }}`, and `FEED_CACHE_URL: https://${{ github.repository_owner }}.github.io/${{ github.event.repository.name }}/data/feed.json` -> `npm run build` -> `actions/configure-pages@v5` -> `actions/upload-pages-artifact@v3` (`path: dist`) -> `actions/deploy-pages@v4`.
  - Security: Never interpolate untrusted PR/issue event fields in `run:` blocks.

- [ ] **Step 2: Write concise Japanese `README.md`**
  Include:
  1. GitHub リポジトリ作成 & GitHub Pages 有効化（Source: **GitHub Actions**）の手順
  2. `GEMINI_API_KEY`（Google AI Studio 無料枠）を GitHub Secrets に登録する手順
  3. 情報源（note の著者RSSや他ブログ）を `collector/sources.json` に追加する方法
  4. iPhone / Android でホーム画面に追加する方法
  5. ローカル開発コマンド（`npm run collect`, `npm run dev`, `npm test`）

- [ ] **Step 3: Run full verification suite**
  Run: `npm run typecheck && npm test && npm run build`
  Expected: All pass cleanly.

- [ ] **Step 4: Commit**
  `git add .github/workflows/deploy.yml README.md && git commit -m "ci: add daily collect and GitHub Pages deploy workflow with setup guide"`
