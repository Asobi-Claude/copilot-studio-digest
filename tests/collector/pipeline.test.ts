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
});
