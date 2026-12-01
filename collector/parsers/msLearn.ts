import * as cheerio from "cheerio";
import type { RawItem, SourceConfig } from "../types.js";

const MONTH_MAP: Record<string, number> = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
};

function parseMonthHeading(text: string): string | null {
  const match = text
    .trim()
    .match(
      /\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+(20\d{2})\b/i,
    );
  if (!match) return null;
  const month = MONTH_MAP[match[1].toLowerCase()];
  const year = Number(match[2]);
  if (!month || !year) return null;
  return new Date(Date.UTC(year, month - 1, 15, 0, 0, 0)).toISOString();
}

function resolveLearnUrl(href: string | undefined, baseUrl: string): string {
  if (!href) return baseUrl;
  try {
    const resolved = new URL(href, baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      return baseUrl;
    }
    return resolved.toString();
  } catch {
    return baseUrl;
  }
}

function parseTableDate(raw: string): string {
  const match = raw.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (!match) return new Date().toISOString();
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return new Date().toISOString();
  }
  return date.toISOString();
}

export function parseMsLearnWhatsNew(
  html: string,
  source: SourceConfig,
): RawItem[] {
  const $ = cheerio.load(html);
  const root = $("main").length ? $("main") : $("body");
  const items: RawItem[] = [];
  const fallbackDate = new Date().toISOString();
  let currentDate = fallbackDate;
  let monthSectionsSeen = 0;
  let inMonthSection = false;

  root.find("h2, ul, ol").each((_, el) => {
    const tag = el.tagName?.toLowerCase();
    if (tag === "h2") {
      const parsed = parseMonthHeading($(el).text());
      if (parsed) {
        currentDate = parsed;
        monthSectionsSeen += 1;
        inMonthSection = true;
      } else {
        inMonthSection = false;
      }
      return;
    }

    if (!inMonthSection || monthSectionsSeen > 4) return;
    if ($(el).closest("nav, .metadata").length > 0) return;

    if (tag === "ul" || tag === "ol") {
      $(el)
        .children("li")
        .each((__, li) => {
          const text = $(li).text().replace(/\s+/g, " ").trim();
          if (text.length < 15) return;
          const firstLink = $(li).find("a[href]").first();
          const linkText = firstLink.text().replace(/\s+/g, " ").trim();
          const url = resolveLearnUrl(firstLink.attr("href"), source.url);
          const title = linkText || text.slice(0, 100);
          const needsUniqueKey =
            url === source.url || url.includes("#");

          items.push({
            title,
            url,
            sourceId: source.id,
            sourceName: source.name,
            defaultCategory: source.defaultCategory,
            publishedAt: currentDate,
            contentSnippet: text.slice(0, 600),
            uniqueKey: needsUniqueKey
              ? `${source.id}|${currentDate}|${title.toLowerCase()}`
              : undefined,
          });
        });
    }
  });

  return items.slice(0, 30);
}

export function parseMsLearnVersioning(
  html: string,
  source: SourceConfig,
): RawItem[] {
  const $ = cheerio.load(html);
  const root = $("main").length ? $("main") : $("body");
  const items: RawItem[] = [];

  root.find("table tbody tr").each((_, tr) => {
    const cells = $(tr)
      .find("td")
      .map((__, td) => $(td).text().replace(/\s+/g, " ").trim())
      .get();

    if (cells.length < 2) return;

    const dateCell = cells.find((c) => /\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(c));
    const publishedAt = dateCell
      ? parseTableDate(dateCell)
      : new Date().toISOString();
    const versionCell = cells[1] || cells[0];
    const notes = cells.slice(2).join(" / ") || cells.join(" - ");
    const firstLink = $(tr).find("a[href]").first();
    const url = firstLink.length
      ? resolveLearnUrl(firstLink.attr("href"), source.url)
      : source.url;

    items.push({
      title: `Copilot Studio Release ${versionCell}`,
      url,
      sourceId: source.id,
      sourceName: source.name,
      defaultCategory: source.defaultCategory,
      publishedAt,
      contentSnippet: notes.slice(0, 600),
      uniqueKey: `${source.id}|${versionCell}`,
    });
  });

  return items.slice(0, 15);
}
