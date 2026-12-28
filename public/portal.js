const TRIP_KEY = "ddl-trip";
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
  });
}

function initHearts() {
  const trip = readTrip();
  writeTrip(trip);
  document.querySelectorAll("[data-heart]").forEach((button) => {
    const uuid = button.getAttribute("data-uuid");
    const saved = trip.some((item) => item.uuid === uuid);
    button.setAttribute("aria-pressed", saved ? "true" : "false");
    button.addEventListener("click", () => {
      const current = readTrip();
      const exists = current.some((item) => item.uuid === uuid);
      const next = exists ? current.filter((item) => item.uuid !== uuid) : [...current, {
        uuid,
        title: button.getAttribute("data-title"),
        path: button.getAttribute("data-path"),
        type: button.getAttribute("data-type"),
        image: button.getAttribute("data-image"),
        start: button.getAttribute("data-start") || "",
        end: button.getAttribute("data-end") || "",
      }];
      writeTrip(next);
      button.setAttribute("aria-pressed", exists ? "false" : "true");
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

function tripCard(item) {
  return `<article class="content-card"><a class="content-card-link" href="${item.path}"><span class="content-card-body"><strong>${item.title}</strong><span>${item.type}</span></span></a></article>`;
}

function initTripPage() {
  const list = document.querySelector("[data-trip-list]");
  if (!list) return;
  const trip = readTrip();
  if (!trip.length) {
    list.innerHTML = "<p>Non hai ancora salvato nulla.</p>";
    return;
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
      if (show) visible += 1;
    });
    groups.querySelectorAll("[data-event-block]").forEach((block) => {
      block.hidden = ![...block.querySelectorAll("[data-card]")].some((card) => !card.hidden);
    });
    const count = document.querySelector("[data-event-count]");
    if (count) count.textContent = `${visible} eventi in programma`;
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
      if (!ok) card.hidden = true;
      else if (!card.closest("[data-explore-list]") && !card.hasAttribute("data-pref-hide") && !card.closest("[data-experience-list]")) card.hidden = false;
    });
  });
}

const EXPERIENCE_PREVIEW = 6;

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
  const expanded = list.getAttribute("data-expanded") === "true" || extraOpen || categoryActive;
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
    card.hidden = !expanded && index >= EXPERIENCE_PREVIEW;
    list.appendChild(card);
  });
  const more = document.querySelector("[data-experience-more]");
  const all = document.querySelector("[data-experience-all]");
  if (more) {
    more.hidden = expanded || matched.length <= EXPERIENCE_PREVIEW;
    more.textContent = "Mostra gli altri";
  }
  if (all) all.hidden = extraOpen || categoryActive || showAll || (!expanded && matched.length > EXPERIENCE_PREVIEW);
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
  const saved = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
  (saved.categories || []).forEach((value) => {
    panel.querySelectorAll('input[name="category"]').forEach((input) => {
      if (input.value === value) input.checked = true;
    });
  });
  if (saved.where) {
    panel.querySelectorAll('input[name="where"]').forEach((input) => {
      input.checked = input.value === saved.where;
    });
    if (extra) extra.hidden = false;
    if (toggle) {
      toggle.setAttribute("aria-expanded", "true");
      toggle.textContent = "Nascondi gli altri filtri";
    }
  }
  toggle?.addEventListener("click", () => {
    const open = extra?.hidden;
    if (extra) extra.hidden = !open;
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.textContent = open ? "Nascondi gli altri filtri" : "Aggiungi altri filtri";
    applyExperienceFilters();
  });
  panel.addEventListener("change", () => applyExperienceFilters());
  panel.querySelector("[data-clear-experience-filters]")?.addEventListener("click", () => {
    panel.querySelectorAll('input[name="category"]').forEach((input) => { input.checked = false; });
    const anywhere = panel.querySelector('input[name="where"][value=""]');
    if (anywhere) anywhere.checked = true;
    applyExperienceFilters();
  });
  document.querySelector("[data-experience-more]")?.addEventListener("click", () => {
    const list = document.querySelector("[data-experience-list]");
    if (!list) return;
    list.setAttribute("data-expanded", "true");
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

const EXPLORE_PREVIEW = 6;

function limitExploreList(list, expanded) {
  const area = list.closest("[data-explore-results]")?.getAttribute("data-selected-area") || "";
  const curated = Boolean(list.closest("[data-explore-highlights]"));
  const cards = [...list.querySelectorAll(":scope > [data-card]")];
  const matched = cards.filter((card) => (!area || card.getAttribute("data-area") === area) && (curated || cardMatchesSeason(card)));
  cards.forEach((card) => {
    if ((area && card.getAttribute("data-area") !== area) || (!curated && !cardMatchesSeason(card))) card.hidden = true;
  });
  matched.forEach((card, index) => {
    card.hidden = !expanded && index >= EXPLORE_PREVIEW;
  });
  const more = list.parentElement?.querySelector(":scope > [data-explore-more]");
  if (more) {
    more.hidden = expanded || matched.length <= EXPLORE_PREVIEW;
    more.textContent = "Mostra gli altri";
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
      list.setAttribute("data-expanded", "true");
      limitExploreList(list, true);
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
      cards.forEach((card) => { card.hidden = true; });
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
      if (match) shown += 1;
    });
    if (count) {
      count.hidden = false;
      count.textContent = shown ? `${shown} strutture trovate` : "Nessuna struttura corrisponde ai filtri.";
    }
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
    };
    if (!img || !img.getAttribute("src")) {
      hide();
      return;
    }
    const verify = () => {
      if (!img.naturalWidth || !img.naturalHeight) hide();
    };
    img.addEventListener("error", hide);
    img.addEventListener("load", verify);
    if (img.complete) verify();
  });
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
    const line = (item) => `<p><a href="${item.path}">${item.title}</a> <span>${item.type}</span></p>`;
    results.innerHTML = [
      others.map(line).join(""),
      events.length ? `<h2>Eventi</h2>${events.map(line).join("")}` : "",
      long.length ? `<section class="event-rassegne"><h2>Rassegne e mostre</h2>${long.map(line).join("")}</section>` : "",
    ].join("") || (q ? "<p>Nessun risultato.</p>" : "");
  });
}

initSeason();
initHeader();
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
