import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(".");
const ARCHIVE = path.join(ROOT, "data/admin/contenuti-social.json");
const STATE = path.join(ROOT, "data/admin/social-state.json");
const DAYS = 30;
const FB_PLUGIN =
  "https://www.facebook.com/plugins/page.php?href=https%3A%2F%2Fwww.facebook.com%2Fdistrettolaghi&tabs=timeline&width=800&height=8000&small_header=false&adapt_container_width=true&hide_cover=false&show_facepile=false&locale=it_IT";
const IG_PROFILE = "https://www.instagram.com/lagomaggiore_turismo/";
const FB_PAGE_NAME = "Distretto Turistico dei Laghi Maggiore, d'Orta, di Mergozzo e Valli Ossola";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function argValue(name) {
  const prefix = `${name}=`;
  const found = process.argv.find((item) => item.startsWith(prefix));
  return found ? found.slice(prefix.length) : "";
}

function romeToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
}

function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T12:00:00+01:00`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  return candidates.find((file) => existsSync(file)) || "";
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: { "user-agent": UA, "accept-language": "it-IT,it;q=0.9" },
    redirect: "follow",
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} su ${url}`);
  return await response.text();
}

function dumpChrome(url) {
  const chrome = chromePath();
  if (!chrome) return Promise.resolve("");
  const profile = path.join(os.tmpdir(), `distretto-social-${Date.now()}`);
  return new Promise((resolve) => {
    const child = spawn(
      chrome,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        `--user-data-dir=${profile}`,
        "--virtual-time-budget=20000",
        "--dump-dom",
        url,
      ],
      { stdio: ["ignore", "pipe", "ignore"] },
    );
    let out = "";
    const timer = setTimeout(() => {
      child.kill();
      resolve(out);
    }, 40000);
    child.stdout.on("data", (chunk) => {
      out += chunk;
    });
    child.on("close", () => {
      clearTimeout(timer);
      resolve(out);
    });
    child.on("error", () => {
      clearTimeout(timer);
      resolve("");
    });
  });
}

function htmlToText(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#039;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{2,}/g, "\n")
    .trim();
}

function plainText(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim();
}

function decodeJsonString(raw) {
  try {
    return JSON.parse(`"${raw}"`);
  } catch {
    return String(raw || "");
  }
}

