import { readFile, writeFile, mkdir } from "node:fs/promises";
import { loadDomains } from "./lib/domains.mjs";

const domains = loadDomains();
const args = new Set(process.argv.slice(2));
const baseArg = process.argv.find((item) => item.startsWith("--base="));
const limitArg = process.argv.find((item) => item.startsWith("--limit="));
const base = baseArg ? baseArg.slice("--base=".length) : "";
const limit = limitArg ? Number(limitArg.slice("--limit=".length)) : 25;
const checkHttp = Boolean(base) || args.has("--http");
const checkLegacy = args.has("--legacy");

function parseCsv(text) {
  const lines = text.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const header = lines[0].split(",");
  return lines.slice(1).map((line) => {
    const cols = [];
    let current = "";
    let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const char = line[i];
      if (quoted) {
        if (char === '"' && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else if (char === '"') quoted = false;
        else current += char;
      } else if (char === '"') quoted = true;
      else if (char === ",") {
        cols.push(current);
        current = "";
      } else current += char;
    }
    cols.push(current);
    return Object.fromEntries(header.map((key, index) => [key, cols[index] || ""]));
  });
}

function pathOf(url) {
  try {
    return new URL(url, domains.legacySiteUrl).pathname.replace(/\/+$/, "") || "/";
  } catch {
    return "";
  }
}

function isHomepage(url) {
  const path = pathOf(url);
  return path === "/" || path === "/it";
}

async function fetchHop(url) {
  const response = await fetch(url, { redirect: "manual", headers: { "user-agent": "distretto-migration-check" } });
  const location = response.headers.get("location") || "";
  const text = response.status === 200 ? await response.text() : "";
  return { status: response.status, location, text, canonical: (text.match(/rel="canonical" href="([^"]+)"/i) || [])[1] || "" };
}

async function follow(url, max = 5) {
  const hops = [];
  let current = url;
  for (let i = 0; i < max; i += 1) {
    const hop = await fetchHop(current);
    hops.push({ url: current, ...hop, text: undefined });
    if (hop.status < 300 || hop.status >= 400 || !hop.location) return { hops, final: hop, finalUrl: current };
    current = new URL(hop.location, current).href;
  }
  return { hops, final: hops[hops.length - 1], finalUrl: current, tooMany: true };
}

function soft404(text) {
  const body = String(text || "").toLowerCase();
  return body.includes("pagina non trovata") || body.includes("page not found") || body.includes("404 not found");
}

const rows = parseCsv(await readFile("docs/REDIRECT-MAP.csv", "utf8"));
const issues = [];

for (const row of rows) {
  const oldPath = pathOf(row.OLD_URL.startsWith("http://default/") ? row.NEW_URL : row.OLD_URL);
  const newPath = pathOf(row.NEW_URL);
  if (!row.NEW_URL.startsWith(domains.publicSiteUrl)) {
    issues.push({ type: "wrong-new-host", old: row.OLD_URL, neu: row.NEW_URL });
  }
  if (!isHomepage(row.OLD_URL) && isHomepage(row.NEW_URL) && oldPath !== "/it" && oldPath !== "/") {
    issues.push({ type: "homepage-redirect", old: row.OLD_URL, neu: row.NEW_URL });
  }
  if (oldPath && newPath && oldPath !== newPath && !row.OLD_URL.startsWith("http://default/")) {
    issues.push({ type: "path-mismatch", old: row.OLD_URL, neu: row.NEW_URL, oldPath, newPath });
  }
  if (row.OLD_URL.startsWith("http://default/") && isHomepage(row.NEW_URL)) {
    issues.push({ type: "default-to-homepage", old: row.OLD_URL, neu: row.NEW_URL });
  }
}

const sample = rows.filter((row) => row.LANGUAGE === "it" && row.DESTINATION_SERVER === "render").slice(0, limit);
const httpResults = [];
if (checkHttp) {
  const origin = base || "http://127.0.0.1:8787";
  for (const row of sample) {
    const target = origin.replace(/\/+$/, "") + pathOf(row.NEW_URL);
    try {
      const result = await follow(target);
      const final = result.final;
      const record = {
        url: target,
        expected: row.NEW_URL,
        status: final.status,
        hops: result.hops.length,
        canonical: final.canonical,
        issues: [],
      };
      if (result.tooMany || result.hops.length > 2) record.issues.push("multiple-redirects");
      if (final.status === 404) record.issues.push("http-404");
      if (final.status === 200 && soft404(final.text)) record.issues.push("soft-404");
      if (final.status === 200 && !final.text) record.issues.push("missing-content");
      if (final.canonical && domains.siteEnv === "production" && !final.canonical.startsWith(domains.publicSiteUrl)) {
        record.issues.push("wrong-canonical");
      }
      httpResults.push(record);
      if (record.issues.length) issues.push({ type: "http", ...record });
    } catch (error) {
      issues.push({ type: "http-error", url: target, error: String(error.message || error) });
    }
  }
}

if (checkLegacy) {
  for (const row of sample.slice(0, Math.min(10, sample.length))) {
    if (row.OLD_URL.startsWith("http://default/")) continue;
    try {
      const result = await follow(row.OLD_URL);
      if (result.final.status === 404) issues.push({ type: "legacy-404", url: row.OLD_URL });
    } catch (error) {
      issues.push({ type: "legacy-error", url: row.OLD_URL, error: String(error.message || error) });
    }
  }
}

const report = {
  generatedAt: new Date().toISOString(),
  rows: rows.length,
  homepageRedirects: issues.filter((item) => item.type === "homepage-redirect" || item.type === "default-to-homepage").length,
  pathMismatches: issues.filter((item) => item.type === "path-mismatch").length,
  httpChecked: httpResults.length,
  issues: issues.length,
  sampleIssues: issues.slice(0, 50),
};
await mkdir("data/logs", { recursive: true });
await writeFile("data/logs/migration-verify.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (report.homepageRedirects || report.pathMismatches) process.exitCode = 1;
