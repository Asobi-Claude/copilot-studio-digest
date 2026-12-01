import { describe, expect, it } from "vitest";
import { parseRssOrAtom } from "../../collector/parsers/rss.js";
import {
  fetchLeadTextIfShort,
  isSafePublicUrl,
} from "../../collector/parsers/leadText.js";
import type { SourceConfig } from "../../collector/types.js";

describe("parseRssOrAtom", () => {
  it("parses RSS 2.0 feeds (e.g. Zenn / Microsoft Blog / Google News)", () => {
    const rss = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0">
        <channel>
          <title>Zenn</title>
          <item>
            <title>Copilot Studioで社内ヘルプデスクエージェントを作る</title>
            <link>https://zenn.dev/example/articles/cs-agent</link>
            <pubDate>Mon, 30 Nov 2026 09:00:00 GMT</pubDate>
            <description>SharePointと連携して自動で回答するエージェントの構築手順です。</description>
          </item>
        </channel>
      </rss>`;

    const source: SourceConfig = {
      id: "zenn",
      name: "Zenn",
      type: "rss",
      url: "https://zenn.dev/topics/copilotstudio/feed",
      defaultCategory: "usecase",
    };

    const items = parseRssOrAtom(rss, source);
    expect(items).toHaveLength(1);
    expect(items[0].title).toContain("社内ヘルプデスクエージェント");
    expect(items[0].url).toBe("https://zenn.dev/example/articles/cs-agent");
    expect(items[0].defaultCategory).toBe("usecase");
  });

  it("filters connpass Atom entries by keywords and extracts event datetime and location", () => {
    const atom = `<?xml version="1.0" encoding="UTF-8"?>
      <feed xmlns="http://www.w3.org/2005/Atom">
        <title>connpass</title>
        <entry>
          <title>Copilot Studio 実践勉強会 #12</title>
          <link rel="alternate" href="https://example.connpass.com/event/12345/"/>
          <published>2026-11-25T10:00:00+09:00</published>
          <summary type="html">開催日時: 2026/12/15 19:00 ～ 21:00&lt;br/&gt;開催場所: オンライン (Teams)&lt;br/&gt;エージェント開発事例のLT大会です。</summary>
        </entry>
        <entry>
          <title>Rust入門もくもく会</title>
          <link rel="alternate" href="https://example.connpass.com/event/99999/"/>
          <published>2026-11-25T10:00:00+09:00</published>
          <summary>Rustを学ぶ会です。</summary>
        </entry>
      </feed>`;

    const source: SourceConfig = {
      id: "connpass",
      name: "connpass",
      type: "connpass-atom",
      url: "https://connpass.com/explore/ja.atom",
      defaultCategory: "event",
      keywords: ["Copilot Studio", "Power Platform"],
    };

    const items = parseRssOrAtom(atom, source);
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("Copilot Studio 実践勉強会 #12");
    expect(items[0].event?.startAt).toBe("2026-12-15T19:00:00+09:00");
    expect(items[0].event?.endAt).toBe("2026-12-15T21:00:00+09:00");
    expect(items[0].event?.location).toBe("オンライン (Teams)");
  });
});

describe("isSafePublicUrl and redirect SSRF guard", () => {
  it("allows public https URLs and blocks loopback, private, IPv6-mapped, and non-http protocols", () => {
    expect(isSafePublicUrl("https://learn.microsoft.com/en-us/microsoft-copilot-studio/whats-new")).toBe(true);
    expect(isSafePublicUrl("file:///etc/passwd")).toBe(false);
    expect(isSafePublicUrl("javascript:alert(1)")).toBe(false);
    expect(isSafePublicUrl("http://localhost:3000/secret")).toBe(false);
    expect(isSafePublicUrl("http://127.0.0.1/admin")).toBe(false);
    expect(isSafePublicUrl("http://[::ffff:127.0.0.1]/admin")).toBe(false);
    expect(isSafePublicUrl("http://[::1]/admin")).toBe(false);
    expect(isSafePublicUrl("http://169.254.169.254/latest/meta-data/")).toBe(false);
    expect(isSafePublicUrl("http://100.64.0.1/internal")).toBe(false);
    expect(isSafePublicUrl("http://10.0.0.5/internal")).toBe(false);
    expect(isSafePublicUrl("http://192.168.1.1/router")).toBe(false);
  });

  it("blocks redirects to private/metadata IPs in fetchLeadTextIfShort", async () => {
    let fetchedInternal = false;
    const fakeFetcher: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("169.254.169.254")) {
        fetchedInternal = true;
        return new Response("SECRET", { status: 200, headers: { "content-type": "text/html" } });
      }
      return new Response(null, {
        status: 302,
        headers: { location: "http://169.254.169.254/latest/meta-data/" },
      });
    };

    const result = await fetchLeadTextIfShort(
      "https://public.example.com/redirect",
      "short",
      180,
      fakeFetcher,
    );
    expect(fetchedInternal).toBe(false);
    expect(result).toBe("short");
  });

  it("rejects non-http(s) links in RSS feeds", () => {
    const rss = `<?xml version="1.0"?>
      <rss version="2.0"><channel>
        <item>
          <title>Bad Link</title>
          <link>javascript:alert(1)</link>
          <description>Malicious</description>
        </item>
      </channel></rss>`;
    const source: SourceConfig = {
      id: "test",
      name: "Test",
      type: "rss",
      url: "https://example.com/feed",
      defaultCategory: "news",
    };
    expect(parseRssOrAtom(rss, source)).toHaveLength(0);
  });
});
