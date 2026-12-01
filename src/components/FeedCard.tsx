import {
  Bookmark,
  CalendarPlus,
  Check,
  ExternalLink,
  MapPin,
  Sparkles,
} from "lucide-react";
import { buildGoogleCalendarUrl } from "../lib/calendar";
import type { FeedCategory, FeedItem } from "../types/feed";

interface FeedCardProps {
  item: FeedItem;
  isRead: boolean;
  isBookmarked: boolean;
  onToggleRead: (id: string) => void;
  onMarkRead: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  dimmed?: boolean;
}

const CATEGORY_META: Record<
  FeedCategory,
  { label: string; badgeClass: string; boxClass: string }
> = {
  feature: {
    label: "新機能",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    boxClass: "bg-indigo-50/60 border-indigo-100",
  },
  usecase: {
    label: "エージェント事例",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    boxClass: "bg-emerald-50/60 border-emerald-100",
  },
  event: {
    label: "イベント",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    boxClass: "bg-amber-50/60 border-amber-100",
  },
  news: {
    label: "ニュース",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    boxClass: "bg-slate-50 border-slate-200/80",
  },
};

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
  const meta = CATEGORY_META[item.category];
  const safeUrl = toSafeExternalUrl(item.url);
  const calendarUrl = buildGoogleCalendarUrl(item);

  return (
    <article
      className={`rounded-2xl border bg-white p-4 shadow-xs transition ${
        dimmed || isRead
          ? "border-slate-200/70 opacity-75"
          : "border-slate-200"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 font-semibold ${meta.badgeClass}`}
          >
            {meta.label}
          </span>
          <span className="font-medium text-slate-500">{item.sourceName}</span>
          <span className="text-slate-300">•</span>
          <time className="text-slate-400">
            {formatShortDate(item.publishedAt)}
          </time>
        </div>

        <button
          type="button"
          onClick={() => onToggleBookmark(item.id)}
          aria-label={isBookmarked ? "ブックマーク解除" : "あとで読むに保存"}
          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition active:scale-90 ${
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

      <h2 className="mt-2 text-[15px] leading-snug font-bold text-slate-900">
        {item.titleJa}
      </h2>

      {item.event?.startAt && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
          <span>
            📅 {formatEventDateTime(item.event.startAt, item.event.endAt)}
          </span>
          {item.event.location && (
            <span className="inline-flex items-center gap-1 text-amber-800">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              {item.event.location}
            </span>
          )}
        </div>
      )}

      <div className={`mt-3 rounded-xl border p-3 ${meta.boxClass}`}>
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
          <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
          <span>{item.highlightLabel}</span>
          {!item.summarized && (
            <span className="ml-auto rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-normal text-slate-500">
              原文抜粋
            </span>
          )}
        </div>
        <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-slate-700">
          {item.summaryBullets.map((bullet, idx) => (
            <li key={idx} className="flex gap-1.5">
              <span className="text-slate-400">•</span>
              <span>{bullet}</span>
            </li>
          ))}
        </ul>
      </div>

      {item.tags.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {item.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        {safeUrl && (
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onMarkRead(item.id)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white active:scale-95"
          >
            <span>元記事を開く</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}

        {calendarUrl && (
          <a
            href={calendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 active:scale-95"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            <span>Googleカレンダーに追加</span>
          </a>
        )}

        <button
          type="button"
          onClick={() => onToggleRead(item.id)}
          className={`ml-auto inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium transition ${
            isRead
              ? "bg-slate-100 text-slate-500"
              : "text-slate-500 hover:bg-slate-100"
          }`}
        >
          <Check className="h-3.5 w-3.5" />
          <span>{isRead ? "既読" : "既読にする"}</span>
        </button>
      </div>
    </article>
  );
}
