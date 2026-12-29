import { domains } from "./domains";

const ORIGIN = domains.drupalBaseUrl;

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function decodeHtmlEntities(value: string) {
  return String(value || "").replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const code = entity[1] === "x" || entity[1] === "X" ? Number.parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      if (!Number.isFinite(code) || code < 0) return match;
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

export function portalHref(url: string) {
  const value = String(url || "").trim();
  const match = value.match(/^https?:\/\/(?:www\.)?(?:distrettolaghi\.it|lagomaggiore\.it)(\/[^?#]*)?/i);
  if (!match) return value;
  const path = match[1] || "/";
  return path === "/it" || path === "/it/" ? "/" : path;
}

export function stripOutdoorPortalNotice(html: string) {
  return String(html || "").replace(
    /<p>\s*Tutte le informazioni riguardanti lo stato di apertura degli impianti[\s\S]*?<\/p>/gi,
    "",
  );
}

export function safeHtml(html: string) {
  return stripOutdoorPortalNotice(html)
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
