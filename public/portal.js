const TRIP_KEY = "ddl-trip";
const PLAN_KEY = "ddl-trip-plan";
const PREF_KEY = "ddl-prefs";
const SEASON_KEY = "ddl-season";

function romeToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function addDays(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function autoSeason(today = romeToday()) {
  const md = today.slice(5);
  return md >= "04-01" && md <= "09-30" ? "summer" : "winter";
}

function readTrip() {
  try { return JSON.parse(localStorage.getItem(TRIP_KEY) || "[]"); } catch { return []; }
}

function writeTrip(items) {
  localStorage.setItem(TRIP_KEY, JSON.stringify(items));
  document.querySelectorAll("[data-trip-count]").forEach((node) => { node.textContent = String(items.length); });
  const empty = items.length === 0;
  document.body.classList.toggle("trip-empty", empty);
  document.body.classList.toggle("trip-has-items", !empty);
  document.querySelectorAll("[data-trip-empty-hint], [data-trip-empty]").forEach((node) => { node.hidden = !empty; });
}

function applySeason(season, manual) {
  document.documentElement.dataset.season = season;
  document.querySelectorAll("[data-season-set]").forEach((button) => {
    button.setAttribute("aria-pressed", button.getAttribute("data-season-set") === season ? "true" : "false");
  });
  document.querySelectorAll("[data-season-panel]").forEach((panel) => {
    panel.hidden = panel.getAttribute("data-season-panel") !== season;
  });
  if (manual) localStorage.setItem(SEASON_KEY, season);
  filterSeasonLists();
  const experienceList = document.querySelector("[data-experience-list]");
  if (experienceList) {
    experienceList.setAttribute("data-expanded", "false");
    experienceList.setAttribute("data-show-all", "false");
  }
  applyExperienceFilters();
  if (document.querySelector("[data-explore-results]:not([hidden])")) refreshExploreLists(document.querySelector("[data-explore-results]"));
}

function initSeason() {
  const saved = localStorage.getItem(SEASON_KEY);
  applySeason(saved || autoSeason(), false);
  document.querySelectorAll("[data-season-set]").forEach((button) => {
    button.addEventListener("click", () => applySeason(button.getAttribute("data-season-set"), true));
  });
  document.querySelector("[data-season-auto]")?.addEventListener("click", () => {
    localStorage.removeItem(SEASON_KEY);
    applySeason(autoSeason(), false);
  });
}

function initAtMenu() {
  document.querySelectorAll(".at-menu summary a").forEach((link) => {
    link.addEventListener("click", (event) => event.stopPropagation());
  });
}

function initHeader() {
  const header = document.querySelector(".site-header");
  const toggle = document.querySelector(".menu-toggle");
  const menu = document.querySelector("#menu");
  const sync = () => header?.classList.toggle("is-solid", window.scrollY > 24 || !document.querySelector(".hero"));
  sync();
  window.addEventListener("scroll", sync, { passive: true });
  toggle?.addEventListener("click", () => {
    const open = menu?.classList.toggle("open");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.setAttribute("aria-label", open ? "Chiudi il menu" : "Apri il menu");
  });
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

function validCoord(lat, lng) {
  if (lat === null || lng === null || lat === undefined || lng === undefined || lat === "" || lng === "") return null;
  const y = Number(lat);
  const x = Number(lng);
  if (!Number.isFinite(y) || !Number.isFinite(x)) return null;
  if (Math.abs(y) > 90 || Math.abs(x) > 180) return null;
  if (y === 0 && x === 0) return null;
  return { lat: y, lng: x };
}

function paintHeart(button, saved) {
  const title = button.getAttribute("data-title") || "";
  button.setAttribute("aria-pressed", saved ? "true" : "false");
  if (title) button.setAttribute("aria-label", saved ? `Rimuovi ${title} dal mio viaggio` : `Salva ${title} nel mio viaggio`);
  const label = button.querySelector("[data-heart-label]");
  if (label) label.textContent = saved ? "Salvato nel mio viaggio" : "Salva nel mio viaggio";
}

function tripItemFromButton(button) {
  const geo = validCoord(button.getAttribute("data-lat"), button.getAttribute("data-lng"));
  return {
    uuid: button.getAttribute("data-uuid"),
    title: button.getAttribute("data-title"),
    path: button.getAttribute("data-path"),
    type: button.getAttribute("data-type"),
    image: button.getAttribute("data-image"),
    start: button.getAttribute("data-start") || "",
    end: button.getAttribute("data-end") || "",
    territory: button.getAttribute("data-territory") || "",
    comune: button.getAttribute("data-comune") || "",
    lat: geo ? geo.lat : "",
    lng: geo ? geo.lng : "",
  };
}

function readPlan() {
  try { return JSON.parse(localStorage.getItem(PLAN_KEY) || "null"); } catch { return null; }
}

function writePlan(plan) {
  if (!plan) localStorage.removeItem(PLAN_KEY);
  else localStorage.setItem(PLAN_KEY, JSON.stringify(plan));
}

function syncPlanWithTrip(trip) {
  const plan = readPlan();
  if (!plan || !Array.isArray(plan.stops)) return null;
  const ids = new Set(trip.map((item) => item.uuid));
  const stops = plan.stops.filter((stop) => ids.has(stop.uuid)).map((stop, index) => ({ ...stop, stop: index + 1 }));
  if (!stops.length) {
    writePlan(null);
    return null;
  }
  const next = { ...plan, stops };
  writePlan(next);
  return next;
}

function removeFavorite(uuid) {
  const next = readTrip().filter((item) => item.uuid !== uuid);
  writeTrip(next);
  document.querySelectorAll("[data-heart]").forEach((button) => {
    if (button.getAttribute("data-uuid") === uuid) paintHeart(button, false);
  });
  syncPlanWithTrip(next);
  if (document.querySelector("[data-trip-list]")) renderTripPage();
}

function initHearts() {
  const trip = readTrip();
  writeTrip(trip);
  document.querySelectorAll("[data-heart]").forEach((button) => {
    const uuid = button.getAttribute("data-uuid");
    paintHeart(button, trip.some((item) => item.uuid === uuid));
    button.addEventListener("click", () => {
      const current = readTrip();
      const exists = current.some((item) => item.uuid === uuid);
      const next = exists ? current.filter((item) => item.uuid !== uuid) : [...current, tripItemFromButton(button)];
      writeTrip(next);
      paintHeart(button, !exists);
      if (exists) syncPlanWithTrip(next);
      else if (readPlan()) writePlan(null);
      if (document.querySelector("[data-trip-list]")) renderTripPage();
    });
  });
}

function eventDays(item) {
  if (!item.start || !item.end) return 0;
  const start = Date.parse(`${item.start}T00:00:00Z`);
  const end = Date.parse(`${item.end}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 0;
  return Math.round((end - start) / 86400000) + 1;
}

function isLongSavedEvent(item) {
  return item.type === "evento" && eventDays(item) > 10;
}

function sortByDate(items) {
  return [...items].sort((a, b) => String(a.start || "").localeCompare(String(b.start || "")) || String(a.title || "").localeCompare(String(b.title || ""), "it"));
}

function tripTypeLabel(type) {
  return ({
    luogo: "Luogo",
    evento: "Evento",
    percorso_outdoor: "Percorso",
    struttura: "Ospitalità",
    ispirazione: "Esperienza",
    webcam: "Webcam",
    ricetta: "Ricetta",
    prodotto_enogastronomico: "Prodotto",
  })[type] || type || "Tappa";
}

function tripCard(item) {
  const image = item.image ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" width="720" height="480" loading="lazy" />` : `<span class="content-card-fallback"></span>`;
  return `<article class="content-card"><a class="content-card-link" href="${escapeHtml(item.path)}">${image}<span class="content-card-body"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(tripTypeLabel(item.type))}</span></span></a><button class="trip-remove" type="button" data-trip-remove data-uuid="${escapeHtml(item.uuid)}" aria-label="Rimuovi ${escapeHtml(item.title)} dal mio viaggio"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l1 2h5v2H3V5h5l1-2zm1 6h2v10h-2V9zm4 0h2v10h-2V9zM6 7h12l-1 14H7L6 7z"/></svg></button></article>`;
}

function orderedTripStops(trip) {
  const others = trip.filter((item) => item.type !== "evento");
  const events = trip.filter((item) => item.type === "evento");
  const short = sortByDate(events.filter((item) => !isLongSavedEvent(item)));
  const long = sortByDate(events.filter((item) => isLongSavedEvent(item)));
  return [...others, ...short, ...long];
}

function readTripCatalog() {
  const node = document.querySelector("#trip-catalog");
  try { return JSON.parse(node?.textContent || "{}"); } catch { return {}; }
}

function mapsUrl(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
}

function renderTripPage() {
  const list = document.querySelector("[data-trip-list]");
  if (!list) return;
  const actions = document.querySelector("[data-trip-actions]");
  const generateBtn = document.querySelector("[data-generate-trip]");
  const downloadBtn = document.querySelector("[data-download-trip]");
  const planBox = document.querySelector("[data-trip-plan]");
  const trip = readTrip();
  const plan = syncPlanWithTrip(trip);
  const emptyBox = document.querySelector("[data-trip-empty]");
  if (!trip.length) {
    list.innerHTML = "";
    if (emptyBox) emptyBox.hidden = false;
    if (actions) actions.hidden = true;
    if (planBox) {
      planBox.hidden = true;
      planBox.innerHTML = "";
    }
    if (downloadBtn) downloadBtn.hidden = true;
    if (tripPdfUrl) {
      URL.revokeObjectURL(tripPdfUrl);
      tripPdfUrl = "";
    }
    return;
  }
  if (emptyBox) emptyBox.hidden = true;
  if (actions) actions.hidden = false;
  if (generateBtn) generateBtn.hidden = false;
  if (downloadBtn) downloadBtn.hidden = !plan;
  if (planBox) {
    if (plan) {
      planBox.hidden = false;
      planBox.innerHTML = `<h2>Percorso scelto</h2><ol>${plan.stops.map((stop) => {
        const geo = validCoord(stop.lat, stop.lng);
        const maps = geo ? ` · <a href="${mapsUrl(geo.lat, geo.lng)}" rel="noopener noreferrer">Indicazioni Google Maps</a>` : "";
        return `<li><a href="${escapeHtml(stop.path)}">${escapeHtml(stop.title)}</a> <span>${escapeHtml(tripTypeLabel(stop.type))}</span>${maps}</li>`;
      }).join("")}</ol>`;
    } else {
      planBox.hidden = true;
      planBox.innerHTML = "";
    }
  }
  const others = trip.filter((item) => item.type !== "evento");
  const events = trip.filter((item) => item.type === "evento");
  const short = sortByDate(events.filter((item) => !isLongSavedEvent(item)));
  const long = sortByDate(events.filter((item) => isLongSavedEvent(item)));
  list.innerHTML = [
    others.length ? `<div class="card-grid">${others.map(tripCard).join("")}</div>` : "",
    short.length ? `<section class="event-block"><h2>Eventi</h2><div class="card-grid">${short.map(tripCard).join("")}</div></section>` : "",
    long.length ? `<section class="event-rassegne"><h2>Rassegne e mostre</h2><div class="card-grid">${long.map(tripCard).join("")}</div></section>` : "",
  ].join("") || "<p>Non hai ancora salvato nulla.</p>";
}

function htmlToText(html) {
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  return (doc.body?.textContent || "").replace(/\s+/g, " ").trim();
}

function uniqueUrls(urls) {
  const seen = new Set();
  return urls.filter((url) => {
    const value = String(url || "").trim();
    if (!value || seen.has(value) || !/\.(jpe?g|png|webp|gif)(\?|$)/i.test(value)) return false;
    seen.add(value);
    return true;
  });
}

async function loadStopDetails(item) {
  const catalog = readTripCatalog()[item.uuid] || {};
  const geo = validCoord(item.lat, item.lng) || validCoord(catalog.geo?.lat, catalog.geo?.lng);
  const details = {
    ...item,
    summary: catalog.summary || "",
    body: "",
    place: "",
    comune: item.comune || "",
    hours: "",
    phone: "",
    organizer: "",
    images: uniqueUrls([item.image, ...(catalog.gallery || [])]),
    lat: geo ? geo.lat : "",
    lng: geo ? geo.lng : "",
  };
  if (!item.path) return details;
  try {
    const response = await fetch(item.path);
    if (!response.ok) return details;
    const doc = new DOMParser().parseFromString(await response.text(), "text/html");
    const article = doc.querySelector("article.detail") || doc.querySelector("article");
    details.body = htmlToText(article?.querySelector(".detail-body")?.innerHTML || "");
    details.place = article?.querySelector("p strong")?.parentElement?.textContent?.replace(/^Luogo:\s*/i, "") || details.place;
    const paragraphs = [...(article?.querySelectorAll(":scope > p") || [])].map((node) => node.textContent.trim());
    paragraphs.forEach((text) => {
      if (/^Luogo:/i.test(text)) details.place = text.replace(/^Luogo:\s*/i, "");
      if (/^Comune:/i.test(text)) details.comune = text.replace(/^Comune:\s*/i, "");
      if (/^Organizzatore:/i.test(text)) details.organizer = text.replace(/^Organizzatore:\s*/i, "");
      if (/^Orari:/i.test(text)) details.hours = text.replace(/^Orari:\s*/i, "");
      if (/^Telefono:/i.test(text)) details.phone = text.replace(/^Telefono:\s*/i, "");
    });
    const pageGeo = validCoord(article?.getAttribute("data-lat"), article?.getAttribute("data-lng"));
    if (pageGeo) {
      details.lat = pageGeo.lat;
      details.lng = pageGeo.lng;
    }
    const pageImages = [...(article?.querySelectorAll("img") || [])].map((img) => img.getAttribute("src"));
    details.images = uniqueUrls([item.image, ...pageImages, ...(catalog.gallery || [])]).slice(0, 4);
    if (!details.body) details.body = htmlToText(article?.innerHTML || "");
  } catch {
    details.body = details.body || "";
  }
  return details;
}

function pdfEscape(text) {
  return String(text || "").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function toWinAnsi(text) {
  const map = { "à": "\xE0", "á": "\xE1", "è": "\xE8", "é": "\xE9", "ì": "\xEC", "í": "\xED", "ò": "\xF2", "ó": "\xF3", "ù": "\xF9", "ú": "\xFA", "À": "\xC0", "È": "\xC8", "É": "\xC9", "Ì": "\xCC", "Ò": "\xD2", "Ù": "\xD9", "’": "'", "‘": "'", "“": "\"", "”": "\"", "–": "-", "—": "-", "€": "EUR", "…": "..." };
  return String(text || "").split("").map((char) => {
    if (map[char]) return map[char];
    const code = char.charCodeAt(0);
    if (code === 9 || code === 10 || code === 13) return " ";
    if (code < 128 || (code >= 160 && code <= 255)) return char;
    return "?";
  }).join("");
}

function wrapPdfText(text, maxChars) {
  const words = toWinAnsi(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";
  words.forEach((word) => {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars) current = next;
    else {
      if (current) lines.push(current);
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
    }
  });
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function jpegSize(bytes) {
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset] !== 0xFF) break;
    const marker = bytes[offset + 1];
    const size = (bytes[offset + 2] << 8) + bytes[offset + 3];
    if (marker >= 0xC0 && marker <= 0xC3) {
      return { height: (bytes[offset + 5] << 8) + bytes[offset + 6], width: (bytes[offset + 7] << 8) + bytes[offset + 8] };
    }
    offset += 2 + size;
  }
  return null;
}

function imageCandidates(url) {
  const list = [];
  try {
    const parsed = new URL(url, location.href);
    if (/distrettolaghi\.it$/i.test(parsed.hostname)) list.push(`/ddl${parsed.pathname}${parsed.search}`);
    list.push(parsed.href);
  } catch {
    if (url) list.push(url);
  }
  return [...new Set(list)];
}

async function blobToJpeg(blob) {
  const bitmap = await createImageBitmap(blob);
  const maxWidth = 900;
  const scale = Math.min(1, maxWidth / bitmap.width);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  const jpegBlob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.74));
  if (!jpegBlob) return null;
  const bytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const size = jpegSize(bytes) || { width, height };
  return { bytes, width: size.width, height: size.height };
}

