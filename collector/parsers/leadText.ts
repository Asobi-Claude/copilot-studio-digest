import * as cheerio from "cheerio";

const PRIVATE_IP_PATTERNS = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^0\./,
  /^::1$/,
  /^fc/i,
  /^fd/i,
  /^fe80/i,
];

export function isSafePublicUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (!host || host === "localhost" || host.endsWith(".local")) {
      return false;
    }
    const bareHost = host.replace(/^\[|\]$/g, "");
    if (PRIVATE_IP_PATTERNS.some((re) => re.test(bareHost))) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function fetchLeadTextIfShort(
  url: string,
  currentSnippet: string,
  minLength = 180,
  fetcher: typeof fetch = fetch,
): Promise<string> {
  if (currentSnippet.trim().length >= minLength) {
    return currentSnippet;
  }
  if (!isSafePublicUrl(url)) {
    return currentSnippet;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5_000);
  try {
    const res = await fetcher(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent": "CopilotStudioDigestBot/1.0 (+personal-reader)",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    if (!res.ok) return currentSnippet;
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("text/html")) return currentSnippet;

    const html = await res.text();
    const $ = cheerio.load(html);
    $("script, style, nav, footer, header, noscript").remove();
    const metaDesc =
      $('meta[name="description"]').attr("content") ||
      $('meta[property="og:description"]').attr("content") ||
      "";
    const bodyText = ($("article").text() || $("main").text() || $("body").text())
      .replace(/\s+/g, " ")
      .trim();

    const combined = `${metaDesc} ${bodyText}`.trim().slice(0, 600);
    return combined.length > currentSnippet.length ? combined : currentSnippet;
  } catch {
    return currentSnippet;
  } finally {
    clearTimeout(timeout);
  }
}