function parseRelativeDate(label, today) {
  const value = String(label || "").trim().toLowerCase();
  if (!value) return "";
  if (/^(adesso|ora|just now|now)$/.test(value)) return today;
  if (value.includes("ieri") || value === "yesterday") return addDays(today, -1);
  const hours = value.match(/^(\d+)\s*(h|hr|hrs|ora|ore)\b/);
  if (hours) return today;
  const days = value.match(/^(\d+)\s*(d|g|giorn)/);
  if (days) return addDays(today, -Number(days[1]));
  const months = {
    gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6,
    luglio: 7, agosto: 8, settembre: 9, ottobre: 10, novembre: 11, dicembre: 12,
    january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
    july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
    jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
  };
  const named = value.match(/(\d{1,2})\s+([a-zà]+)\s*(\d{4})?/) || value.match(/([a-z]+)\s+(\d{1,2})(?:,?\s*(\d{4}))?/);
  if (!named) return "";
  let day;
  let monthName;
  let year;
  if (/^\d/.test(named[1])) {
    day = Number(named[1]);
    monthName = named[2];
    year = Number(named[3] || today.slice(0, 4));
  } else {
    monthName = named[1];
    day = Number(named[2]);
    year = Number(named[3] || today.slice(0, 4));
  }
  const month = months[monthName.normalize("NFD").replace(/\p{M}/gu, "")];
  if (!month || !day) return "";
  let iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (iso > today) iso = `${year - 1}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return iso;
}

function fingerprint(canale, testo) {
  return `${canale}:${plainText(testo).slice(0, 180).toLowerCase()}`;
}

function parseFacebookPosts(text, today) {
  const chunks = String(text || "").split(FB_PAGE_NAME);
  const posts = [];
  for (const chunk of chunks.slice(1)) {
    const lines = chunk.split("\n").map((line) => line.trim()).filter(Boolean);
    if (!lines.length) continue;
    const dateLabel = lines[0];
    const data = parseRelativeDate(dateLabel, today);
    if (!data) continue;
    const bodyLines = [];
    for (const line of lines.slice(1)) {
      if (/^(tutte le reazioni|mi piace|commenta|altro su facebook)$/i.test(line)) break;
      if (/^\+?\d+$/.test(line) && bodyLines.length) break;
      bodyLines.push(line);
    }
    const body = plainText(bodyLines.join(" "));
    if (body.length < 40) continue;
    posts.push({
      id: `fb-${data}-${posts.length + 1}`,
      canale: "facebook",
      data,
      testo: body,
    });
  }
  return posts;
}

function parseInstagramPosts(html, today) {
  const captions = [...String(html || "").matchAll(/"caption":\{"text":"((?:\\.|[^"\\])*)"/g)]
    .map((match) => plainText(decodeJsonString(match[1])))
    .filter(Boolean);
  const dates = [...String(html || "").matchAll(/"accessibility_caption":"((?:\\.|[^"\\])*)"/g)]
    .map((match) => decodeJsonString(match[1]))
    .filter((alt) => /(?:Photo|Video) by Distretto/i.test(alt));
  return captions.map((testo, index) => {
    const alt = dates[index] || "";
    const dateMatch = alt.match(/on ([A-Za-z]+ \d{1,2}, \d{4})/);
    const data = dateMatch ? parseRelativeDate(dateMatch[1], today) : today;
    return {
      id: `ig-${data || today}-${index + 1}`,
      canale: "instagram",
      data: data || today,
      testo,
    };
  }).filter((post) => post.testo.length >= 20);
}

function inLastDays(post, today, days) {
  if (!post?.data) return false;
  return post.data >= addDays(today, -days) && post.data <= today;
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return fallback;
  }
}

async function readChannel(url) {
  let html = await dumpChrome(url);
  if (!html || html.length < 500) {
    try {
      html = await fetchText(url);
    } catch {
      html = html || "";
    }
  }
  return html;
}

export async function refreshSocialContents({ days = DAYS } = {}) {
  const today = romeToday();
  const previous = await readJson(ARCHIVE, { peso: 1, posts: [], fonti: {}, copertura: {} });
  const errors = [];

  const facebookHtml = await readChannel(FB_PLUGIN);
  const instagramHtml = await readChannel(IG_PROFILE);
  const facebookPosts = parseFacebookPosts(htmlToText(facebookHtml), today).filter((post) => inLastDays(post, today, days));
  const instagramPosts = parseInstagramPosts(instagramHtml, today).filter((post) => inLastDays(post, today, days));
  if (!facebookPosts.length) errors.push("Facebook: nessun post dell'ultimo mese letto dalla pagina pubblica.");
  if (!instagramPosts.length) errors.push("Instagram: nessun post dell'ultimo mese letto dalla pagina pubblica.");

  const facebookOk = facebookPosts.length > 0;
  const instagramOk = instagramPosts.length > 0;
  const kept = (previous.posts || []).filter((post) => {
    if (!inLastDays(post, today, days)) return true;
    if (post.canale === "facebook" && !facebookOk) return true;
    if (post.canale === "instagram" && !instagramOk) return true;
    return false;
  });
  const merged = [...kept];
  const seen = new Set(kept.map((post) => fingerprint(post.canale, post.testo)));
  for (const post of [...facebookPosts, ...instagramPosts]) {
    const key = fingerprint(post.canale, post.testo);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(post);
  }
  merged.sort((a, b) => String(b.data).localeCompare(String(a.data)) || String(a.canale).localeCompare(String(b.canale)));

  const previousState = await readJson(STATE, {});
  const archive = {
    rilevatoIl: today,
    peso: previous.peso || 1,
    fonti: {
      facebook: "https://www.facebook.com/distrettolaghi",
      instagram: "https://www.instagram.com/lagomaggiore_turismo/",
    },
    copertura: {
      finestraGiorni: days,
      facebookUltimoMese: facebookPosts.length,
      instagramUltimoMese: instagramPosts.length,
      postArchivio: merged.length,
      nota: `Controllo dei contenuti social degli ultimi ${days} giorni su Facebook e Instagram. I post più vecchi restano in archivio. Facebook e Instagram mostrano senza accesso solo i post più recenti.`,
    },
    posts: merged,
  };

  await mkdir(path.dirname(ARCHIVE), { recursive: true });
  if (facebookOk || instagramOk) {
    await writeFile(ARCHIVE, `${JSON.stringify(archive, null, 2)}\n`);
  }
  const state = {
    lastAttemptAt: new Date().toISOString(),
    lastSuccessAt: facebookOk || instagramOk ? new Date().toISOString() : previousState.lastSuccessAt || "",
    days,
    facebook: facebookPosts.length,
    instagram: instagramPosts.length,
    posts: facebookOk || instagramOk ? merged.length : (previous.posts || []).length,
    errors,
  };
  await writeFile(STATE, `${JSON.stringify(state, null, 2)}\n`);
  return { ok: facebookOk || instagramOk, ...state, archive: facebookOk || instagramOk ? archive : previous };
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isDirectRun) {
  const days = Number(argValue("--days") || DAYS) || DAYS;
  const result = await refreshSocialContents({ days });
  console.log(JSON.stringify({
    ok: result.ok,
    facebook: result.facebook,
    instagram: result.instagram,
    posts: result.posts,
    errors: result.errors,
  }, null, 2));
  if (!result.ok) process.exit(1);
}
