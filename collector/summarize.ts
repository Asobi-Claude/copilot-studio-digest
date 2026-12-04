import { GoogleGenAI } from "@google/genai";
import type { EventInfo, FeedCategory, FeedTopic } from "../src/types/feed.js";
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

export function defaultHighlightLabel(
  category: FeedCategory,
  topic: FeedTopic = "copilot",
): string {
  if (topic === "ai") {
    switch (category) {
      case "feature":
        return "何が発表されたか";
      case "usecase":
        return "技術・研究のポイント";
      case "event":
        return "イベント概要";
      case "news":
        return "ポイント";
    }
  }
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
    highlightLabel: defaultHighlightLabel(item.defaultCategory, item.topic),
    summaryBullets: [bullet],
    tags: [item.sourceName].slice(0, 3),
    event: item.event ?? null,
    summarized: false,
  };
}

function buildAiTrendPrompt(item: RawItem): string {
  return [
    "あなたは生成AI業界（Anthropic、OpenAI、Googleなど）の最新動向を日本語で簡潔に要約する編集者です。",
    "読者は社内でAI活用を推進している日本のビジネスパーソンです。",
    "元記事が英語の場合は、titleJa と summaryBullets を必ず自然な日本語に翻訳してください（英語のまま出力しないこと）。",
    "以下の記事を読み、必ず有効なJSONオブジェクトのみを返してください。",
    "",
    "出力スキーマ:",
    "{",
    '  "titleJa": "自然な日本語タイトル（元が日本語ならそのままか簡潔に整形）",',
    '  "category": "feature | usecase | event | news のいずれか",',
    '  "highlightLabel": "featureなら『何が発表されたか』、usecaseなら『技術・研究のポイント』、eventなら『イベント概要』、newsなら『ポイント』",',
    '  "summaryBullets": ["日本語の要点1（1文）", "日本語の要点2（1文）"],',
    '  "tags": ["関連キーワード最大3個（例: Claude, エージェント, 安全性）"],',
    '  "event": { "startAt": "ISO8601日時またはnull", "endAt": "ISO8601日時またはnull", "location": "場所またはオンライン" } // event以外はnull',
    "}",
    "",
    "カテゴリの基準:",
    "- feature: 新モデル・新機能・新製品の公式発表（何ができるようになったか、実務でどう効くか）",
    "- usecase: 技術ブログ・研究成果・活用事例（どんな手法や知見か、自社のAI活用にどう活かせるか）",
    "- event: カンファレンス・ウェビナーなどの開催案内",
    "- news: 資金調達・提携・政策・業界動向などのニュース",
    "",
    `元タイトル: ${item.title}`,
    `情報源: ${item.sourceName} (デフォルトカテゴリ: ${item.defaultCategory})`,
    `公開日: ${item.publishedAt}`,
    `内容抜粋: ${item.contentSnippet || "(なし)"}`,
  ].join("\n");
}

function buildPrompt(item: RawItem): string {
  if (item.topic === "ai") return buildAiTrendPrompt(item);
  return [
    "あなたはMicrosoft Copilot Studioの最新情報を日本語で簡潔に要約する編集者です。",
    "元記事が英語の場合は、titleJa と summaryBullets を必ず自然な日本語に翻訳してください（英語のまま出力しないこと）。",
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

let loggedGeminiErrors = 0;

function logGeminiError(context: string, err: unknown): void {
  if (loggedGeminiErrors >= 5) return;
  loggedGeminiErrors += 1;
  const msg = err instanceof Error ? err.message : String(err);
  console.warn(`[Gemini ${context}] ${msg.slice(0, 300)}`);
}

export function createDefaultGeminiCaller(apiKey: string): GeminiCaller {
  const ai = new GoogleGenAI({ apiKey });
  const models = ["gemini-3.5-flash-lite", "gemini-3.5-flash"];
  return async (prompt: string) => {
    let lastErr: unknown;
    for (const model of models) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            temperature: 0.2,
          },
        });
        return response.text ?? "";
      } catch (err) {
        lastErr = err;
        logGeminiError(`model=${model}`, err);
      }
    }
    throw lastErr;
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
        : defaultHighlightLabel(category, item.topic);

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
  } catch (err) {
    logGeminiError("summarizeItem", err);
    return buildFallbackSummary(item);
  }
}

const JAPANESE_CHAR_REGEX = /[\u3040-\u30FF\u4E00-\u9FFF]/;

export function isLikelyEnglish(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return !JAPANESE_CHAR_REGEX.test(trimmed);
}

export interface TranslationInput {
  id: string;
  title: string;
  bullet: string;
}

export interface TranslationOutput {
  titleJa: string;
  bulletJa: string;
}

function buildBatchTranslationPrompt(items: TranslationInput[]): string {
  return [
    "あなたはIT・生成AI分野の日本語編集者です。",
    "以下の英語記事リスト（id, title, bullet）を、それぞれ自然な日本語に翻訳してください。",
    "必ず入力と同じ id を含むJSON配列のみを返してください。",
    "",
    "出力スキーマ:",
    '[{"id": "入力のid", "titleJa": "自然な日本語タイトル", "bulletJa": "1〜2文の自然な日本語概要"}]',
    "",
    "入力データ:",
    JSON.stringify(items),
  ].join("\n");
}

export async function translateItemsBatch(
  items: TranslationInput[],
  options?: { apiKey?: string; caller?: GeminiCaller },
): Promise<Map<string, TranslationOutput>> {
  const result = new Map<string, TranslationOutput>();
  if (items.length === 0) return result;

  const apiKey = options?.apiKey ?? process.env.GEMINI_API_KEY ?? "";
  if (!apiKey && !options?.caller) return result;

  const caller = options?.caller ?? createDefaultGeminiCaller(apiKey);
  const validIds = new Set(items.map((i) => i.id));

  try {
    const rawText = await caller(buildBatchTranslationPrompt(items));
    const cleaned = rawText
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");
    const parsed: unknown = JSON.parse(cleaned);
    if (!Array.isArray(parsed)) return result;

    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue;
      const obj = entry as Record<string, unknown>;
      const id = typeof obj.id === "string" ? obj.id : "";
      const titleJa =
        typeof obj.titleJa === "string" ? obj.titleJa.trim() : "";
      const bulletJa =
        typeof obj.bulletJa === "string" ? obj.bulletJa.trim() : "";
      if (id && validIds.has(id) && titleJa && bulletJa) {
        result.set(id, { titleJa, bulletJa });
      }
    }
    return result;
  } catch (err) {
    logGeminiError("translateItemsBatch", err);
    return result;
  }
}
