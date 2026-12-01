import { GoogleGenAI } from "@google/genai";
import type { EventInfo, FeedCategory } from "../src/types/feed.js";
import type { RawItem } from "./types.js";

export interface SummaryResult {
  titleJa: string;
  category: FeedCategory;
  highlightLabel: string;
  summaryBullets: string[];
  tags: string[];
  event: EventInfo | null;
  summarized: boolean;
}

export type GeminiCaller = (prompt: string) => Promise<string>;

const VALID_CATEGORIES = new Set<FeedCategory>([
  "feature",
  "usecase",
  "event",
  "news",
]);

function defaultHighlightLabel(category: FeedCategory): string {
  switch (category) {
    case "feature":
      return "何ができるようになったか";
    case "usecase":
      return "作ったエージェント";
    case "event":
      return "イベント概要";
    case "news":
      return "ポイント";
  }
}

export function buildFallbackSummary(item: RawItem): SummaryResult {
  const snippet = item.contentSnippet.replace(/\s+/g, " ").trim();
  const bullet = snippet
    ? snippet.slice(0, 140) + (snippet.length > 140 ? "…" : "")
    : "詳細は元記事をご確認ください。";

  return {
    titleJa: item.title,
    category: item.defaultCategory,
    highlightLabel: defaultHighlightLabel(item.defaultCategory),
    summaryBullets: [bullet],
    tags: [item.sourceName].slice(0, 3),
    event: item.event ?? null,
    summarized: false,
  };
}

function buildPrompt(item: RawItem): string {
  return [
    "あなたはMicrosoft Copilot Studioの最新情報を日本語で簡潔に要約する編集者です。",
    "以下の記事・イベント情報を読み、必ず有効なJSONオブジェクトのみを返してください。",
    "",
    "出力スキーマ:",
    "{",
    '  "titleJa": "自然な日本語タイトル（元が日本語ならそのままか簡潔に整形）",',
    '  "category": "feature | usecase | event | news のいずれか",',
    '  "highlightLabel": "featureなら『何ができるようになったか』、usecaseなら『作ったエージェント』、eventなら『イベント概要』、newsなら『ポイント』",',
    '  "summaryBullets": ["日本語の要点1（1文）", "日本語の要点2（1文）"],',
    '  "tags": ["関連キーワード最大3個"],',
    '  "event": { "startAt": "ISO8601日時またはnull", "endAt": "ISO8601日時またはnull", "location": "場所またはオンライン" } // event以外はnull',
    "}",
    "",
    "重視する観点:",
    "- feature: 何ができるようになったか、実務でどう効くか",
    "- usecase: どのようなエージェントを作ったか、使った連携先・構成",
    "- event: どんな内容の勉強会・講演会か、開催日時・形式",
    "",
    `元タイトル: ${item.title}`,
    `情報源: ${item.sourceName} (デフォルトカテゴリ: ${item.defaultCategory})`,
    `公開日: ${item.publishedAt}`,
    `既知のイベント情報: ${item.event ? JSON.stringify(item.event) : "なし"}`,
    `内容抜粋: ${item.contentSnippet || "(なし)"}`,
  ].join("\n");
}

export function createDefaultGeminiCaller(apiKey: string): GeminiCaller {
  const ai = new GoogleGenAI({ apiKey });
  return async (prompt: string) => {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.2,
      },
    });
    return response.text ?? "";
  };
}

function sanitizeEventInfo(
  raw: unknown,
  fallback: EventInfo | null,
): EventInfo | null {
  if (fallback?.startAt) return fallback;
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.startAt !== "string" || !obj.startAt.trim()) return null;
  if (Number.isNaN(Date.parse(obj.startAt))) return null;
  const endAt =
    typeof obj.endAt === "string" && !Number.isNaN(Date.parse(obj.endAt))
      ? obj.endAt
      : null;
  const location =
    typeof obj.location === "string" && obj.location.trim()
      ? obj.location.trim()
      : null;
  return { startAt: obj.startAt.trim(), endAt, location };
}

export async function summarizeItem(
  item: RawItem,
  options?: { apiKey?: string; caller?: GeminiCaller },
): Promise<SummaryResult> {
  const apiKey = options?.apiKey ?? process.env.GEMINI_API_KEY ?? "";
  if (!apiKey && !options?.caller) {
    return buildFallbackSummary(item);
  }

  const caller = options?.caller ?? createDefaultGeminiCaller(apiKey);

  try {
    const rawText = await caller(buildPrompt(item));
    const cleaned = rawText
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;

    const category: FeedCategory =
      typeof parsed.category === "string" &&
      VALID_CATEGORIES.has(parsed.category as FeedCategory)
        ? (parsed.category as FeedCategory)
        : item.defaultCategory;

    const titleJa =
      typeof parsed.titleJa === "string" && parsed.titleJa.trim()
        ? parsed.titleJa.trim()
        : item.title;

    const highlightLabel =
      typeof parsed.highlightLabel === "string" && parsed.highlightLabel.trim()
        ? parsed.highlightLabel.trim()
        : defaultHighlightLabel(category);

    const summaryBullets = Array.isArray(parsed.summaryBullets)
      ? parsed.summaryBullets
          .filter((b): b is string => typeof b === "string" && b.trim().length > 0)
          .map((b) => b.trim())
          .slice(0, 3)
      : [];

    if (summaryBullets.length === 0) {
      return buildFallbackSummary(item);
    }

    const tags = Array.isArray(parsed.tags)
      ? parsed.tags
          .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
          .map((t) => t.trim())
          .slice(0, 3)
      : [];

    const event =
      category === "event"
        ? sanitizeEventInfo(parsed.event, item.event ?? null)
        : null;

    return {
      titleJa,
      category,
      highlightLabel,
      summaryBullets,
      tags,
      event,
      summarized: true,
    };
  } catch {
    return buildFallbackSummary(item);
  }
}
