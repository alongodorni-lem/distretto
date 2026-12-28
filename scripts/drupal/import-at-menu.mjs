import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { drupalOrigin } from "./client.mjs";

const ORIGIN = drupalOrigin();
const MENU_CLASS = "menu--amministrazione-trasparente";
const ROOT_PATH = "/it/amministrazione-trasparente";
const OUT = path.resolve("data/archive/amministrazione-trasparente-menu.json");
const SNAPSHOT = path.resolve("src/data/at-menu.json");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(/\s+/g, " ")
    .trim();
}

function portalPath(href) {
  const value = String(href || "").trim();
  if (!value) return "";
  try {
    const url = new URL(value, ORIGIN);
    if (url.origin !== new URL(ORIGIN).origin && !/distrettolaghi\.it$/i.test(url.hostname.replace(/^www\./, ""))) {
      return value;
    }
    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    return pathname === "/it" ? "/" : pathname;
  } catch {
    return value.startsWith("/") ? value : "";
  }
}

async function fetchHtml(publicPath) {
  const url = new URL(publicPath, ORIGIN);
  if (url.origin !== new URL(ORIGIN).origin) {
    throw new Error(`Origine non consentita: ${url.origin}`);
  }
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { Accept: "text/html", "User-Agent": "DistrettoPortalImport/1.0" },
        signal: AbortSignal.timeout(25000),
        redirect: "follow",
      });
      if (!response.ok) throw new Error(`HTTP ${response.status} ${url.pathname}`);
      await sleep(150);
      return await response.text();
    } catch (error) {
      lastError = error;
      if (attempt < 3) await sleep(400 * attempt * attempt);
    }
  }
  throw lastError;
}

function extractMenuHtml(html) {
  const navMatch = html.match(new RegExp(`<nav[^>]*class="[^"]*${MENU_CLASS}[^"]*"[\\s\\S]*?<\\/nav>`, "i"));
  if (!navMatch) throw new Error("Menu Amministrazione trasparente non trovato nella pagina Drupal");
  return navMatch[0];
}

function extractBalanced(html, openTag, closeTag, fromIndex) {
  const open = html.indexOf(openTag, fromIndex);
  if (open < 0) return null;
  let depth = 0;
  let i = open;
  while (i < html.length) {
    const nextOpen = html.indexOf(openTag, i);
    const nextClose = html.indexOf(closeTag, i);
    if (nextClose < 0) return null;
    if (nextOpen >= 0 && nextOpen < nextClose) {
      depth += 1;
      i = nextOpen + openTag.length;
    } else {
      depth -= 1;
      i = nextClose + closeTag.length;
      if (depth === 0) return { start: open, end: i, inner: html.slice(open + openTag.length, nextClose) };
    }
  }
  return null;
}

function parseList(html) {
  const items = [];
  let cursor = 0;
  while (cursor < html.length) {
    const liOpen = html.slice(cursor).search(/<li\b/i);
    if (liOpen < 0) break;
    const absOpen = cursor + liOpen;
    const tagEnd = html.indexOf(">", absOpen);
    if (tagEnd < 0) break;
    const attrs = html.slice(absOpen + 3, tagEnd);
    const block = extractBalanced(html, "<li", "</li>", absOpen);
    if (!block) break;
    const inner = html.slice(tagEnd + 1, block.end - 5);
    const link = inner.match(/<a\b([^>]*)>([\s\S]*?)<\/a>/i);
    if (link) {
      const hrefMatch = link[1].match(/\bhref=(["'])(.*?)\1/i);
      const href = portalPath(hrefMatch?.[2] || "");
      const title = decodeHtml(link[2].replace(/<[^>]+>/g, " "));
      const collapsed = /\bmenu-item--collapsed\b/.test(attrs);
      const expanded = /\bmenu-item--expanded\b/.test(attrs);
      const nestedWrap = inner.match(/<div class="submenu-wrapper">([\s\S]*)<\/div>\s*$/i);
      let children = [];
      if (nestedWrap) {
        const nestedList = extractBalanced(nestedWrap[1], "<ul", "</ul>", 0);
        if (nestedList) children = parseList(nestedList.inner);
      }
      items.push({ title, href, collapsed, expanded, children });
    }
    cursor = block.end;
  }
  return items;
}

function parseMenu(html) {
  const nav = extractMenuHtml(html);
  const list = nav.match(/<ul class="menu">([\s\S]*)<\/ul>/i);
  if (!list) throw new Error("Lista menu Amministrazione trasparente assente");
  return parseList(list[1]);
}

function findItem(items, href) {
  for (const item of items) {
    if (item.href === href) return item;
    const nested = findItem(item.children || [], href);
    if (nested) return nested;
  }
  return null;
}

function collectCollapsed(items, acc = []) {
  for (const item of items) {
    if (item.collapsed && !(item.children || []).length && item.href) acc.push(item);
    collectCollapsed(item.children || [], acc);
  }
  return acc;
}

function stripFlags(items) {
  return items.map((item) => ({
    title: item.title,
    href: item.href,
    children: stripFlags(item.children || []),
  }));
}

async function expandCollapsed(tree) {
  const pending = collectCollapsed(tree);
  const seen = new Set();
  while (pending.length) {
    const item = pending.shift();
    if (!item?.href || seen.has(item.href)) continue;
    seen.add(item.href);
    process.stdout.write(`  espando ${item.href}\n`);
    const html = await fetchHtml(item.href);
    const pageTree = parseMenu(html);
    const expanded = findItem(pageTree, item.href);
    if (!expanded) {
      throw new Error(`Voce menu non trovata dopo espansione: ${item.href}`);
    }
    item.children = expanded.children || [];
    item.collapsed = false;
    item.expanded = true;
    pending.push(...collectCollapsed(item.children));
  }
}

async function loadArchivePaths() {
  try {
    const items = JSON.parse(await readFile(path.resolve("data/archive/amministrazione_trasparente.json"), "utf8"));
    return new Set((items || []).map((item) => item.path).filter(Boolean));
  } catch {
    return new Set();
  }
}

function collectHrefs(items, acc = []) {
  for (const item of items) {
    if (item.href) acc.push(item.href);
    collectHrefs(item.children || [], acc);
  }
  return acc;
}

async function main() {
  await mkdir(path.dirname(OUT), { recursive: true });
  process.stdout.write("Import menu Amministrazione trasparente da Drupal...\n");
  const rootHtml = await fetchHtml(ROOT_PATH);
  const tree = parseMenu(rootHtml);
  await expandCollapsed(tree);
  const items = stripFlags(tree);
  const hrefs = collectHrefs(items);
  const archive = await loadArchivePaths();
  const missing = hrefs.filter((href) => href.startsWith("/it/") && !archive.has(href));
  const payload = {
    importedAt: new Date().toISOString(),
    origin: ORIGIN,
    source: `${ORIGIN}${ROOT_PATH}`,
    note: "JSON:API menu/menu risponde 500 e menu_link_content è vuoto: albero letto dal menu pubblico Drupal.",
    items,
    hrefs,
    missingArchivePaths: missing,
  };
  await mkdir(path.dirname(SNAPSHOT), { recursive: true });
  await writeFile(OUT, JSON.stringify(payload, null, 2));
  await writeFile(SNAPSHOT, JSON.stringify({ importedAt: payload.importedAt, origin: payload.origin, source: payload.source, items }, null, 2));
  process.stdout.write(`Voci top-level: ${items.length}; link totali: ${hrefs.length}; mancanti in archivio: ${missing.length}\n`);
  if (missing.length) {
    for (const href of missing) process.stdout.write(`  manca ${href}\n`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
