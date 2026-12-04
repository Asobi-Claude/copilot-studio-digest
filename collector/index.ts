import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  getItemTopic,
  type FeedData,
  type FeedItem,
  type FeedTopic,
  type SourceStatus,
} from "../src/types/feed.js";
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
  isLikelyEnglish,
  summarizeItem,
  translateItemsBatch,
  type GeminiCaller,
} from "./summarize.js";
import type { RawItem, SourceConfig } from "./types.js";

/** Gemini要約の1回あたり上限（タブごと） */
const MAX_NEW_AI_SUMMARIES_PER_TOPIC = 20;
/** 要約上限超過の英語記事をまとめて簡易翻訳する設定 */
const TRANSLATION_BATCH_SIZE = 10;
const MAX_TRANSLATION_BATCHES_PER_RUN = 4;
/** 保持件数の上限（タブごと） */
const MAX_ITEMS_PER_TOPIC = 200;
const RETENTION_DAYS = 90;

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
  const items = parseSourceBody(body, source);
  const topic: FeedTopic = source.topic === "ai" ? "ai" : "copilot";
  const withTopic = items.map((item) => ({ ...item, topic }));

  if (source.maxItems && source.maxItems > 0) {
    withTopic.sort(
      (a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0),
    );
    return withTopic.slice(0, source.maxItems);
  }
  return withTopic;
}

function parseSourceBody(body: string, source: SourceConfig): RawItem[] {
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
  maxSummariesPerTopic?: number;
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

  const maxSummariesPerTopic =
    options?.maxSummariesPerTopic ?? MAX_NEW_AI_SUMMARIES_PER_TOPIC;
  const sharedCaller =
    options?.caller ?? (apiKey ? createDefaultGeminiCaller(apiKey) : undefined);
  const isLiveGemini = !options?.caller && Boolean(apiKey);
  const newAiCalls: Record<FeedTopic, number> = { copilot: 0, ai: 0 };
  let totalAiCalls = 0;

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

    const topic: FeedTopic = raw.topic === "ai" ? "ai" : "copilot";
    const shouldCallAi =
      Boolean(sharedCaller) && newAiCalls[topic] < maxSummariesPerTopic;

    if (shouldCallAi && isLiveGemini && totalAiCalls > 0) {
      await new Promise((r) => setTimeout(r, 1200));
    }

    const summary = shouldCallAi
      ? await summarizeItem(enrichedRaw, { apiKey, caller: sharedCaller })
      : buildFallbackSummary(enrichedRaw);

    if (shouldCallAi) {
      newAiCalls[topic] += 1;
      totalAiCalls += 1;
    }

    // 要約上限を超えたが前回すでに簡易翻訳済みの記事は、その翻訳を維持する
    if (!summary.summarized && existing?.translated) {
      itemsById.set(id, existing);
      continue;
    }

    itemsById.set(id, {
      id,
      title: raw.title,
      titleJa: summary.titleJa,
      url: normalized,
      sourceId: raw.sourceId,
      sourceName: raw.sourceName,
      category: summary.category,
      topic,
      publishedAt: raw.publishedAt,
      highlightLabel: summary.highlightLabel,
      summaryBullets: summary.summaryBullets,
      tags: summary.tags,
      summarized: summary.summarized,
      translated: false,
      event: summary.event,
    });
  }

  // 要約上限を超えた英語記事を10件ずつまとめて簡易翻訳する
  if (sharedCaller) {
    const untranslatedEnglish = Array.from(itemsById.values())
      .filter(
        (item) =>
          !item.summarized &&
          !item.translated &&
          isLikelyEnglish(item.titleJa),
      )
      .sort(
        (a, b) =>
          (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0),
      );

    for (
      let batchIndex = 0;
      batchIndex < MAX_TRANSLATION_BATCHES_PER_RUN;
      batchIndex += 1
    ) {
      const slice = untranslatedEnglish.slice(
        batchIndex * TRANSLATION_BATCH_SIZE,
        (batchIndex + 1) * TRANSLATION_BATCH_SIZE,
      );
      if (slice.length === 0) break;

      if (isLiveGemini && totalAiCalls > 0) {
        await new Promise((r) => setTimeout(r, 1200));
      }

      const translations = await translateItemsBatch(
        slice.map((item) => ({
          id: item.id,
          title: item.title,
          bullet: item.summaryBullets[0] ?? "",
        })),
        { apiKey, caller: sharedCaller },
      );
      totalAiCalls += 1;

      for (const [id, tr] of translations.entries()) {
        const target = itemsById.get(id);
        if (!target) continue;
        itemsById.set(id, {
          ...target,
          titleJa: tr.titleJa,
          summaryBullets: [tr.bulletJa],
          translated: true,
        });
      }
    }
  }

  // タブごとに保持件数を管理し、AI動向の記事がCopilot Studioの記事を押し出さないようにする
  const allItems = Array.from(itemsById.values());
  const finalItems = (["copilot", "ai"] as const)
    .flatMap((topic) =>
      applyRetention(
        allItems.filter((item) => getItemTopic(item) === topic),
        now,
        RETENTION_DAYS,
        MAX_ITEMS_PER_TOPIC,
      ),
    )
    .sort(
      (a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0),
    );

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
      const sumCount = data.items.filter((i) => i.summarized).length;
      const trCount = data.items.filter((i) => i.translated).length;
      console.log(
        `Collected ${data.items.length} items (${okCount}/${data.sourceStatus.length} sources ok, summarized=${sumCount}, translated=${trCount}).`,
      );
    })
    .catch((err) => {
      console.error("Collector failed:", err);
      process.exitCode = 1;
    });
}
