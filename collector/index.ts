import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { FeedData, FeedItem, SourceStatus } from "../src/types/feed.js";
import { loadPreviousFeed } from "./cache.js";
import {
  applyRetention,
  computeItemId,
  deduplicateRawItems,
  normalizeUrl,
} from "./normalize.js";
import { fetchLeadTextIfShort } from "./parsers/leadText.js";
import {
  parseMsLearnVersioning,
  parseMsLearnWhatsNew,
} from "./parsers/msLearn.js";
import { parseRssOrAtom } from "./parsers/rss.js";
import {
  buildFallbackSummary,
  createDefaultGeminiCaller,
  summarizeItem,
  type GeminiCaller,
} from "./summarize.js";
import type { RawItem, SourceConfig } from "./types.js";

const MAX_NEW_AI_SUMMARIES_PER_RUN = 20;

async function fetchSourceText(
  url: string,
  fetcher: typeof fetch,
): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetcher(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "CopilotStudioDigestBot/1.0 (+personal-reader)",
        Accept: "application/rss+xml, application/atom+xml, text/html, application/xml;q=0.9, */*;q=0.8",
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timeout);
  }
}

async function collectFromSource(
  source: SourceConfig,
  fetcher: typeof fetch,
): Promise<RawItem[]> {
  const body = await fetchSourceText(source.url, fetcher);
  switch (source.type) {
    case "ms-learn-whats-new":
      return parseMsLearnWhatsNew(body, source);
    case "ms-learn-versioning":
      return parseMsLearnVersioning(body, source);
    case "rss":
    case "connpass-atom":
      return parseRssOrAtom(body, source);
  }
}

export async function runCollector(options?: {
  sourcesPath?: string;
  outputPath?: string;
  cacheUrl?: string;
  apiKey?: string;
  fetcher?: typeof fetch;
  caller?: GeminiCaller;
  now?: Date;
}): Promise<FeedData> {
  const sourcesPath =
    options?.sourcesPath ?? resolve(process.cwd(), "collector/sources.json");
  const outputPath =
    options?.outputPath ?? resolve(process.cwd(), "public/data/feed.json");
  const cacheUrl = options?.cacheUrl ?? process.env.FEED_CACHE_URL;
  const apiKey = options?.apiKey ?? process.env.GEMINI_API_KEY ?? "";
  const fetcher = options?.fetcher ?? fetch;
  const now = options?.now ?? new Date();

  const sourcesRaw = await readFile(sourcesPath, "utf-8");
  const allSources = (JSON.parse(sourcesRaw) as SourceConfig[]).filter(
    (s) => s.enabled !== false,
  );

  const previousMap = await loadPreviousFeed(cacheUrl, outputPath, fetcher);

  const settled = await Promise.allSettled(
    allSources.map(async (source) => {
      const items = await collectFromSource(source, fetcher);
      return { source, items };
    }),
  );

  const sourceStatus: SourceStatus[] = [];
  const rawItems: RawItem[] = [];

  settled.forEach((outcome, index) => {
    const source = allSources[index];
    if (outcome.status === "fulfilled") {
      sourceStatus.push({
        id: source.id,
        name: source.name,
        ok: true,
        count: outcome.value.items.length,
      });
      rawItems.push(...outcome.value.items);
    } else {
      const message =
        outcome.reason instanceof Error
          ? outcome.reason.message
          : String(outcome.reason);
      sourceStatus.push({
        id: source.id,
        name: source.name,
        ok: false,
        count: 0,
        error: message,
      });
    }
  });

  const deduped = deduplicateRawItems(rawItems);
  const nowMs = now.getTime();
  deduped.sort((a, b) => {
    const aUpcoming =
      a.event?.startAt && Date.parse(a.event.startAt) >= nowMs ? 1 : 0;
    const bUpcoming =
      b.event?.startAt && Date.parse(b.event.startAt) >= nowMs ? 1 : 0;
    if (aUpcoming !== bUpcoming) return bUpcoming - aUpcoming;
    return (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0);
  });

  const itemsById = new Map<string, FeedItem>();

  // Keep previously cached items that are still within retention window
  for (const [id, cached] of previousMap.entries()) {
    if (!id.startsWith("seed")) {
      itemsById.set(id, cached);
    }
  }

  const sharedCaller =
    options?.caller ?? (apiKey ? createDefaultGeminiCaller(apiKey) : undefined);
  const isLiveGemini = !options?.caller && Boolean(apiKey);
  let newAiCalls = 0;

  for (const raw of deduped) {
    const normalized = normalizeUrl(raw.url);
    const id = computeItemId(raw.uniqueKey ?? normalized);
    const existing = previousMap.get(id);

    if (existing && existing.summarized) {
      itemsById.set(id, existing);
      continue;
    }

    const enrichedSnippet = await fetchLeadTextIfShort(
      normalized,
      raw.contentSnippet,
      180,
      fetcher,
    );
    const enrichedRaw: RawItem = {
      ...raw,
      url: normalized,
      contentSnippet: enrichedSnippet,
    };

    const shouldCallAi =
      Boolean(sharedCaller) && newAiCalls < MAX_NEW_AI_SUMMARIES_PER_RUN;

    if (shouldCallAi && isLiveGemini && newAiCalls > 0) {
      await new Promise((r) => setTimeout(r, 1200));
    }

    const summary = shouldCallAi
      ? await summarizeItem(enrichedRaw, { apiKey, caller: sharedCaller })
      : buildFallbackSummary(enrichedRaw);

    if (shouldCallAi) {
      newAiCalls += 1;
    }

    itemsById.set(id, {
      id,
      title: raw.title,
      titleJa: summary.titleJa,
      url: normalized,
      sourceId: raw.sourceId,
      sourceName: raw.sourceName,
      category: summary.category,
      publishedAt: raw.publishedAt,
      highlightLabel: summary.highlightLabel,
      summaryBullets: summary.summaryBullets,
      tags: summary.tags,
      summarized: summary.summarized,
      event: summary.event,
    });
  }

  const finalItems = applyRetention(Array.from(itemsById.values()), now, 90, 200);

  const feedData: FeedData = {
    generatedAt: now.toISOString(),
    sourceStatus,
    items: finalItems,
  };

  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, JSON.stringify(feedData, null, 2) + "\n", "utf-8");

  return feedData;
}

const isDirectExecution =
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  runCollector()
    .then((data) => {
      const okCount = data.sourceStatus.filter((s) => s.ok).length;
      console.log(
        `Collected ${data.items.length} items (${okCount}/${data.sourceStatus.length} sources ok).`,
      );
    })
    .catch((err) => {
      console.error("Collector failed:", err);
      process.exitCode = 1;
    });
}
