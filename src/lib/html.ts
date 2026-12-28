const ORIGIN = "https://www.distrettolaghi.it";

export function portalHref(url: string) {
  const value = String(url || "").trim();
  const match = value.match(/^https?:\/\/(?:www\.)?distrettolaghi\.it(\/[^?#]*)?/i);
  if (!match) return value;
  return match[1] || "/it";
}

export function safeHtml(html: string) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/\shref=(["'])https?:\/\/(?:www\.)?distrettolaghi\.it([^"'#]*)/gi, (_match, quote, rest) => {
      const path = String(rest || "").split("?")[0];
      return ` href=${quote}${path.startsWith("/") ? path || "/it" : "/it"}`;
    })
    .replace(/\ssrc=("|')\/(?!\/)/gi, ` src=$1${ORIGIN}/`);
}
