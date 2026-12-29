import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { canonicalOrigin, loadDomains } from "./lib/domains.mjs";
import { decodeHtmlEntities } from "./lib/html-entities.mjs";

const domains = loadDomains();
const canonicalBase = canonicalOrigin(domains);
const robots = domains.allowIndex ? "index, follow" : "noindex, nofollow";

const types = [
  "evento", "luogo", "percorso_outdoor", "struttura", "ispirazione", "prodotto_enogastronomico",
  "ricetta", "webcam", "ebook", "article", "page", "categoria", "sottocategoria", "news_media_room",
  "foto_mediaroom", "video_mediaroom", "press_media_room", "monti_e_laghi_today", "amministrazione_trasparente",
];
const reserved = new Set(["/it", "/en", "/fr", "/de", "/it/eventi", "/it/esplora", "/it/esperienze", "/it/esperienze/enogastronomia", "/it/esperienze/escursioni-a-piedi", "/it/esperienze/escursioni-a-due-ruote", "/it/esperienze/benessere/acqua-terme", "/it/ospitalita", "/it/webcams", "/it/scegli", "/it/mio-viaggio", "/it/cerca", "/it/appena-conclusi", "/it/newsletter", "/it/assistente-virtuale", "/it/welcome-kit", "/it/laghi-e-isole", "/it/montagne-e-parchi"]);

function isAtPath(publicPath) {
  return publicPath === "/it/amministrazione-trasparente" || String(publicPath || "").startsWith("/it/amministrazione-trasparente/");
}

function atTrail(item, currentPath) {
  if (item.href === currentPath) return true;
  return (item.children || []).some((child) => atTrail(child, currentPath));
}

function renderAtMenu(items, currentPath, nested = false) {
  return `<ul class="${nested ? "at-menu-sub" : "at-menu-list"}">${(items || []).map((item) => {
    const children = item.children || [];
    const active = item.href === currentPath;
    const trail = active || children.some((child) => atTrail(child, currentPath));
    const cls = `${active ? " is-active" : ""}${trail ? " is-trail" : ""}`.trim();
    const current = active ? ' aria-current="page"' : "";
    if (children.length) {
      return `<li class="${cls}"><details${trail ? " open" : ""}><summary><a href="${esc(item.href)}"${current}>${esc(item.title)}</a></summary>${renderAtMenu(children, currentPath, true)}</details></li>`;
    }
    return `<li class="${cls}"><a href="${esc(item.href)}"${current}>${esc(item.title)}</a></li>`;
  }).join("")}</ul>`;
}

function renderAtSidebar(currentPath, items) {
  if (!items.length) return "";
  return `<nav class="at-menu" aria-label="Amministrazione trasparente"><p class="at-menu-title">Amministrazione trasparente</p>${renderAtMenu(items, currentPath)}</nav>`;
}

