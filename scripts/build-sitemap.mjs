import { mkdir, readFile, writeFile } from "node:fs/promises";
import { canonicalOrigin, loadDomains } from "./lib/domains.mjs";
import { PORTAL_PATHS } from "./lib/portal-paths.mjs";

const domains = loadDomains();
const origin = domains.publicSiteUrl;
const stagingOrigin = canonicalOrigin(domains);
const archive = JSON.parse(await readFile("data/archive/urls.json", "utf8").catch(() => "[]"));
const paths = new Set(PORTAL_PATHS);
for (const item of archive) {
  if (item.path?.startsWith("/it/")) paths.add(item.path);
}

function sitemapXml(base) {
  const urls = [...paths].sort().map((path) => `  <url><loc>${base}${path === "/" ? "/" : path}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

await mkdir("docs", { recursive: true });
await mkdir("public", { recursive: true });
await writeFile("docs/SITEMAP-PRODUCTION.xml", sitemapXml(origin));
await writeFile("public/sitemap.xml", sitemapXml(stagingOrigin));
await writeFile("public/robots.production.txt", `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
console.log(JSON.stringify({ urls: paths.size, production: origin, staging: stagingOrigin }, null, 2));