async function loadPdfImage(url) {
  for (const candidate of imageCandidates(url)) {
    try {
      const response = await fetch(candidate);
      if (!response.ok) continue;
      const image = await blobToJpeg(await response.blob());
      if (image) return image;
    } catch {
      /* try next source */
    }
  }
  return null;
}

function concatBytes(chunks) {
  const size = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  chunks.forEach((chunk) => {
    out.set(chunk, offset);
    offset += chunk.length;
  });
  return out;
}

function latin1Bytes(text) {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i) & 0xff;
  return bytes;
}

async function buildTripPdf(plan) {
  const stops = [];
  for (const stop of plan.stops) stops.push(await loadStopDetails(stop));
  const images = [];
  for (const stop of stops) {
    stop.pdfImages = [];
    for (const url of stop.images.slice(0, 3)) {
      const image = await loadPdfImage(url);
      if (image) {
        images.push(image);
        stop.pdfImages.push(images.length);
      }
    }
  }

  const pageWidth = 595;
  const pageHeight = 842;
  const margin = 48;
  const pages = [];
  let commands = [];
  let annots = [];
  let y = pageHeight - margin;

  const pushPage = () => {
    pages.push({ commands: commands.join("\n"), annots: annots.slice() });
    commands = [];
    annots = [];
    y = pageHeight - margin;
  };
  const ensure = (needed) => {
    if (y - needed < margin) pushPage();
  };
  const addText = (text, size, x = margin) => {
    wrapPdfText(text, Math.floor((pageWidth - margin - x) / (size * 0.48))).forEach((line) => {
      ensure(size + 6);
      commands.push(`BT /F1 ${size} Tf ${x} ${y} Td (${pdfEscape(line)}) Tj ET`);
      y -= size + 5;
    });
  };
  const addLink = (label, url) => {
    const text = toWinAnsi(label);
    ensure(18);
    const width = Math.min(pageWidth - margin * 2, text.length * 6.2);
    commands.push(`BT /F1 11 Tf 0.12 0.36 0.45 rg ${margin} ${y} Td (${pdfEscape(text)}) Tj ET`);
    commands.push("0 0 0 rg");
    annots.push({ rect: [margin, y - 3, margin + width, y + 12], url });
    y -= 18;
  };

  addText("Distretto Turistico dei Laghi", 11);
  addText("Il mio viaggio", 22);
  addText(`Percorso scelto · ${stops.length} ${stops.length === 1 ? "tappa" : "tappe"}`, 12);
  y -= 8;

  stops.forEach((stop) => {
    ensure(80);
    addText(`${stop.stop}. ${stop.title}`, 16);
    addText([tripTypeLabel(stop.type), stop.comune || stop.territory, stop.start && stop.end ? (stop.start === stop.end ? stop.start : `${stop.start} - ${stop.end}`) : ""].filter(Boolean).join(" · "), 11);
    if (stop.place) addText(`Luogo: ${stop.place}`, 11);
    if (stop.organizer) addText(`Organizzatore: ${stop.organizer}`, 11);
    if (stop.hours) addText(`Orari: ${stop.hours}`, 11);
    if (stop.phone) addText(`Telefono: ${stop.phone}`, 11);
    stop.pdfImages.forEach((imageIndex) => {
      const image = images[imageIndex - 1];
      const drawWidth = pageWidth - margin * 2;
      const drawHeight = Math.min(220, drawWidth * (image.height / image.width));
      ensure(drawHeight + 12);
      y -= drawHeight;
      commands.push(`q ${drawWidth} 0 0 ${drawHeight} ${margin} ${y} cm /Im${imageIndex} Do Q`);
      y -= 12;
    });
    if (stop.body) addText(stop.body, 11);
    const geo = validCoord(stop.lat, stop.lng);
    if (geo) addLink("Indicazioni Google Maps", mapsUrl(geo.lat, geo.lng));
    if (stop.path) addLink("Apri la scheda", `${location.origin}${stop.path}`);
    y -= 12;
  });
  pushPage();

  const objects = [];
  const addObject = (content) => {
    objects.push(content);
    return objects.length;
  };
  const fontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const imageIds = images.map((image) => addObject({
    dict: `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.bytes.length} >>`,
    stream: image.bytes,
  }));
  const pageIds = [];
  pages.forEach((page) => {
    const annotIds = page.annots.map((annot) => addObject(`<< /Type /Annot /Subtype /Link /Rect [${annot.rect.join(" ")}] /Border [0 0 0] /A << /S /URI /URI (${pdfEscape(annot.url)}) >> >>`));
    const contentId = addObject({ dict: `<< /Length ${page.commands.length} >>`, stream: latin1Bytes(page.commands) });
    const xobjects = imageIds.map((id, index) => `/Im${index + 1} ${id} 0 R`).join(" ");
    const annotRef = annotIds.length ? `/Annots [${annotIds.map((id) => `${id} 0 R`).join(" ")}]` : "";
    pageIds.push(addObject(`<< /Type /Page /Parent PAGES /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${fontId} 0 R >> /XObject << ${xobjects} >> >> ${annotRef} >>`));
  });
  const pagesId = addObject(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`);
  const catalogId = addObject(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  objects[pagesId - 1] = objects[pagesId - 1];
  pageIds.forEach((id) => {
    objects[id - 1] = String(objects[id - 1]).replace("/Parent PAGES", `/Parent ${pagesId} 0 R`);
  });

  const chunks = [latin1Bytes("%PDF-1.4\n")];
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
    if (typeof object === "string") {
      chunks.push(latin1Bytes(`${index + 1} 0 obj\n${object}\nendobj\n`));
    } else {
      chunks.push(latin1Bytes(`${index + 1} 0 obj\n${object.dict}\nstream\n`));
      chunks.push(object.stream);
      chunks.push(latin1Bytes("\nendstream\nendobj\n"));
    }
  });
  const xrefStart = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    xref += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  chunks.push(latin1Bytes(xref));
  return concatBytes(chunks);
}

let tripPdfUrl = "";

function setDownloadTripState(label, ready) {
  const button = document.querySelector("[data-download-trip]");
  if (!button) return;
  button.textContent = label;
  button.setAttribute("aria-disabled", ready ? "false" : "true");
  if (ready && tripPdfUrl) {
    button.setAttribute("href", tripPdfUrl);
    button.setAttribute("download", "il-mio-viaggio.pdf");
    button.setAttribute("target", "_blank");
    button.setAttribute("rel", "noopener");
  } else {
    button.setAttribute("href", "#");
    button.removeAttribute("download");
  }
}

async function prepareTripPdf() {
  const plan = readPlan();
  const button = document.querySelector("[data-download-trip]");
  if (!plan?.stops?.length) return;
  if (button) {
    button.hidden = false;
    setDownloadTripState("Preparazione PDF...", false);
  }
  try {
    const bytes = await buildTripPdf(plan);
    const blob = new Blob([bytes], { type: "application/pdf" });
    if (tripPdfUrl) URL.revokeObjectURL(tripPdfUrl);
    tripPdfUrl = URL.createObjectURL(blob);
    setDownloadTripState("Apri / Scarica PDF", true);
  } catch {
    setDownloadTripState("Riprova a preparare il PDF", false);
  }
}

async function downloadTripPdf(event) {
  const button = document.querySelector("[data-download-trip]");
  if (!tripPdfUrl) {
    event?.preventDefault();
    await prepareTripPdf();
    if (tripPdfUrl && button) button.click();
    return;
  }
}

function initTripPage() {
  const list = document.querySelector("[data-trip-list]");
  if (!list) return;
  renderTripPage();
  document.querySelector("[data-generate-trip]")?.addEventListener("click", () => {
    const stops = orderedTripStops(readTrip()).map((item, index) => ({ ...item, stop: index + 1 }));
    if (!stops.length) return;
    writePlan({ generatedAt: new Date().toISOString(), stops });
    renderTripPage();
    prepareTripPdf();
  });
  document.querySelector("[data-download-trip]")?.addEventListener("click", (event) => {
    downloadTripPdf(event);
  });
  if (readPlan()?.stops?.length) prepareTripPdf();
  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-trip-remove]");
    if (!button) return;
    event.preventDefault();
    removeFavorite(button.getAttribute("data-uuid"));
  });
}

function eventVisible(card, filters) {
  const start = card.getAttribute("data-start");
  const end = card.getAttribute("data-end");
  const today = romeToday();
  if (!start || !end) return false;
  if (end < addDays(today, -30) && !filters.recent) return false;
  if (filters.territory && card.getAttribute("data-territory") !== filters.territory) return false;
  if (filters.q) {
    const text = card.textContent.toLowerCase();
    if (!text.includes(filters.q)) return false;
  }
  let from = filters.from;
  let to = filters.to;
  if (filters.when === "today") { from = today; to = today; }
  if (filters.when === "tomorrow") { from = addDays(today, 1); to = from; }
  if (filters.when === "7") { from = today; to = addDays(today, 7); }
  if (filters.when === "30") { from = today; to = addDays(today, 30); }
  if (filters.when === "weekend") {
    const day = new Date(`${today}T00:00:00Z`).getUTCDay();
    const saturday = day === 6 ? today : addDays(today, (6 - day + 7) % 7);
    from = day === 0 ? today : saturday;
    to = day === 0 ? today : addDays(saturday, 1);
  }
  if (from && end < from) return false;
  if (to && start > to) return false;
  return true;
}

function initEvents() {
  const form = document.querySelector("[data-event-filters]");
  const groups = document.querySelector("[data-event-groups]");
  if (!form || !groups) return;
  const apply = () => {
    const data = new FormData(form);
    const filters = {
      when: data.get("when"),
      from: data.get("from"),
      to: data.get("to"),
      territory: data.get("territory"),
      q: String(data.get("q") || "").toLowerCase(),
    };
    let visible = 0;
    groups.querySelectorAll("[data-card]").forEach((card) => {
      const show = eventVisible(card, filters);
      card.hidden = !show;
      if (!show) card.removeAttribute("data-row-hide");
      if (show) visible += 1;
    });
    groups.querySelectorAll("[data-event-block]").forEach((block) => {
      block.hidden = ![...block.querySelectorAll("[data-card]")].some((card) => !card.hidden);
    });
    const count = document.querySelector("[data-event-count]");
    if (count) count.textContent = `${visible} eventi in programma`;
    groups.querySelectorAll(".card-grid").forEach((grid) => grid.setAttribute("data-expanded", "false"));
    applyCardRowLimits();
  };
  form.addEventListener("input", apply);
  apply();
}

function initChooser() {
  const form = document.querySelector("[data-chooser]");
  if (!form) return;
  const saved = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
  (saved.categories || []).forEach((value) => {
    form.querySelectorAll('input[name="category"]').forEach((input) => {
      if (input.value === value) input.checked = true;
    });
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const prefs = {
      categories: data.getAll("category"),
      when: data.get("when") || "",
      where: data.get("where") || "",
      who: data.get("who") || "",
      from: data.get("from") || "",
      to: data.get("to") || "",
    };
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    location.href = "/it/esperienze";
  });
  form.querySelector("[data-clear-prefs]")?.addEventListener("click", () => localStorage.removeItem(PREF_KEY));
}

function initPreferences() {
  if (document.querySelector("[data-experience-filters]")) return;
  const list = document.querySelector("[data-prefer-list]");
  if (!list) return;
  const prefs = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
  const categories = prefs.categories || [];
  if (!categories.length && !prefs.where) return;
  let visible = 0;
  list.querySelectorAll("[data-card]").forEach((card) => {
    const cardCategories = (card.getAttribute("data-subcategories") || "").split("|").filter(Boolean);
    const territoryOk = !prefs.where || card.getAttribute("data-territory") === prefs.where;
    const categoryOk = !categories.length || categories.some((category) => cardCategories.includes(category));
    const show = territoryOk && categoryOk;
    card.toggleAttribute("data-pref-hide", !show);
    card.hidden = !show;
    if (!show) card.removeAttribute("data-row-hide");
    if (show) visible += 1;
  });
  const note = document.createElement("p");
  note.className = "wrap";
  note.textContent = `${visible} esperienze compatibili con le tue preferenze.`;
  list.before(note);
}

function cardSeason(card) {
  const seasons = (card.getAttribute("data-seasons") || "").split(",").filter(Boolean);
  if (!seasons.length || seasons.includes("all") || (seasons.includes("winter") && seasons.includes("summer"))) return "all";
  if (seasons.includes("winter")) return "winter";
  if (seasons.includes("summer")) return "summer";
  return "all";
}

function cardMatchesSeason(card) {
  const season = document.documentElement.dataset.season || "winter";
  const itemSeason = cardSeason(card);
  return itemSeason === "all" || itemSeason === season;
}

function filterSeasonLists() {
  document.querySelectorAll("[data-season-list]").forEach((list) => {
    list.querySelectorAll(":scope > [data-card]").forEach((card) => {
      const ok = cardMatchesSeason(card);
      card.toggleAttribute("data-off-season", !ok);
      if (!ok) {
        card.hidden = true;
        card.removeAttribute("data-row-hide");
      } else if (!card.closest("[data-explore-list]") && !card.hasAttribute("data-pref-hide") && !card.closest("[data-experience-list]")) card.hidden = false;
    });
  });
  applyCardRowLimits();
}

function cardGridColumns(grid) {
  const template = getComputedStyle(grid).gridTemplateColumns;
  if (!template || template === "none") return 1;
  return Math.max(1, template.split(" ").filter(Boolean).length);
}

function applyCardRowLimits() {
  document.querySelectorAll(".card-grid").forEach((grid) => {
    if (grid.hasAttribute("data-experience-list") || grid.hasAttribute("data-explore-list")) return;
    if (grid.closest("[hidden]")) {
      const hiddenMore = grid.parentElement?.querySelector(":scope > [data-row-more]");
      if (hiddenMore) hiddenMore.hidden = true;
      return;
    }
    const cards = [...grid.querySelectorAll(":scope > [data-card]")];
    if (!cards.length) return;
    const matched = cards.filter((card) => {
      if (card.hasAttribute("data-off-season") || card.hasAttribute("data-pref-hide")) return false;
      return !card.hidden || card.getAttribute("data-row-hide") === "1";
    });
    cards.forEach((card) => {
      if (!matched.includes(card)) card.removeAttribute("data-row-hide");
    });
    const preview = cardGridColumns(grid);
    const expanded = grid.getAttribute("data-expanded") === "true";
    matched.forEach((card, index) => {
      if (!expanded && index >= preview) {
        card.hidden = true;
        card.setAttribute("data-row-hide", "1");
      } else {
        card.hidden = false;
        card.removeAttribute("data-row-hide");
      }
    });
    let more = grid.parentElement?.querySelector(`:scope > [data-row-more][data-row-for="${grid.id || ""}"]`);
    if (!grid.id) {
      grid.id = `card-grid-${Math.random().toString(36).slice(2, 8)}`;
    }
    more = grid.parentElement?.querySelector(`:scope > [data-row-more][data-row-for="${grid.id}"]`);
    if (!more) {
      more = document.createElement("button");
      more.type = "button";
      more.className = "explore-more";
      more.setAttribute("data-row-more", "");
      more.setAttribute("data-row-for", grid.id);
      more.addEventListener("click", () => {
        const open = grid.getAttribute("data-expanded") !== "true";
        grid.setAttribute("data-expanded", open ? "true" : "false");
        applyCardRowLimits();
      });
      grid.insertAdjacentElement("afterend", more);
    }
    more.hidden = matched.length <= preview;
    more.textContent = expanded ? "Mostra meno" : "Mostra gli altri";
  });
}

function experienceHighlightRank(card) {
  const season = document.documentElement.dataset.season || "winter";
  return Number(card.getAttribute(season === "summer" ? "data-highlight-summer" : "data-highlight-winter") || 0);
}

function applyExperienceFilters() {
  const panel = document.querySelector("[data-experience-filters]");
  const list = document.querySelector("[data-experience-list]");
  if (!panel || !list) return;
  const extraOpen = panel.querySelector("[data-extra-filters]")?.hidden === false;
  const categories = [...panel.querySelectorAll('input[name="category"]:checked')].map((input) => input.value);
  const where = panel.querySelector('input[name="where"]:checked')?.value || "";
  const categoryActive = categories.length > 0;
  const showAll = list.getAttribute("data-show-all") === "true" || extraOpen || categoryActive;
  const expanded = list.getAttribute("data-expanded") === "true";
  const preview = cardGridColumns(list);
  const season = document.documentElement.dataset.season || "winter";
  const cards = [...list.querySelectorAll(":scope > [data-card]")];
  const matched = cards.filter((card) => {
    const cardCategories = (card.getAttribute("data-subcategories") || "").split("|").filter(Boolean);
    const seasonOk = cardMatchesSeason(card);
    const categoryOk = !categoryActive || categories.some((category) => cardCategories.includes(category));
    const listingOk = categoryActive || card.getAttribute("data-type") !== "luogo";
    const territoryOk = !where || card.getAttribute("data-territory") === where;
    const rank = experienceHighlightRank(card);
    const highlightOk = showAll || (rank > 0 && rank < 100);
    return seasonOk && categoryOk && listingOk && territoryOk && highlightOk;
  }).sort((a, b) => {
    const rankA = experienceHighlightRank(a) || 999;
    const rankB = experienceHighlightRank(b) || 999;
    return rankA - rankB;
  });
  cards.forEach((card) => { card.hidden = true; });
  matched.forEach((card, index) => {
    card.hidden = !expanded && index >= preview;
    list.appendChild(card);
  });
  const more = document.querySelector("[data-experience-more]");
  const all = document.querySelector("[data-experience-all]");
  if (more) {
    more.hidden = expanded || matched.length <= preview;
    more.textContent = expanded ? "Mostra meno" : "Mostra gli altri";
  }
  if (all) all.hidden = extraOpen || categoryActive || showAll || (!expanded && matched.length > preview);
  const count = panel.querySelector("[data-experience-count]");
  const seasonLabel = season === "summer" ? "Primavera-Estate" : "Autunno-Inverno";
  if (count) {
    count.textContent = showAll
      ? `${matched.length} esperienze per ${seasonLabel}`
      : `${matched.length} highlights per ${seasonLabel}`;
  }
}

function initExperienceFilters() {
  const panel = document.querySelector("[data-experience-filters]");
  if (!panel) return;
  const extra = panel.querySelector("[data-extra-filters]");
  const toggle = panel.querySelector("[data-more-filters]");
  const resetExperienceFilters = () => {
    panel.querySelectorAll('input[name="category"]').forEach((input) => { input.checked = false; });
    const anywhere = panel.querySelector('input[name="where"][value=""]');
    if (anywhere) anywhere.checked = true;
    if (extra) extra.hidden = true;
    if (toggle) {
      toggle.setAttribute("aria-expanded", "false");
      toggle.textContent = "Aggiungi altri filtri";
    }
    localStorage.removeItem(PREF_KEY);
  };
  resetExperienceFilters();
  window.addEventListener("pagehide", resetExperienceFilters);
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    resetExperienceFilters();
    applyExperienceFilters();
  });
  toggle?.addEventListener("click", () => {
    const open = extra?.hidden;
    if (extra) extra.hidden = !open;
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.textContent = open ? "Nascondi gli altri filtri" : "Aggiungi altri filtri";
    applyExperienceFilters();
  });
  panel.addEventListener("change", () => {
    const list = document.querySelector("[data-experience-list]");
    if (list) list.setAttribute("data-expanded", "false");
    applyExperienceFilters();
  });
  panel.querySelector("[data-clear-experience-filters]")?.addEventListener("click", () => {
    panel.querySelectorAll('input[name="category"]').forEach((input) => { input.checked = false; });
    const anywhere = panel.querySelector('input[name="where"][value=""]');
    if (anywhere) anywhere.checked = true;
    applyExperienceFilters();
  });
  document.querySelector("[data-experience-more]")?.addEventListener("click", () => {
    const list = document.querySelector("[data-experience-list]");
    if (!list) return;
    list.setAttribute("data-expanded", list.getAttribute("data-expanded") === "true" ? "false" : "true");
    applyExperienceFilters();
  });
  document.querySelector("[data-experience-all]")?.addEventListener("click", () => {
    const list = document.querySelector("[data-experience-list]");
    if (!list) return;
    list.setAttribute("data-show-all", "true");
    list.setAttribute("data-expanded", "true");
    applyExperienceFilters();
  });
  applyExperienceFilters();
}

function limitExploreList(list, expanded) {
  const area = list.closest("[data-explore-results]")?.getAttribute("data-selected-area") || "";
  const curated = Boolean(list.closest("[data-explore-highlights]"));
  const cards = [...list.querySelectorAll(":scope > [data-card]")];
  const matched = cards.filter((card) => (!area || card.getAttribute("data-area") === area) && (curated || cardMatchesSeason(card)));
  const preview = cardGridColumns(list);
  cards.forEach((card) => {
    if ((area && card.getAttribute("data-area") !== area) || (!curated && !cardMatchesSeason(card))) card.hidden = true;
  });
  matched.forEach((card, index) => {
    card.hidden = !expanded && index >= preview;
  });
  const more = list.parentElement?.querySelector(":scope > [data-explore-more]");
  if (more) {
    more.hidden = expanded || matched.length <= preview;
    more.textContent = expanded ? "Mostra meno" : "Mostra gli altri";
  }
}

function refreshExploreLists(root) {
  root.querySelectorAll("[data-explore-list]").forEach((list) => {
    const panel = list.closest("[data-season-panel], [data-flag-panel], [data-explore-results]");
    if (panel?.hidden) return;
    limitExploreList(list, list.getAttribute("data-expanded") === "true");
  });
}

function initExplore() {
  const map = document.querySelector("[data-explore-map]");
  const results = document.querySelector("[data-explore-results]");
  const highlights = document.querySelector("[data-explore-highlights]");
  const areaNode = document.querySelector("#explore-areas");
  if (!map || !results || !highlights || !areaNode) return;
  const areas = JSON.parse(areaNode.textContent || "[]");
  const cards = [...results.querySelectorAll("[data-area]")];
  const title = results.querySelector("[data-explore-title]");
  const empty = results.querySelector("[data-explore-empty]");
  const areaList = results.querySelector("[data-explore-list]");

  const showHighlights = () => {
    highlights.hidden = false;
    results.hidden = true;
    map.querySelectorAll("[data-area]").forEach((node) => node.setAttribute("aria-pressed", "false"));
    refreshExploreLists(highlights);
  };

  const select = (area) => {
    const label = areas.find((item) => item.id === area)?.label || "Area";
    map.querySelectorAll("[data-area]").forEach((node) => {
      node.setAttribute("aria-pressed", node.getAttribute("data-area") === area ? "true" : "false");
    });
    let visible = 0;
    cards.forEach((card) => {
      const show = card.getAttribute("data-area") === area && cardMatchesSeason(card);
      card.hidden = !show;
      if (show) visible += 1;
    });
    if (areaList) areaList.setAttribute("data-expanded", "false");
    highlights.hidden = true;
    results.hidden = false;
    results.setAttribute("data-selected-area", area);
    if (title) title.textContent = label;
    if (empty) {
      empty.hidden = false;
      empty.textContent = visible
        ? `${visible} ${visible === 1 ? "attrazione" : "attrazioni"}.`
        : "Nessuna attrazione trovata per quest'area.";
    }
    refreshExploreLists(results);
    results.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  map.addEventListener("click", (event) => {
    const target = event.target.closest("[data-area]");
    if (target) select(target.getAttribute("data-area"));
  });
  map.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const target = event.target.closest("[data-area]");
    if (!target) return;
    event.preventDefault();
    select(target.getAttribute("data-area"));
  });

  document.querySelector("[data-explore-back]")?.addEventListener("click", () => {
    showHighlights();
    highlights.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  document.querySelectorAll("[data-explore-more]").forEach((button) => {
    button.addEventListener("click", () => {
      const list = button.parentElement?.querySelector("[data-explore-list]");
      if (!list) return;
      const open = list.getAttribute("data-expanded") !== "true";
      list.setAttribute("data-expanded", open ? "true" : "false");
      limitExploreList(list, open);
    });
  });

  highlights.querySelectorAll("[data-flag]").forEach((button) => {
    button.addEventListener("click", () => {
      const flag = button.getAttribute("data-flag");
      const open = button.getAttribute("aria-pressed") !== "true";
      highlights.querySelectorAll("[data-flag]").forEach((node) => {
        node.setAttribute("aria-pressed", open && node.getAttribute("data-flag") === flag ? "true" : "false");
      });
      highlights.querySelectorAll("[data-flag-panel]").forEach((panel) => {
        panel.hidden = !open || panel.getAttribute("data-flag-panel") !== flag;
        const list = panel.querySelector("[data-explore-list]");
        if (list) list.setAttribute("data-expanded", "false");
      });
      refreshExploreLists(highlights);
    });
  });

  document.querySelectorAll("[data-season-set]").forEach((button) => {
    button.addEventListener("click", () => {
      highlights.querySelectorAll("[data-explore-list]").forEach((list) => list.setAttribute("data-expanded", "false"));
      highlights.querySelectorAll("[data-flag]").forEach((node) => node.setAttribute("aria-pressed", "false"));
      highlights.querySelectorAll("[data-flag-panel]").forEach((panel) => { panel.hidden = true; });
      refreshExploreLists(highlights);
      if (!results.hidden) {
        const area = results.getAttribute("data-selected-area");
        if (area) select(area);
      }
    });
  });

  showHighlights();
}

function initNewsletter() {
  const form = document.querySelector("[data-newsletter-form]");
  if (!form) return;
  const status = form.querySelector("[data-newsletter-status]");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    if (status) {
      status.hidden = false;
      status.textContent = "Invio in corso...";
    }
    try {
      const page = await fetch("/ddl/it/newsletter", { credentials: "include", cache: "no-store" });
      if (!page.ok) throw new Error("newsletter");
      const doc = new DOMParser().parseFromString(await page.text(), "text/html");
      const source = doc.querySelector("#webform-submission-newsletter-node-2388-add-form");
      if (!source) throw new Error("form");
      const payload = new FormData(source);
      payload.set("nome", String(data.get("nome") || ""));
      payload.set("cognome", String(data.get("cognome") || ""));
      payload.set("email", String(data.get("email") || ""));
      payload.set("privacy", data.get("privacy") ? "1" : "");
      payload.set("op", "Iscriviti alla newsletter");
      const response = await fetch("/ddl/it/newsletter", {
        method: "POST",
        credentials: "include",
        body: payload,
      });
      const html = await response.text();
      const ok = /grazie|iscrit|conferma|success/i.test(html) || response.ok;
      if (status) status.textContent = ok
        ? "Richiesta inviata. Controlla la tua email per confermare l'iscrizione, se richiesto."
        : "Non è stato possibile completare l'iscrizione in questo momento.";
      if (ok) form.reset();
    } catch {
      if (status) status.textContent = "Non è stato possibile completare l'iscrizione in questo momento.";
    }
  });
}

function initWelcomeKit() {
  const form = document.querySelector("[data-welcome-kit-form]");
  if (!form) return;
  const status = form.querySelector("[data-welcome-kit-status]");
  const steps = [...form.querySelectorAll("[data-welcome-kit-step]")];
  const indicators = [...form.querySelectorAll("[data-welcome-kit-indicator]")];
  const checkin = form.querySelector("#checkin_date");
  const checkout = form.querySelector("#checkout_date");
  const infopointToggle = form.querySelector("#has-infopoint");
  const infopointBox = form.querySelector("[data-welcome-kit-infopoint]");
  const infopointSelect = form.querySelector("#infopoint_id");
  let current = 1;

  const showStatus = (message) => {
    if (!status) return;
    status.hidden = !message;
    status.textContent = message || "";
  };

  const showStep = (step) => {
    current = step;
    steps.forEach((panel) => {
      panel.hidden = panel.getAttribute("data-welcome-kit-step") !== String(step);
    });
    indicators.forEach((indicator) => {
      if (indicator.getAttribute("data-welcome-kit-indicator") === String(step)) {
        indicator.setAttribute("aria-current", "step");
      } else {
        indicator.removeAttribute("aria-current");
      }
    });
    showStatus("");
  };

  const fieldValue = (name) => String(form.elements[name]?.value || "").trim();

  const validateStep = (step) => {
    if (step === 1) {
      if (!fieldValue("name") || !fieldValue("surname") || !fieldValue("residence_city") || !fieldValue("residence_country") || !fieldValue("email")) {
        return "Compila tutti i campi obbligatori delle informazioni personali.";
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fieldValue("email"))) {
        return "Inserisci un indirizzo email valido.";
      }
    }
    if (step === 2) {
      if (!fieldValue("checkin_date") || !fieldValue("checkout_date") || !fieldValue("vacation_city")) {
        return "Compila tutti i campi obbligatori dei dettagli di viaggio.";
      }
      if (fieldValue("checkout_date") < fieldValue("checkin_date")) {
        return "La data di partenza deve essere uguale o successiva alla data di arrivo.";
      }
      if (![...form.querySelectorAll('input[name="interests[]"]')].some((input) => input.checked)) {
        return "Seleziona almeno un interesse.";
      }
      if (infopointToggle?.checked && !fieldValue("infopoint_id")) {
        return "Seleziona un ufficio turistico.";
      }
      if (!form.querySelector("#privacy")?.checked) {
        return "Per inviare il modulo è necessario acconsentire al trattamento dei dati personali.";
      }
    }
    return "";
  };

  const syncCheckout = () => {
    if (!checkout || !checkin) return;
    checkout.disabled = !checkin.value;
    if (checkin.value) checkout.min = checkin.value;
    if (checkout.value && checkin.value && checkout.value < checkin.value) checkout.value = "";
  };

  const syncInfopoint = () => {
    const open = Boolean(infopointToggle?.checked);
    if (infopointBox) infopointBox.hidden = !open;
    if (infopointSelect) {
      infopointSelect.required = open;
      if (!open) infopointSelect.value = "";
    }
  };

  checkin?.addEventListener("change", syncCheckout);
  infopointToggle?.addEventListener("change", syncInfopoint);
  form.querySelector("[data-welcome-kit-next]")?.addEventListener("click", () => {
    const error = validateStep(1);
    if (error) {
      showStatus(error);
      return;
    }
    showStep(2);
  });
  form.querySelector("[data-welcome-kit-prev]")?.addEventListener("click", () => showStep(1));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const firstError = validateStep(1);
    if (firstError) {
      showStep(1);
      showStatus(firstError);
      return;
    }
    const secondError = validateStep(2);
    if (secondError) {
      showStep(2);
      showStatus(secondError);
      return;
    }
    showStatus("Richiesta registrata su questo sito. In questa anteprima i dati restano sul portale e non vengono inviati al servizio Welcome Kit esterno.");
    form.reset();
    syncCheckout();
    syncInfopoint();
    showStep(1);
    showStatus("Richiesta registrata su questo sito. In questa anteprima i dati restano sul portale e non vengono inviati al servizio Welcome Kit esterno.");
  });

  syncCheckout();
  syncInfopoint();
  showStep(1);
}

function initExploreProfessions() {
  const form = document.querySelector("[data-profession-form]");
  const select = document.querySelector("[data-profession-select]");
  const results = document.querySelector("[data-profession-results]");
  if (!form || !select || !results) return;
  const apply = () => {
    const value = select.value;
    results.hidden = !value;
    results.querySelectorAll("[data-profession-panel]").forEach((panel) => {
      panel.hidden = panel.getAttribute("data-profession-panel") !== value;
    });
  };
  form.addEventListener("submit", (event) => event.preventDefault());
  select.addEventListener("change", apply);
  apply();
}

function initHospitalityFilters() {
  const form = document.querySelector("[data-hospitality-filters]");
  const results = document.querySelector("[data-hospitality-results]");
  const hint = document.querySelector("[data-hospitality-hint]");
  const count = document.querySelector("[data-hospitality-count]");
  if (!form || !results) return;
  const cards = [...results.querySelectorAll("[data-card]")];
  const apply = () => {
    const dove = String(form.dove?.value || "").trim().toLowerCase();
    const qualita = String(form.qualita?.value || "");
    const tipologia = String(form.tipologia?.value || "");
    const servizi = String(form.servizi?.value || "");
    const active = Boolean(dove || qualita || tipologia || servizi);
    results.hidden = !active;
    if (hint) hint.hidden = active;
    if (!active) {
      cards.forEach((card) => {
        card.hidden = true;
        card.removeAttribute("data-row-hide");
      });
      if (count) count.hidden = true;
      return;
    }
    let shown = 0;
    cards.forEach((card) => {
      const hay = String(card.getAttribute("data-search") || "").toLowerCase();
      const services = (card.getAttribute("data-services") || "").split("|").filter(Boolean);
      const match = (!dove || hay.includes(dove))
        && (!qualita || card.getAttribute("data-quality") === qualita)
        && (!tipologia || card.getAttribute("data-tipologia") === tipologia)
        && (!servizi || services.includes(servizi));
      card.hidden = !match;
      if (!match) card.removeAttribute("data-row-hide");
      if (match) shown += 1;
    });
    if (count) {
      count.hidden = false;
      count.textContent = shown ? `${shown} strutture trovate` : "Nessuna struttura corrisponde ai filtri.";
    }
    const grid = results.querySelector(".card-grid");
    if (grid) grid.setAttribute("data-expanded", "false");
    applyCardRowLimits();
  };
  form.addEventListener("input", apply);
  form.addEventListener("change", apply);
  form.addEventListener("submit", (event) => event.preventDefault());
  apply();
}

function initWebcams() {
  const grid = document.querySelector("[data-webcam-grid]");
  if (!grid) return;
  grid.querySelectorAll("[data-card]").forEach((card) => {
    const img = card.querySelector("img");
    const hide = () => {
      card.hidden = true;
      card.removeAttribute("data-row-hide");
    };
    if (!img || !img.getAttribute("src")) {
      hide();
      return;
    }
    const verify = () => {
      if (!img.naturalWidth || !img.naturalHeight) hide();
    };
    img.addEventListener("error", () => {
      hide();
      applyCardRowLimits();
    });
    img.addEventListener("load", () => {
      verify();
      applyCardRowLimits();
    });
    if (img.complete) verify();
  });
  applyCardRowLimits();
}

function initSearch() {
  const input = document.querySelector("[data-search-input]");
  const results = document.querySelector("[data-search-results]");
  const indexNode = document.querySelector("#search-index");
  if (!input || !results || !indexNode) return;
  const index = JSON.parse(indexNode.textContent || "[]");
  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    const hits = !q ? [] : index.filter((item) => `${item.title} ${item.summary} ${item.territory}`.toLowerCase().includes(q)).slice(0, 30);
    const others = hits.filter((item) => item.type !== "evento");
    const events = sortByDate(hits.filter((item) => item.type === "evento" && eventDays(item) <= 10));
    const long = sortByDate(hits.filter((item) => item.type === "evento" && eventDays(item) > 10));
    const line = (item) => `<p><a href="${escapeHtml(item.path)}">${escapeHtml(item.title)}</a> <span>${escapeHtml(item.type)}</span></p>`;
    results.innerHTML = [
      others.map(line).join(""),
      events.length ? `<h2>Eventi</h2>${events.map(line).join("")}` : "",
      long.length ? `<section class="event-rassegne"><h2>Rassegne e mostre</h2>${long.map(line).join("")}</section>` : "",
    ].join("") || (q ? "<p>Nessun risultato.</p>" : "");
  });
}

initSeason();
initHeader();
initAtMenu();
initHearts();
initTripPage();
initEvents();
initChooser();
initPreferences();
filterSeasonLists();
initExperienceFilters();
initHospitalityFilters();
initSearch();
initWebcams();
initExplore();
initExploreProfessions();
initNewsletter();
initWelcomeKit();
applyCardRowLimits();
window.addEventListener("resize", () => applyCardRowLimits());
