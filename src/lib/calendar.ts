import type { FeedItem } from "../types/feed.js";

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function formatUtcTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

function formatDateOnly(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month - 1, day));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
}

export function buildGoogleCalendarUrl(item: FeedItem): string | null {
  if (item.category !== "event" || !item.event?.startAt) {
    return null;
  }

  const startRaw = item.event.startAt.trim();
  let datesParam = "";

  const dateOnlyMatch = startRaw.match(DATE_ONLY_REGEX);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const startStr = formatDateOnly(year, month, day);
    const endStr = formatDateOnly(year, month, day + 1);
    datesParam = `${startStr}/${endStr}`;
  } else {
    const startMs = Date.parse(startRaw);
    if (Number.isNaN(startMs)) return null;
    const endMsRaw = item.event.endAt ? Date.parse(item.event.endAt) : NaN;
    const endMs =
      !Number.isNaN(endMsRaw) && endMsRaw > startMs
        ? endMsRaw
        : startMs + 60 * 60 * 1000;
    datesParam = `${formatUtcTimestamp(new Date(startMs))}/${formatUtcTimestamp(new Date(endMs))}`;
  }

  const detailsLines = [
    ...item.summaryBullets.map((b) => `・${b}`),
    "",
    `詳細URL: ${item.url}`,
  ];

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: item.titleJa || item.title,
    dates: datesParam,
    details: detailsLines.join("\n"),
  });

  if (item.event.location) {
    params.set("location", item.event.location);
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
