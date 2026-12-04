import {
  Bookmark,
  CalendarPlus,
  Check,
  ExternalLink,
  MapPin,
} from "lucide-react";
import { buildGoogleCalendarUrl } from "../lib/calendar";
import type { FeedItem } from "../types/feed";

interface FeedCardProps {
  item: FeedItem;
  isRead: boolean;
  isBookmarked: boolean;
  onToggleRead: (id: string) => void;
  onMarkRead: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  dimmed?: boolean;
}

function formatShortDate(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  return new Intl.DateTimeFormat("ja-JP", {
    month: "numeric",
    day: "numeric",
  }).format(new Date(ms));
}

function formatEventDateTime(startAt: string, endAt?: string | null): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(startAt)) {
    return startAt.replace(/-/g, "/");
  }
  const start = new Date(startAt);
  if (Number.isNaN(start.getTime())) return startAt;

  const datePart = new Intl.DateTimeFormat("ja-JP", {
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(start);

  if (endAt) {
    const end = new Date(endAt);
    if (!Number.isNaN(end.getTime())) {
      const endTime = new Intl.DateTimeFormat("ja-JP", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(end);
      return `${datePart} 〜 ${endTime}`;
    }
  }
  return datePart;
}

function toSafeExternalUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function FeedCard({
  item,
  isRead,
  isBookmarked,
  onToggleRead,
  onMarkRead,
  onToggleBookmark,
  dimmed = false,
}: FeedCardProps) {
  const safeUrl = toSafeExternalUrl(item.url);
  const calendarUrl = buildGoogleCalendarUrl(item);

  return (
    <article
      className={`py-3.5 first:pt-1 last:pb-1 transition ${
        dimmed || isRead ? "opacity-65" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500">
          <span>{item.sourceName}</span>
          <span className="text-slate-300">・</span>
          <time className="font-medium text-slate-400">
            {formatShortDate(item.publishedAt)}
          </time>
          {!item.summarized && (
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                item.translated
                  ? "bg-indigo-50 text-indigo-600"
                  : "bg-slate-100 font-normal text-slate-500"
              }`}
            >
              {item.translated ? "簡易翻訳" : "原文抜粋"}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onToggleBookmark(item.id)}
          aria-label={isBookmarked ? "ブックマーク解除" : "あとで読むに保存"}
          className={`-mt-1 -mr-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition active:scale-90 ${
            isBookmarked
              ? "bg-amber-50 text-amber-500"
              : "text-slate-400 hover:bg-slate-100"
          }`}
        >
          <Bookmark
            className="h-4 w-4"
            fill={isBookmarked ? "currentColor" : "none"}
          />
        </button>
      </div>

      {safeUrl ? (
        <a
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => onMarkRead(item.id)}
          className="mt-1 block text-[15px] leading-snug font-bold text-slate-900 hover:text-indigo-700"
        >
          {item.titleJa}
        </a>
      ) : (
        <h3 className="mt-1 text-[15px] leading-snug font-bold text-slate-900">
          {item.titleJa}
        </h3>
      )}

      {item.title && item.title !== item.titleJa && (
        <p className="mt-0.5 truncate text-[11px] text-slate-400">
          {item.title}
        </p>
      )}

      {item.event?.startAt && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-amber-50/90 px-2.5 py-1.5 text-xs font-semibold text-amber-900">
          <span>
            📅 {formatEventDateTime(item.event.startAt, item.event.endAt)}
          </span>
          {item.event.location && (
            <span className="inline-flex items-center gap-1 font-medium text-amber-800">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              {item.event.location}
            </span>
          )}
        </div>
      )}

      <ul className="mt-2 space-y-1 text-xs leading-relaxed text-slate-600">
        {item.summaryBullets.map((bullet, idx) => (
          <li key={idx} className="flex gap-1.5">
            <span className="text-slate-400">・</span>
            <span>{bullet}</span>
          </li>
        ))}
      </ul>

      {item.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {item.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-slate-500"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {calendarUrl && (
          <a
            href={calendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 active:scale-95"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            <span>Googleカレンダーに追加</span>
          </a>
        )}

        {safeUrl && (
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onMarkRead(item.id)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200/70 active:scale-95"
          >
            <span>元記事を開く</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        )}

        <button
          type="button"
          onClick={() => onToggleRead(item.id)}
          className={`ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
            isRead
              ? "bg-slate-100 text-slate-500"
              : "text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          }`}
        >
          <Check className="h-3.5 w-3.5" />
          <span>{isRead ? "既読" : "既読にする"}</span>
        </button>
      </div>
    </article>
  );
}
