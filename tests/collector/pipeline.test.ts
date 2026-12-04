import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runCollector } from "../../collector/index.js";
import { computeItemId, normalizeUrl } from "../../collector/normalize.js";
import type { FeedData } from "../../src/types/feed.js";

describe("runCollector pipeline", () => {
  it("isolates failing sources and reuses cached summarized items without calling Gemini again", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cs-digest-"));
    const sourcesPath = join(dir, "sources.json");
    const outputPath = join(dir, "feed.json");

    writeFileSync(
      sourcesPath,
      JSON.stringify([
        {
          id: "ok-source",
          name: "Working RSS",
          type: "rss",
          url: "https://example.com/ok.xml",
          defaultCategory: "usecase",
          enabled: true,
        },
        {
          id: "bad-source",
          name: "Broken RSS",
          type: "rss",
          url: "https://example.com/broken.xml",
          defaultCategory: "news",
          enabled: true,
        },
      ]),
    );

    const cachedUrl = "https://example.com/cached-post";
    const cachedId = computeItemId(normalizeUrl(cachedUrl));

    const existingFeed: FeedData = {
      generatedAt: "2026-11-30T00:00:00Z",
      sourceStatus: [],
      items: [
        {
          id: cachedId,
          title: "Cached Post",
          titleJa: "キャッシュ済みの記事",
          url: cachedUrl,
          sourceId: "ok-source",
          sourceName: "Working RSS",
          category: "usecase",
          publishedAt: "2026-11-30T00:00:00Z",
          highlightLabel: "作ったエージェント",
          summaryBullets: ["キャッシュされた要約"],
          tags: ["cached"],
          summarized: true,
          event: null,
        },
      ],
    };
    writeFileSync(outputPath, JSON.stringify(existingFeed));

    const rssXml = `<?xml version="1.0"?>
      <rss version="2.0"><channel>
        <item>
          <title>Cached Post</title>
          <link>${cachedUrl}?utm_source=test</link>
          <pubDate>Mon, 30 Nov 2026 00:00:00 GMT</pubDate>
          <description>This post is already summarized in cache and has enough snippet text to avoid lead fetch over the network in tests.</description>
        </item>
        <item>
          <title>Brand New Agent Case</title>
          <link>https://example.com/new-post</link>
          <pubDate>Tue, 01 Dec 2026 00:00:00 GMT</pubDate>
          <description>Built an autonomous support triage agent using Copilot Studio, SharePoint, and Power Automate to handle daily tickets cleanly and automatically.</description>
        </item>
      </channel></rss>`;

    const fakeFetcher: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("ok.xml")) {
        return new Response(rssXml, { status: 200 });
      }
      return new Response("Server Error", { status: 500 });
    };

    let geminiCalls = 0;
    const fakeCaller = async () => {
      geminiCalls += 1;
      return JSON.stringify({
        titleJa: "新しいエージェント事例",
        category: "usecase",
        highlightLabel: "作ったエージェント",
        summaryBullets: ["問い合わせトリアージを自動化するエージェントを構築"],
        tags: ["トリアージ"],
        event: null,
      });
    };

    const result = await runCollector({
      sourcesPath,
      outputPath,
      apiKey: "test-key",
      fetcher: fakeFetcher,
      caller: fakeCaller,
      now: new Date("2026-12-01T12:00:00Z"),
    });

    expect(geminiCalls).toBe(1);
    expect(result.sourceStatus).toHaveLength(2);
    expect(result.sourceStatus.find((s) => s.id === "ok-source")?.ok).toBe(true);
    expect(result.sourceStatus.find((s) => s.id === "bad-source")?.ok).toBe(false);
    expect(result.items).toHaveLength(2);
    expect(result.items.find((i) => i.id === cachedId)?.titleJa).toBe(
      "キャッシュ済みの記事",
    );

    const written = JSON.parse(readFileSync(outputPath, "utf-8")) as FeedData;
    expect(written.items).toHaveLength(2);
  });

  it("preserves distinct ms-learn-versioning rows across deduplication and prioritizes newest items for AI summary", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cs-digest-ver-"));
    const sourcesPath = join(dir, "sources.json");
    const outputPath = join(dir, "feed.json");

    writeFileSync(
      sourcesPath,
      JSON.stringify([
        {
          id: "ms-learn-versioning",
          name: "MS Learn Versioning",
          type: "ms-learn-versioning",
          url: "https://learn.microsoft.com/en-us/microsoft-copilot-studio/publication/versioning",
          defaultCategory: "feature",
          enabled: true,
        },
        {
          id: "zenn",
          name: "Zenn",
          type: "rss",
          url: "https://zenn.dev/topics/copilotstudio/feed",
          defaultCategory: "usecase",
          enabled: true,
        },
      ]),
    );

    const versioningHtml = `
      <main><table><tbody>
        <tr><td>2026-10-01</td><td>2026.10.1</td><td>Older release notes with enough text to avoid lead fetch over network during unit tests.</td></tr>
        <tr><td>2026-10-15</td><td>2026.10.2</td><td>Second release notes with enough text to avoid lead fetch over network during unit tests.</td></tr>
      </tbody></table></main>
    `;
    const zennRss = `<?xml version="1.0"?><rss version="2.0"><channel>
      <item>
        <title>Newest Zenn Agent</title>
        <link>https://zenn.dev/u/articles/newest</link>
        <pubDate>Tue, 01 Dec 2026 09:00:00 GMT</pubDate>
        <description>Newest article built with Copilot Studio and SharePoint to automate helpdesk responses cleanly in production.</description>
      </item>
    </channel></rss>`;

    const fakeFetcher: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("versioning")) return new Response(versioningHtml, { status: 200 });
      return new Response(zennRss, { status: 200 });
    };

    const summarizedTitles: string[] = [];
    const fakeCaller = async (prompt: string) => {
      const match = prompt.match(/元タイトル:\s*(.+)/);
      if (match) summarizedTitles.push(match[1].trim());
      return JSON.stringify({
        titleJa: match ? match[1].trim() : "要約",
        category: "feature",
        highlightLabel: "何ができるようになったか",
        summaryBullets: ["要約テスト"],
        tags: ["test"],
        event: null,
      });
    };

    const result = await runCollector({
      sourcesPath,
      outputPath,
      apiKey: "test-key",
      fetcher: fakeFetcher,
      caller: fakeCaller,
      now: new Date("2026-12-01T12:00:00Z"),
    });

    expect(result.items).toHaveLength(3);
    expect(summarizedTitles[0]).toBe("Newest Zenn Agent");
  });

  it("tags AI trend sources, caps items per source, and uses the AI trend prompt", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cs-digest-ai-"));
    const sourcesPath = join(dir, "sources.json");
    const outputPath = join(dir, "feed.json");

    writeFileSync(
      sourcesPath,
      JSON.stringify([
        {
          id: "zenn",
          name: "Zenn",
          type: "rss",
          url: "https://example.com/zenn.xml",
          defaultCategory: "usecase",
          enabled: true,
        },
        {
          id: "anthropic-news",
          name: "Anthropic News",
          type: "rss",
          url: "https://example.com/anthropic.xml",
          defaultCategory: "feature",
          topic: "ai",
          maxItems: 2,
          enabled: true,
        },
      ]),
    );

    const longText =
      "This description is long enough to avoid fetching the lead text over the network during unit tests.";
    const zennRss = `<?xml version="1.0"?><rss version="2.0"><channel>
      <item><title>Copilot Agent</title><link>https://zenn.dev/a</link>
      <pubDate>Tue, 01 Dec 2026 09:00:00 GMT</pubDate><description>${longText}</description></item>
    </channel></rss>`;
    const anthropicRss = `<?xml version="1.0"?><rss version="2.0"><channel>
      <item><title>Old post</title><link>https://www.anthropic.com/news/old</link>
      <pubDate>Mon, 23 Nov 2026 00:00:00 GMT</pubDate><description>${longText}</description></item>
      <item><title>Newest model</title><link>https://www.anthropic.com/news/newest</link>
      <pubDate>Tue, 01 Dec 2026 00:00:00 GMT</pubDate><description>${longText}</description></item>
      <item><title>Middle post</title><link>https://www.anthropic.com/news/middle</link>
      <pubDate>Fri, 27 Nov 2026 00:00:00 GMT</pubDate><description>${longText}</description></item>
    </channel></rss>`;

    const fakeFetcher: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("anthropic.xml")) return new Response(anthropicRss, { status: 200 });
      return new Response(zennRss, { status: 200 });
    };

    const aiPrompts: string[] = [];
    const fakeCaller = async (prompt: string) => {
      if (prompt.includes("生成AI業界")) aiPrompts.push(prompt);
      return JSON.stringify({
        titleJa: "要約",
        category: "feature",
        summaryBullets: ["要約テスト"],
        tags: [],
        event: null,
      });
    };

    const result = await runCollector({
      sourcesPath,
      outputPath,
      apiKey: "test-key",
      fetcher: fakeFetcher,
      caller: fakeCaller,
      now: new Date("2026-12-01T12:00:00Z"),
    });

    const aiItems = result.items.filter((i) => i.topic === "ai");
    const copilotItems = result.items.filter((i) => i.topic === "copilot");
    expect(copilotItems).toHaveLength(1);
    expect(aiItems.map((i) => i.url).sort()).toEqual([
      "https://www.anthropic.com/news/middle",
      "https://www.anthropic.com/news/newest",
    ]);
    expect(aiPrompts).toHaveLength(2);
    expect(aiItems[0].highlightLabel).toBe("何が発表されたか");
  });

  it("batch-translates overflow English items when summary cap is exceeded", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cs-digest-tr-"));
    const sourcesPath = join(dir, "sources.json");
    const outputPath = join(dir, "feed.json");

    writeFileSync(
      sourcesPath,
      JSON.stringify([
        {
          id: "anthropic-news",
          name: "Anthropic News",
          type: "rss",
          url: "https://example.com/anthropic.xml",
          defaultCategory: "feature",
          topic: "ai",
          enabled: true,
        },
      ]),
    );

    const rss = `<?xml version="1.0"?><rss version="2.0"><channel>
      <item>
        <title>First English Release</title>
        <link>https://example.com/1</link>
        <pubDate>Fri, 04 Dec 2026 09:00:00 GMT</pubDate>
        <description>This is the first English article with plenty of description text so lead text fetching is skipped cleanly during tests.</description>
      </item>
      <item>
        <title>Second English Article Overflow</title>
        <link>https://example.com/2</link>
        <pubDate>Thu, 03 Dec 2026 09:00:00 GMT</pubDate>
        <description>This second English article exceeds maxSummariesPerTopic=1 and should be translated in a batch call cleanly.</description>
      </item>
    </channel></rss>`;

    const fakeFetcher: typeof fetch = async () => new Response(rss, { status: 200 });
    const fakeCaller = async (prompt: string) => {
      if (prompt.includes("入力データ:")) {
        const jsonPart = prompt.split("入力データ:\n")[1];
        const inputs = JSON.parse(jsonPart) as { id: string; title: string }[];
        return JSON.stringify(
          inputs.map((inp) => ({
            id: inp.id,
            titleJa: `【翻訳】${inp.title}`,
            bulletJa: "日本語に簡易翻訳された概要です。",
          })),
        );
      }
      return JSON.stringify({
        titleJa: "最初の英語リリース要約",
        category: "feature",
        highlightLabel: "何が発表されたか",
        summaryBullets: ["最初の記事の要約です。"],
        tags: ["Claude"],
        event: null,
      });
    };

    const result = await runCollector({
      sourcesPath,
      outputPath,
      apiKey: "test-key",
      fetcher: fakeFetcher,
      caller: fakeCaller,
      now: new Date("2026-12-04T12:00:00Z"),
      maxSummariesPerTopic: 1,
    });

    expect(result.items).toHaveLength(2);
    const summarized = result.items.find((i) => i.summarized);
    const translated = result.items.find((i) => !i.summarized);
    expect(summarized?.titleJa).toBe("最初の英語リリース要約");
    expect(translated?.translated).toBe(true);
    expect(translated?.titleJa).toBe("【翻訳】Second English Article Overflow");
    expect(translated?.summaryBullets[0]).toBe("日本語に簡易翻訳された概要です。");
  });
});
