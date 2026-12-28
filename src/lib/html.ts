const ORIGIN = "https://www.distrettolaghi.it";

export function safeHtml(html: string) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/\s(href|src)=("|')\/(?!\/)/gi, ` $1=$2${ORIGIN}/`);
}
