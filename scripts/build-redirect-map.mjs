import { mkdir, readFile, writeFile } from "node:fs/promises";
import { loadDomains } from "./lib/domains.mjs";
import { PORTAL_PATHS as PORTAL_PATH_LIST } from "./lib/portal-paths.mjs";

const domains = loadDomains();
const PORTAL_PATHS = new Set(PORTAL_PATH_LIST);

function csvEscape(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function languageOf(url, sitemap) {
  if (sitemap === "en" || sitemap === "fr" || sitemap === "de" || sitemap === "it") return sitemap;
  try {
    const first = new URL(url, domains.legacySiteUrl).pathname.split("/").filter(Boolean)[0];
    return first === "en" || first === "fr" || first === "de" || first === "it" ? first : "it";
  } catch {
    return sitemap || "it";
  }
}

function normalizeOldUrl(raw, language) {
  const value = String(raw || "").trim();
  if (value.startsWith("http://default/")) {
    return `${domains.legacySiteUrl}/${language}${value.slice("http://default".length)}`;
  }
  if (value.startsWith("https://distrettolaghi.it")) return value.replace("https://distrettolaghi.it", domains.legacySiteUrl);
  if (value.startsWith("http://www.distrettolaghi.it")) return value.replace("http://www.distrettolaghi.it", domains.legacySiteUrl);
  if (value.startsWith("http://distrettolaghi.it")) return value.replace("http://distrettolaghi.it", domains.legacySiteUrl);
  return value;
}

function pathOf(url) {
  const parsed = new URL(url);
  const path = parsed.pathname.replace(/\/+$/, "") || "/";
  return path;
}

function contentType(path) {
  if (path === "/" || path === "/it" || path === "/en" || path === "/fr" || path === "/de") return "home";
  if (path.includes("/node/")) return "node";
  if (path.includes("/eventi/") || path.includes("/events/")) return "evento";
  if (path.includes("/ospitalita/") || path.includes("/accomodation/") || path.includes("/logements/") || path.includes("/unterkuenfte/")) return "struttura";
  if (path.includes("/esperienze/") || path.includes("/experiences/")) return "esperienza";
  if (path.includes("/amministrazione-trasparente")) return "amministrazione_trasparente";
  if (path.includes("/media-room") || path.includes("/mediaroom")) return "media";
  if (/\.(pdf|jpg|jpeg|png|gif|webp)$/i.test(path)) return "asset";
  return "page";
}

function destination(path, language, migrated) {
  if (language === "en" || language === "fr" || language === "de") {
    return path === `/${language}` ? "render" : "drupal";
  }
  if (PORTAL_PATHS.has(path) || migrated.has(path)) return "render";
  return "drupal";
}

const csv = (await readFile("data/source/url.csv", "utf8")).replace(/^\uFEFF/, "").trim().split(/\r?\n/);
const archive = JSON.parse(await readFile("data/archive/urls.json", "utf8").catch(() => "[]"));
const migrated = new Set(archive.map((item) => item.path).filter(Boolean));
for (const path of PORTAL_PATHS) migrated.add(path);

const seen = new Set();
const rows = [];
for (const line of csv.slice(1)) {
  const [sitemap, rawUrl] = line.split(";");
  if (!rawUrl || seen.has(rawUrl)) continue;
  seen.add(rawUrl);
  const language = languageOf(rawUrl, sitemap);
  const oldUrl = normalizeOldUrl(rawUrl, language);
  let path = "/";
  try {
    path = pathOf(oldUrl);
  } catch {
    path = "/";
  }
  const newUrl = `${domains.publicSiteUrl}${path === "/" ? "/" : path}`;
  const dest = destination(path, language, migrated);
  rows.push({
    OLD_URL: rawUrl,
    NEW_URL: newUrl,
    CONTENT_TYPE: contentType(path),
    LANGUAGE: language,
    DESTINATION_SERVER: dest,
    EXPECTED_STATUS: "301->200",
    VERIFICATION_STATUS: rawUrl.startsWith("http://default/") ? "pending-alias-normalization" : "pending",
  });
}

const header = ["OLD_URL", "NEW_URL", "CONTENT_TYPE", "LANGUAGE", "DESTINATION_SERVER", "EXPECTED_STATUS", "VERIFICATION_STATUS"];
const output = [header.join(","), ...rows.map((row) => header.map((key) => csvEscape(row[key])).join(","))].join("\n") + "\n";
await mkdir("docs", { recursive: true });
await writeFile("docs/REDIRECT-MAP.csv", output);
await mkdir("workers/migration-router", { recursive: true });
await writeFile("workers/migration-router/migrated-paths.json", JSON.stringify([...migrated].sort(), null, 2));
const summary = {
  generatedAt: new Date().toISOString(),
  rows: rows.length,
  byLanguage: Object.fromEntries(["it", "en", "fr", "de"].map((lang) => [lang, rows.filter((row) => row.LANGUAGE === lang).length])),
  byDestination: {
    render: rows.filter((row) => row.DESTINATION_SERVER === "render").length,
    drupal: rows.filter((row) => row.DESTINATION_SERVER === "drupal").length,
  },
  homepageRedirects: rows.filter((row) => row.NEW_URL === `${domains.publicSiteUrl}/` && !/\/(?:it)?\/?$/.test(new URL(row.OLD_URL, domains.legacySiteUrl).pathname)).length,
};
await mkdir("data/logs", { recursive: true });
await writeFile("data/logs/redirect-map-summary.json", JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
