import * as cheerio from "cheerio";

const PRIVATE_IP_PATTERNS = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
  /^0\./,
  /^::$/,
  /^::1$/,
  /^::ffff:/i,
  /^fc/i,
  /^fd/i,
  /^fe80/i,
];

const MAX_REDIRECTS = 5;
const MAX_BODY_BYTES = 512 * 1024;

export function isSafePublicUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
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

async function readTextLimited(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) {
    const text = await res.text();
    return text.slice(0, maxBytes);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let result = "";
  while (received < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      received += value.byteLength;
      result += decoder.decode(value, { stream: true });
    }
  }
  try {
    await reader.cancel();
  } catch {
    // Ignore cancel errors
  }
  return result + decoder.decode();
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
    let currentUrl = url;
    let res: Response | null = null;

    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      res = await fetcher(currentUrl, {
        signal: controller.signal,
        redirect: "manual",
        headers: {
          "User-Agent": "CopilotStudioDigestBot/1.0 (+personal-reader)",
          Accept: "text/html,application/xhtml+xml",
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location) return currentSnippet;
        const nextUrl = new URL(location, currentUrl).toString();
        if (!isSafePublicUrl(nextUrl)) return currentSnippet;
        currentUrl = nextUrl;
        continue;
      }
      break;
    }

    if (!res || !res.ok) return currentSnippet;
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("text/html")) return currentSnippet;

    const html = await readTextLimited(res, MAX_BODY_BYTES);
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
