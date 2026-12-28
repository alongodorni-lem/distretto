import { mkdir, readFile, writeFile } from "node:fs/promises";

const BOOK = /prenot|booking|bigliett|ticket|book-now|reserve/i;
const NOT_BOOK = /appuntament|anagrafe|protocollo|carta-identita|tributi|pagopa/i;
const MAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

function decode(value) {
  return value
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"');
}

function isBookingUrl(url) {
  if (!BOOK.test(url) || NOT_BOOK.test(url)) return false;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("comune.") && /prenotazion/i.test(parsed.pathname + parsed.search)) return false;
  } catch {
    return false;
  }
  return true;
}

function abs(href, base) {
  try {
    return new URL(href, base).href;
  } catch {
    return "";
  }
}

function hrefs(html, base) {
  return [...html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map((match) => ({
    href: abs(match[1], base),
    raw: match[1],
  })).filter((item) => item.href);
}

function bookingFromHtml(html, base) {
  const found = hrefs(html, base).filter((item) => isBookingUrl(item.href) || isBookingUrl(item.raw));
  const bookingUrl = decode(found.find((item) => /^https?:/i.test(item.href))?.href || "");
  const text = decode(html.replace(/<[^>]+>/g, " "));
  const visitBook = /prenot\w*\s+(la\s+)?(visita|bigliett)|booking|bigliett/i.test(text);
  const mailLink = hrefs(html, base).find((item) => item.raw.toLowerCase().startsWith("mailto:") && visitBook);
  const emails = [...decode(html).matchAll(MAIL)].map((match) => match[0].toLowerCase());
  const bookingEmail = mailLink
    ? decode(mailLink.raw.replace(/^mailto:/i, "").split("?")[0]).toLowerCase()
    : (visitBook ? emails.find((email) => /prenot|booking|bigliett|ticket|visite/i.test(email)) || "" : "");
  if (/mailcertificata|pec\./i.test(bookingEmail)) return { bookingUrl, bookingEmail: "" };
  return { bookingUrl, bookingEmail };
}

async function fetchHtml(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: { "user-agent": "DistrettoLaghiLocalCheck/1.0" },
    });
    if (!response.ok) return "";
    const type = response.headers.get("content-type") || "";
    if (!type.includes("html") && !type.includes("text")) return "";
    return await response.text();
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

const luoghi = JSON.parse(await readFile("data/archive/luogo.json", "utf8"));
const out = {};
let done = 0;

async function check(item) {
  const scheda = bookingFromHtml(`${item.bodyHtml || ""} ${(item.links || []).join(" ")}`, item.website || "https://www.distrettolaghi.it");
  let bookingUrl = item.bookingUrl || scheda.bookingUrl;
  let bookingEmail = scheda.bookingEmail;
  const site = item.website || "";
  if (site && /^https?:/i.test(site)) {
    const html = await fetchHtml(site);
    if (html) {
      const fromSite = bookingFromHtml(html, site);
      bookingUrl = bookingUrl || fromSite.bookingUrl;
      bookingEmail = bookingEmail || fromSite.bookingEmail;
      if (!bookingUrl) {
        const next = hrefs(html, site).find((link) => isBookingUrl(link.href) && link.href.startsWith("http"));
        if (next) {
          const page = await fetchHtml(next.href);
          const deeper = bookingFromHtml(page, next.href);
          bookingUrl = deeper.bookingUrl || next.href;
          bookingEmail = bookingEmail || deeper.bookingEmail;
        }
      }
    }
  }
  out[item.uuid] = {
    visitUrl: bookingUrl || site,
    bookingUrl,
    bookingEmail,
  };
  done += 1;
  if (done % 20 === 0) console.log(`checked ${done}/${luoghi.length}`);
}

const queue = [...luoghi];
const workers = Array.from({ length: 6 }, async () => {
  while (queue.length) {
    const item = queue.shift();
    if (item) await check(item);
  }
});
await Promise.all(workers);

await mkdir("src/data", { recursive: true });
await writeFile("src/data/booking.json", JSON.stringify(out));
const book = Object.values(out).filter((item) => item.bookingUrl || item.bookingEmail).length;
const visit = Object.values(out).filter((item) => item.visitUrl).length;
console.log(`booking ${book}, visit ${visit}, total ${luoghi.length}`);
