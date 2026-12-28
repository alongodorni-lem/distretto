import { readFile, writeFile, mkdir } from "node:fs/promises";
import { CONTENT_TYPES } from "./fields.mjs";
import { loadDomains } from "../lib/domains.mjs";

const drupalBase = loadDomains().drupalBaseUrl;

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return fallback;
  }
}

const manifest = await readJson("data/archive/manifest.json", {});
const urls = await readJson("data/archive/urls.json", []);
const sitemap = (await readFile("data/source/url.csv", "utf8"))
  .replace(/^\uFEFF/, "")
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => line.split(";")[1])
  .filter(Boolean);
const distinct = [...new Set(sitemap)];
const importedPaths = new Set(urls.map((item) => `${drupalBase}${item.path}`));
const italian = distinct.filter((url) => url.startsWith(`${drupalBase}/it`));
const covered = italian.filter((url) => importedPaths.has(url));
const counts = {};
for (const type of CONTENT_TYPES) counts[type] = (await readJson(`data/archive/${type}.json`, [])).length;

const report = {
  generatedAt: new Date().toISOString(),
  manifest,
  counts,
  importedUrls: urls.length,
  sitemapDistinct: distinct.length,
  italianSitemap: italian.length,
  italianCovered: covered.length,
  italianMissing: italian.length - covered.length,
};
await mkdir("data/logs", { recursive: true });
await writeFile("data/logs/report.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
