import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { canonicalOrigin, loadDomains } from "./lib/domains.mjs";

const domains = loadDomains();
const canonicalBase = canonicalOrigin(domains);
const robots = domains.allowIndex ? "index, follow" : "noindex, nofollow";

const types = [
  "evento", "luogo", "percorso_outdoor", "struttura", "ispirazione", "prodotto_enogastronomico",
  "ricetta", "webcam", "ebook", "article", "page", "categoria", "sottocategoria", "news_media_room",
  "foto_mediaroom", "video_mediaroom", "press_media_room", "monti_e_laghi_today", "amministrazione_trasparente",
];
const reserved = new Set(["/it", "/en", "/fr", "/de", "/it/eventi", "/it/esplora", "/it/esperienze", "/it/esperienze/enogastronomia", "/it/esperienze/escursioni-a-piedi", "/it/esperienze/escursioni-a-due-ruote", "/it/ospitalita", "/it/webcams", "/it/scegli", "/it/mio-viaggio", "/it/cerca", "/it/appena-conclusi"]);

function esc(value) {
  return String(value || "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

function safeHtml(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/\shref=(["'])https?:\/\/(?:www\.)?(?:distrettolaghi\.it|lagomaggiore\.it)([^"'#]*)/gi, (_match, quote, rest) => {
      const path = String(rest || "").split("?")[0];
      const href = path.startsWith("/") ? path || "/" : "/";
      return ` href=${quote}${href === "/it" || href === "/it/" ? "/" : href}`;
    })
    .replace(/\ssrc=(["'])\/(?!\/)/gi, ` src=$1${domains.drupalBaseUrl}/`);
}

function romeToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function siteHost(url) {
  const value = String(url || "").trim();
  if (!value) return "";
  try {
    const parsed = new URL(value.includes("://") ? value : `https://${value}`);
    return parsed.hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

function socioForWebsite(url, soci) {
  const host = siteHost(url);
  if (!host) return undefined;
  return soci.find((socio) => socio.tipo !== "Comune" && socio.sito && siteHost(socio.sito) === host);
}

function directLink(href, label, socio) {
  return `<a class="btn btn-direct${socio ? " btn-socio" : ""}" href="${esc(href)}" rel="noopener noreferrer" aria-label="${esc(label)}">${esc(label)}</a>`;
}

function bucket(item, today) {
  if (item.type !== "evento" || !item.start || !item.end) return item.type === "evento" ? "undated" : "";
  if (item.start <= today && today <= item.end) return "ongoing";
  if (item.start > today) return "future";
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() - 30);
  return item.end >= limit.toISOString().slice(0, 10) ? "recent" : "expired";
}

const shell = await readFile("dist/it/eventi/index.html", "utf8");
const css = [...shell.matchAll(/href="(\/_astro\/[^"]+\.css)"/g)].map((match) => match[1]);
const soci = JSON.parse(await readFile("data/source/soci.json", "utf8"));
const bookings = JSON.parse(await readFile("src/data/booking.json", "utf8"));
const today = romeToday();
let written = 0;

for (const type of types) {
  let items = [];
  try { items = JSON.parse(await readFile(`data/archive/${type}.json`, "utf8")); } catch { items = []; }
  for (const item of items) {
    if (!item.path?.startsWith("/it/") || reserved.has(item.path)) continue;
    const status = bucket(item, today);
    const notice = status === "expired"
      ? "<p class=\"notice\">Evento concluso. La scheda resta disponibile come riferimento storico.</p>"
      : status === "recent"
        ? "<p class=\"notice\">Evento appena concluso.</p>"
        : "";
    const html = `<!doctype html>
<html lang="it" data-season="winter" data-env="${domains.siteEnv}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(item.seoTitle || item.title)}</title>
  <meta name="description" content="${esc(item.seoDescription || item.summary || item.title)}">
  <meta name="robots" content="${robots}">
  <link rel="canonical" href="${canonicalBase}${esc(item.path)}">
  <link rel="alternate" hreflang="it" href="${canonicalBase}${esc(item.path)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Distretto Turistico dei Laghi">
  <meta property="og:locale" content="it_IT">
  <meta property="og:title" content="${esc(item.seoTitle || item.title)}">
  <meta property="og:description" content="${esc(item.seoDescription || item.summary || item.title)}">
  <meta property="og:url" content="${canonicalBase}${esc(item.path)}">
  ${item.image ? `<meta property="og:image" content="${esc(item.image)}">` : ""}
  <script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@type": item.type === "evento" ? "Event" : item.type === "struttura" ? "LodgingBusiness" : "TouristAttraction",
    name: item.title,
    description: item.seoDescription || item.summary || item.title,
    url: `${canonicalBase}${item.path}`,
    image: item.image || undefined,
  })}</script>
  <link rel="icon" href="/logo.svg">
  ${css.map((href) => `<link rel="stylesheet" href="${href}">`).join("\n  ")}
</head>
<body>
  <a class="skip" href="#contenuto">Salta al contenuto</a>
  <header class="site-header is-solid">
    <div class="header-inner">
      <a href="/"><img class="logo" src="/logo.svg" alt="Distretto Turistico dei Laghi" width="136" height="32"></a>
      <nav class="nav" aria-label="Sezioni del portale">
        <a href="/it/esplora">Esplora</a><a href="/it/esperienze">Esperienze</a><a href="/it/ospitalita">Ospitalità</a><a href="/it/eventi">Eventi</a><a href="/it/webcams">Webcam</a>
      </nav>
    </div>
  </header>
  <main id="contenuto" class="portal-main">
    <article class="wrap detail">
      <p class="kicker">${esc(item.territory || item.type)}</p>
      <h1>${esc(item.title)}</h1>
      ${item.type === "evento" && item.start ? `<p>${esc(item.start === item.end ? item.start : `${item.start} – ${item.end}`)}</p>` : ""}
      ${notice}
      ${item.image ? `<img class="detail-image" src="${esc(item.image)}" alt="${esc(item.imageAlt || item.title)}" width="1400" height="800">` : ""}
      <div class="detail-actions">
        <button class="heart" type="button" data-heart data-uuid="${esc(item.uuid)}" data-title="${esc(item.title)}" data-path="${esc(item.path)}" data-type="${esc(item.type)}" data-image="${esc(item.image)}">Salva nel mio viaggio</button>
        ${(() => { const href = String(item.website || "").replace(/^https?:\/\/(?:www\.)?distrettolaghi\.it(?=\/|$)/i, "") || ""; const local = href.startsWith("/") ? href : item.website; return local && local !== item.path ? directLink(local, item.type === "luogo" ? "Visita sito" : "Visita il sito", local.startsWith("/") ? undefined : socioForWebsite(item.website, soci)) : ""; })()}
        ${(() => { if (item.type === "struttura") return ""; const found = item.type === "luogo" ? bookings[item.uuid] : null; const href = [item.bookingUrl, found?.bookingUrl].map((value) => String(value || "").trim()).find((value) => /^https?:\/\//i.test(value) && !/distrettolaghi\.it/i.test(value)) || ""; return href ? `<a class="btn btn-book" href="${esc(href)}" rel="noopener noreferrer">PRENOTA</a>` : ""; })()}
      </div>
      ${item.comune ? `<p><strong>Comune:</strong> ${esc(item.comune)}</p>` : ""}
      ${item.organizer ? `<p><strong>Organizzatore:</strong> ${esc(item.organizer)}</p>` : ""}
      <div class="detail-body">${safeHtml(item.bodyHtml)}</div>
    </article>
  </main>
  <footer class="site-footer">
    <div class="wrap">
      <img class="logo" src="/logo.svg" alt="" width="136" height="32">
      <p>Distretto Turistico dei Laghi · Corso Italia 26, 28838 Stresa (VB)</p>
      <p><a href="tel:+39032330416">+39 0323 30416</a> · <a href="mailto:infoturismo@distrettolaghi.it">infoturismo@distrettolaghi.it</a></p>
      <div class="footer-links">
        <a href="/it/mio-viaggio">Il mio viaggio</a>
        <a href="/it/scegli">Scegli cosa fare</a>
        <a href="/it/privacy">Privacy</a>
        <a href="/it/cookie-policy">Cookie Policy</a>
        <a href="/it/amministrazione-trasparente">Amministrazione trasparente</a>
      </div>
      <p>Anteprima locale non indicizzata.</p>
    </div>
  </footer>
  <script src="/portal.js" defer></script>
</body>
</html>`;
    const dir = path.join("dist", item.path);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "index.html"), html);
    written += 1;
  }
}

console.log(`Schede generate: ${written}`);
