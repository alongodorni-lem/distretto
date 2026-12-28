import { domains } from "./domains";

const ORIGIN = domains.drupalBaseUrl;

export function portalHref(url: string) {
  const value = String(url || "").trim();
  const match = value.match(/^https?:\/\/(?:www\.)?(?:distrettolaghi\.it|lagomaggiore\.it)(\/[^?#]*)?/i);
  if (!match) return value;
  const path = match[1] || "/";
  return path === "/it" || path === "/it/" ? "/" : path;
}

export function safeHtml(html: string) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/\shref=(["'])https?:\/\/(?:www\.)?(?:distrettolaghi\.it|lagomaggiore\.it)([^"'#]*)/gi, (_match, quote, rest) => {
      const path = String(rest || "").split("?")[0];
      const href = path.startsWith("/") ? path || "/" : "/";
      return ` href=${quote}${href === "/it" || href === "/it/" ? "/" : href}`;
    })
    .replace(/\ssrc=("|')\/(?!\/)/gi, ` src=$1${ORIGIN}/`);
}
