import { XMLParser } from "fast-xml-parser";
import type { EventInfo } from "../../src/types/feed.js";
import type { RawItem, SourceConfig } from "../types.js";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  trimValues: true,
});

function asRecordArray(val: unknown): Record<string, unknown>[] {
  if (!val) return [];
  const arr = Array.isArray(val) ? val : [val];
  return arr.filter(
    (item): item is Record<string, unknown> =>
      Boolean(item) && typeof item === "object",
  );
}

function extractText(val: unknown): string {
  if (typeof val === "string") return val;
  if (typeof val === "number") return String(val);
  if (val && typeof val === "object" && "#text" in val) {
    return String((val as Record<string, unknown>)["#text"] ?? "");
  }
  return "";
}

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n+/g, "\n")
    .trim();
}

function parseConnpassEventInfo(plainText: string): EventInfo | null {
  const dateMatch = plainText.match(
    /開催日時[:：]\s*(\d{4})[/-](\d{1,2})[/-](\d{1,2})\s+(\d{1,2}):(\d{2})(?:\s*[～~-]\s*(?:(\d{4})[/-](\d{1,2})[/-](\d{1,2})\s+)?(\d{1,2}):(\d{2}))?/,
  );
  if (!dateMatch) return null;

  const pad = (n: string) => n.padStart(2, "0");
  const startAt = `${dateMatch[1]}-${pad(dateMatch[2])}-${pad(dateMatch[3])}T${pad(dateMatch[4])}:${dateMatch[5]}:00+09:00`;

  let endAt: string | null = null;
  if (dateMatch[9] && dateMatch[10]) {
    const endYear = dateMatch[6] ?? dateMatch[1];
    const endMonth = pad(dateMatch[7] ?? dateMatch[2]);
    const endDay = pad(dateMatch[8] ?? dateMatch[3]);
    endAt = `${endYear}-${endMonth}-${endDay}T${pad(dateMatch[9])}:${dateMatch[10]}:00+09:00`;
  }

  const locationMatch = plainText.match(/開催場所[:：]\s*([^\n]+)/);
  const location = locationMatch ? locationMatch[1].trim() : null;

  return { startAt, endAt, location };
}

function extractAtomLink(linkField: unknown): string {
  if (typeof linkField === "string") return linkField;
  const links = asRecordArray(linkField);
  for (const link of links) {
    const rel = String(link["@_rel"] ?? "alternate");
    const href = String(link["@_href"] ?? "");
    if (href && rel === "alternate") return href;
  }
  const first = links[0];
  if (first && "@_href" in first) {
    return String(first["@_href"]);
  }
  return "";
}

function matchesKeywords(
  title: string,
  snippet: string,
  keywords?: string[],
): boolean {
  if (!keywords || keywords.length === 0) return true;
  const haystack = `${title} ${snippet}`.toLowerCase();
  return keywords.some((kw) => haystack.includes(kw.toLowerCase()));
}

function safeIsoDate(raw: string): string {
  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) return new Date().toISOString();
  return new Date(ms).toISOString();
}

function isHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function parseRssOrAtom(xml: string, source: SourceConfig): RawItem[] {
  const parsed = parser.parse(xml) as Record<string, unknown>;
  const results: RawItem[] = [];

  const rssChannel = (parsed.rss as Record<string, unknown> | undefined)
    ?.channel as Record<string, unknown> | undefined;
  const atomFeed = parsed.feed as Record<string, unknown> | undefined;

  if (rssChannel) {
    const entries = asRecordArray(rssChannel.item);
    for (const entry of entries) {
      const title = stripHtml(extractText(entry.title));
      const url = extractText(entry.link).trim();
      const rawDesc =
        extractText(entry["content:encoded"]) ||
        extractText(entry.description) ||
        "";
      const snippet = stripHtml(rawDesc).slice(0, 600);
      const publishedAt = safeIsoDate(
        extractText(entry.pubDate) || extractText(entry["dc:date"]),
      );

      if (!title || !url || !isHttpUrl(url)) continue;
      if (!matchesKeywords(title, snippet, source.keywords)) continue;

      results.push({
        title,
        url,
        sourceId: source.id,
        sourceName: source.name,
        defaultCategory: source.defaultCategory,
        publishedAt,
        contentSnippet: snippet,
        event:
          source.type === "connpass-atom"
            ? parseConnpassEventInfo(snippet)
            : null,
      });
    }
  } else if (atomFeed) {
    const entries = asRecordArray(atomFeed.entry);
    for (const entry of entries) {
      const title = stripHtml(extractText(entry.title));
      const url = extractAtomLink(entry.link).trim();
      const rawDesc =
        extractText(entry.summary) || extractText(entry.content) || "";
      const snippet = stripHtml(rawDesc).slice(0, 600);
      const publishedAt = safeIsoDate(
        extractText(entry.published) || extractText(entry.updated),
      );

      if (!title || !url || !isHttpUrl(url)) continue;
      if (!matchesKeywords(title, snippet, source.keywords)) continue;

      results.push({
        title,
        url,
        sourceId: source.id,
        sourceName: source.name,
        defaultCategory: source.defaultCategory,
        publishedAt,
        contentSnippet: snippet,
        event:
          source.type === "connpass-atom"
            ? parseConnpassEventInfo(snippet)
            : null,
      });
    }
  }

  return results;
}