function esc(value) {
  return decodeHtmlEntities(String(value || "")).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

function safeHtml(html) {
  return String(html || "")
    .replace(/<p>\s*Tutte le informazioni riguardanti lo stato di apertura degli impianti[\s\S]*?<\/p>/gi, "")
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

function directLink(href, label) {
  return `<a class="btn btn-direct" href="${esc(href)}" rel="noopener noreferrer" aria-label="${esc(label)}">${esc(label)}</a>`;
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
const bookings = JSON.parse(await readFile("src/data/booking.json", "utf8"));
const mediaEmbeds = JSON.parse(await readFile("src/data/media-embeds.json", "utf8"));

function mediaHtml(publicPath) {
  const media = mediaEmbeds[publicPath];
  if (!media) return "";
  const podcast = media.podcast
    ? `<figure class="media-embed"><figcaption>Itinerari da ascoltare: ${esc(media.podcast.title)}</figcaption><iframe src="https://widget.spreaker.com/player?episode_id=${esc(media.podcast.id)}&theme=light&playlist=false" title="Podcast: ${esc(media.podcast.title)}" loading="lazy" allow="autoplay"></iframe><p><a href="https://www.spreaker.com/podcast/itinerari-da-ascoltare-distretto-turistico-dei-laghi--5715556" rel="noopener noreferrer">Apri il podcast su Spreaker</a></p></figure>`
    : "";
  const videos = (media.videos || []).map((video) => `<figure class="media-embed media-embed-video"><figcaption>${esc(video.title)}</figcaption><iframe src="https://www.youtube-nocookie.com/embed/${esc(video.id)}" title="${esc(video.title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe><p><a href="https://www.youtube.com/watch?v=${esc(video.id)}" rel="noopener noreferrer">Guarda il video su YouTube</a></p></figure>`).join("");
  return `<section class="media-embeds" aria-label="Podcast e video">${podcast}${videos}</section>`;
}
const today = romeToday();
let atMenuItems = [];
try { atMenuItems = JSON.parse(await readFile("data/archive/amministrazione-trasparente-menu.json", "utf8")).items || []; } catch { atMenuItems = []; }
if (!atMenuItems.length) {
  try { atMenuItems = JSON.parse(await readFile("src/data/at-menu.json", "utf8")).items || []; } catch { atMenuItems = []; }
}
let written = 0;

for (const type of types) {
  let items = [];
  try { items = JSON.parse(await readFile(`data/archive/${type}.json`, "utf8")); } catch { items = []; }
  for (const raw of items) {
    const item = {
      ...raw,
      title: decodeHtmlEntities(raw.title || ""),
      summary: decodeHtmlEntities(raw.summary || ""),
      imageAlt: decodeHtmlEntities(raw.imageAlt || ""),
      seoTitle: decodeHtmlEntities(raw.seoTitle || ""),
      seoDescription: decodeHtmlEntities(raw.seoDescription || ""),
      territory: decodeHtmlEntities(raw.territory || ""),
      comune: decodeHtmlEntities(raw.comune || ""),
    };
    if (!item.path?.startsWith("/it/") || reserved.has(item.path)) continue;
    const status = bucket(item, today);
    const notice = status === "expired"
      ? "<p class=\"notice\">Evento concluso. La scheda resta disponibile come riferimento storico.</p>"
      : status === "recent"
        ? "<p class=\"notice\">Evento appena concluso.</p>"
        : "";
    const isAt = item.type === "amministrazione_trasparente" || isAtPath(item.path);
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
      <div class="header-bar">
        <a href="/"><img class="logo" src="/logo.svg" alt="Distretto Turistico dei Laghi" width="136" height="32"></a>
        <div class="season-switch" role="group" aria-label="Stagione">
          <button type="button" data-season-set="winter">Autunno-Inverno</button>
          <button type="button" data-season-set="summer">Primavera-Estate</button>
        </div>
      </div>
      <div class="header-tools">
        <nav class="lang-switch" aria-label="Lingua">
          <span class="lang-current" lang="it" aria-current="true">IT</span>
        </nav>
        <a class="trip-link" href="/it/mio-viaggio">
          <svg class="heart-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.35 10.55 20.03C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
          <span class="trip-link-label">Il mio viaggio</span>
          <span data-trip-count>0</span>
        </a>
        <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="menu" aria-label="Apri il menu"><span class="menu-toggle-bars" aria-hidden="true"></span></button>
      </div>
      <nav class="nav" id="menu" aria-label="Sezioni del portale">
        <a href="/">Home</a><a href="/it/esplora">Esplora</a><a href="/it/esperienze">Esperienze</a><a href="/it/ospitalita">Ospitalità</a><a href="/it/eventi">Eventi</a><a href="/it/webcams">Webcam</a>
        <a href="/it/scegli">Scegli cosa fare</a>
        <a href="/it/cerca">Cerca</a>
      </nav>
    </div>
  </header>
  <main id="contenuto" class="portal-main">
    ${isAt ? '<div class="wrap at-layout">' : ""}
    <article class="${isAt ? "detail" : "wrap detail"}"${Number.isFinite(Number(item.geo?.lat)) && Number.isFinite(Number(item.geo?.lng)) ? ` data-lat="${esc(item.geo.lat)}" data-lng="${esc(item.geo.lng)}"` : ""}>
      <p class="kicker">${esc(isAt ? "Amministrazione trasparente" : (item.territory || item.type))}</p>
      <h1>${esc(item.title)}</h1>
      ${item.type === "evento" && item.start ? `<p>${esc(item.start === item.end ? item.start : `${item.start} – ${item.end}`)}</p>` : ""}
      ${notice}
      ${item.image ? `<img class="detail-image" src="${esc(item.image)}" alt="${esc(item.imageAlt || item.title)}" width="1400" height="800">` : ""}
      ${isAt ? "" : `<div class="detail-actions">
        <button class="heart" type="button" data-heart data-uuid="${esc(item.uuid)}" data-title="${esc(item.title)}" data-path="${esc(item.path)}" data-type="${esc(item.type)}" data-image="${esc(item.image)}"${Number.isFinite(Number(item.geo?.lat)) && Number.isFinite(Number(item.geo?.lng)) ? ` data-lat="${esc(item.geo.lat)}" data-lng="${esc(item.geo.lng)}"` : ""} aria-pressed="false"><svg class="heart-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.35 10.55 20.03C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg> <span data-heart-label>Salva nel mio viaggio</span></button>
        ${(() => { const href = String(item.website || "").replace(/^https?:\/\/(?:www\.)?distrettolaghi\.it(?=\/|$)/i, "") || ""; const local = href.startsWith("/") ? href : item.website; return local && local !== item.path ? directLink(local, item.type === "luogo" ? "Visita sito" : "Visita il sito") : ""; })()}
        ${(() => { if (item.type === "struttura") return ""; const found = item.type === "luogo" ? bookings[item.uuid] : null; const href = [item.bookingUrl, found?.bookingUrl].map((value) => String(value || "").trim()).find((value) => /^https?:\/\//i.test(value) && !/distrettolaghi\.it/i.test(value)) || ""; return href ? `<a class="btn btn-book" href="${esc(href)}" rel="noopener noreferrer">PRENOTA</a>` : ""; })()}
      </div>`}
      ${item.comune ? `<p><strong>Comune:</strong> ${esc(item.comune)}</p>` : ""}
      ${item.organizer ? `<p><strong>Organizzatore:</strong> ${esc(item.organizer)}</p>` : ""}
      <div class="detail-body">${safeHtml(item.bodyHtml)}</div>
      ${mediaHtml(item.path)}
    </article>
    ${isAt ? renderAtSidebar(item.path, atMenuItems) : ""}
    ${isAt ? "</div>" : ""}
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
